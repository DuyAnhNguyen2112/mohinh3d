import {
  ACESFilmicToneMapping, Box3, Color, DirectionalLight, Group, HemisphereLight, type Intersection, MathUtils, Mesh, MeshStandardMaterial, type Object3D, PCFShadowMap,
  PerspectiveCamera, type Plane, Raycaster, Scene, type Texture, Timer, Vector2, Vector3, WebGLRenderer,
} from 'three'
import { PALETTE } from '../../../core/palette'
import { type CalloutPoint, hangarFloor, partOf, reducedMotion, openRenderer, tintable } from '../../../core/viewer'
import { buildAircraft } from '../parts/aircraft'
import { SHARKLET_FRONT, SPOILERS } from '../parts/wing'
import { FACTS, GROUND } from '../spec'
import { rigAircraft } from '../rig'
import type { Anchor } from '../../../core/machine'
import { aloft, type Controls, CONTROLS_START, type Flight, FLIGHT_START, fly } from '../physics/flight'
import { configAt } from '../physics/lift'
import { buildClouds, buildForces, DAYLIGHT, type Force, type ForceState } from './air'
import { between, type Live, type Moment, momentAt, MOVE_PARTS, MOVE_TIME, type Place, settled, type Shot, steer, takeToSky, type Tunnel, TUNNEL_START, type Wings } from './story'
import { BANKS, buildLamps, buildSky, hallStages } from './surroundings'
import { buildWind, SLOW, type Wind } from './wind'

const DEG = Math.PI / 180
/** Máy bay ngóc mũi quanh bánh chính. */
const PIVOT = new Vector3(FACTS.noseGearX.value + FACTS.wheelBase.value, GROUND, 0)
const CENTRE = new Vector3(17.5, 0, 0)
const PIN_SLACK = 110
/** Chiều cao thanh tên máy bay ở mép trên, px. Màn hình hẹp thì tên và nút xếp thành hai hàng. */
export const header = (width: number) => (width <= 700 ? 112 : 72)
/** Độ phủ xanh lá của bộ phận đang trỏ: đủ để nhận ra, vẫn thấy màu sơn và logo bên dưới. */
const HIGHLIGHT = 0.22
/** Cánh lái đang động thì tô đậm hơn, vì chúng nhỏ và phần lớn sơn trắng. */
const MOVING = 1
interface Pin { id: string; at: Vector3; group: Object3D }

export class Show {
  onMoment: (m: Moment) => void = () => {}
  onActive: (id: string | null) => void = () => {}
  onCallout: (p: CalloutPoint) => void = () => {}
  onPick: (id: string | null) => void = () => {}
  /** Đang phóng vào một bộ phận hay đang nhìn toàn cảnh. */
  onFocus: (id: string | null) => void = () => {}
  /** Chỗ đặt chữ của bốn mũi tên lực, px; `shown` là độ đậm. */
  onForces: (tips: { x: number; y: number }[], shown: number) => void = () => {}
  reaching: (x: number, y: number) => boolean = () => false

  private readonly renderer: WebGLRenderer
  private readonly scene = new Scene()
  private readonly camera = new PerspectiveCamera(32, 1, 0.3, 1600)
  private readonly craft = new Group()
  private readonly plane = buildAircraft()
  private readonly rig = rigAircraft(this.plane)
  private readonly dome = buildSky()
  private readonly clouds = buildClouds()
  private readonly forces = buildForces()
  private readonly floor: Group
  private readonly lamps = buildLamps(SHARKLET_FRONT[4]!.clone().add(new Vector3(0, 0, 0.1)), new Vector3(FACTS.length.value, 1.34, 0))
  private readonly halls: Texture[]
  private readonly sun = new DirectionalLight('#fffaf0', 2.1)
  private readonly rim = new DirectionalLight('#a9dcf5', 0)
  private readonly sky2 = new HemisphereLight('#ffffff', '#b9c0b2', 0.5)
  private readonly mixes = new Map<string, { value: number }>()
  private readonly timer = new Timer()
  private readonly ray = new Raycaster()
  private readonly observer: ResizeObserver
  private readonly cleanup: (() => void)[] = []
  private wind: Wind | null = null
  private place: Place = 'xuong'
  private open = false
  /** Đang ở đâu giữa xưởng (0) và hầm gió (1). */
  private inside = 0
  private tunnel: Tunnel = { ...TUNNEL_START }
  private live: Live = settled(TUNNEL_START)
  private hallAt = BANKS
  private clock = 0
  private travel = 0
  private since = 1
  private readonly orbit = { az: 0, el: 0, toAz: 0, toEl: 0 }
  private zoom = 1
  private zoomTo = 1
  private pointer: Vector2 | null = null
  /** Bộ phận đang được phóng to: khóa để biết bấm lại đúng nó, góc máy đích (tọa độ theo máy bay) và góc máy đang bay tới đó. */
  private focus: { key: string; id: string; shot: Shot } | null = null
  private closeUp: Shot | null = null
  /** 0 là toàn cảnh, 1 là đã tới sát bộ phận. */
  private near = 0
  private footer = 0
  private footerTo = 0
  private hovered: Pin | null = null
  private picked: Pin | null = null
  private held = false
  private active: string | null = null
  private readonly pinAt = new Vector3()
  private frames: number[] = []
  private ratio = Math.min(window.devicePixelRatio, 2)

  constructor(private readonly host: HTMLElement) {
    this.renderer = openRenderer()
    const r = this.renderer
    r.setPixelRatio(this.ratio)
    r.toneMapping = ACESFilmicToneMapping
    r.toneMappingExposure = 1.02
    r.shadowMap.enabled = true
    r.shadowMap.type = PCFShadowMap
    r.localClippingEnabled = true
    host.append(r.domElement)
    this.halls = hallStages(r)
    this.scene.environment = this.halls[BANKS]!

    const { root, scenery, pieces } = this.plane
    const size = new Box3().setFromObject(root).getSize(new Vector3()).length()
    this.craft.add(root, this.lamps.group)
    this.floor = hangarFloor(size * 2.6, 7.5)
    this.floor.position.set(17, GROUND, 0)
    scenery.traverse((o) => { o.receiveShadow = true })
    this.scene.add(this.dome.mesh, this.floor, scenery, this.craft, this.sky2, this.clouds.mesh, this.forces.group)
    // Người đứng cạnh để so kích thước không bay theo máy bay.
    this.scene.add(pieces.person)

    this.sun.position.set(17, 0, 0).add(new Vector3(-0.55, 1, 0.5).multiplyScalar(size))
    this.sun.target.position.set(17, 0, 0)
    this.sun.castShadow = true
    const map = host.clientWidth > 800 && r.capabilities.maxTextureSize >= 8192 ? 4096 : 2048
    this.sun.shadow.mapSize.set(map, map)
    this.sun.shadow.radius = 5
    this.sun.shadow.normalBias = size * 0.002
    const s = size * 0.72
    Object.assign(this.sun.shadow.camera, { left: -s, right: s, top: s, bottom: -s, near: size * 0.1, far: size * 3 })
    this.rim.position.set(70, 26, -40)
    this.scene.add(this.sun, this.sun.target, this.rim)

    this.dress(root)
    this.dress(pieces.person)
    this.observer = new ResizeObserver(() => this.resize())
    this.observer.observe(host)
    this.listen()
    this.resize()
    this.timer.connect(document)
    // Vẽ thử một lần lúc đã tháo rời để trình duyệt dựng sẵn mọi vật liệu, tránh khựng hình lần bấm đầu.
    this.rig.apart(0.5, 0.5, 0.5, 0.5)
    r.render(this.scene, this.camera)
    r.setAnimationLoop(() => {
      this.timer.update()
      this.advance(Math.min(this.timer.getDelta(), 0.25))
    })
  }

  addWind(file: ArrayBuffer) {
    this.wind = buildWind(file)
    this.craft.add(this.wind.mesh)
    this.resize()
  }
  go(place: Place) {
    this.place = place
    this.overview()
  }
  /** Lùi máy quay về nhìn cả máy bay. */
  overview() {
    this.orbit.toAz = this.orbit.toEl = 0
    this.zoomTo = 1
    if (this.focus) this.onFocus(null)
    this.focus = this.picked = this.hovered = this.cowl = null
  }
  /** Chiều cao phần nút bấm che đáy màn hình; máy bay nằm giữa phần còn lại. */
  setFooter(px: number) { this.footerTo = px }
  get covered() { return this.footerTo }
  /** Tháo rời toàn bộ hoặc ráp lại. */
  apart(on: boolean) { this.open = on; this.overview() }
  setTunnel(t: Tunnel) { this.tunnel = t }
  setControls(c: Controls) { this.controls = c }
  /** Đổ nhiên liệu tới mức này, tấn. */
  refuel(tonnes: number) { this.flight = { ...this.flight, fuel: tonnes } }
  /** Bắt đầu một động tác lái. */
  steer(move: number) { this.move = move; this.moveAt = 0 }
  hold(on: boolean) {
    this.held = on
    if (on && this.hovered) { this.picked = this.hovered; this.hovered = null }
    if (!on) this.picked = null
  }

  dispose() {
    this.renderer.setAnimationLoop(null)
    this.observer.disconnect()
    this.cleanup.forEach((f) => f())
    this.timer.dispose()
    this.halls.forEach((t) => t.dispose())
    this.renderer.dispose()
    this.renderer.domElement.remove()
  }

  /** Mỗi bộ phận có vật liệu riêng để tô sáng mà không lan sang bộ phận khác. */
  private dress(root: Object3D) {
    const own = new Map<string, MeshStandardMaterial>()
    root.traverse((o) => {
      if (!(o instanceof Mesh)) return
      o.castShadow = o.receiveShadow = true
      const part = partOf(o)
      const from = o.material
      if (!part || !(from instanceof MeshStandardMaterial)) return
      const mix = this.mixes.get(part) ?? { value: 0 }
      this.mixes.set(part, mix)
      const key = `${part}:${from.uuid}`
      const material = own.get(key) ?? tintable(from.clone(), mix)
      // clone() chép luôn các mặt cắt; phải trỏ lại đúng mặt cắt gốc thì chúng mới đi theo mảnh thân.
      material.clippingPlanes = from.clippingPlanes
      own.set(key, material)
      o.material = material
    })
  }

  private resize() {
    const { clientWidth: w, clientHeight: h } = this.host
    if (!w || !h) return
    this.renderer.setPixelRatio(this.ratio)
    this.renderer.setSize(w, h)
    this.camera.aspect = w / h
    this.camera.setViewOffset(w, h, 0, (this.footer - header(w)) / 2, w, h)
    this.camera.fov = Math.min(66, 32 * Math.max(0.85, 1.35 / this.camera.aspect))
    this.camera.updateProjectionMatrix()
    const ratio = this.renderer.getPixelRatio()
    if (this.wind) { this.wind.uniforms.uView.value.set(w * ratio, h * ratio); this.wind.uniforms.uPixel.value = ratio }
  }

  /** Máy yếu không theo kịp thì giảm độ nét, chứ không để hình giật. */
  private adapt(dt: number) {
    this.frames.push(dt)
    if (this.frames.length < 45) return
    const middle = this.frames.toSorted((a, b) => a - b)[22]!
    this.frames = []
    if (middle > 0.03 && this.ratio > 0.75) { this.ratio = Math.max(0.75, this.ratio * 0.82); this.resize() }
  }

  private advance(dt: number) {
    const still = reducedMotion()
    this.clock += dt
    this.adapt(dt)
    const k = still ? 1 : 1 - Math.exp(-dt * 3.2)
    const goal = settled(this.tunnel)
    for (const key of Object.keys(goal) as (keyof Live)[]) this.live[key] += (goal[key] - this.live[key]) * k
    const towards = (v: number, goal: boolean, seconds: number) => v + MathUtils.clamp((goal ? 1 : 0) - v, still ? -1 : -dt / seconds, still ? 1 : dt / seconds)
    this.inside = towards(this.inside, this.place === 'ham', 3)
    this.sky = towards(this.sky, this.place === 'bay', 2.6)
    if (this.place === 'bay') this.flight = fly(this.flight, this.controls, dt)
    // Mây trôi chậm hơn thật cho dễ nhìn; thấp thì mây gần nên thấy trôi nhanh hơn.
    this.drift += (this.flight.speed * dt) / 6
    this.moveAt += dt
    if (this.moveAt > MOVE_TIME) this.move = 0
    this.behind = towards(this.behind, this.move > 0, 1.6)
    this.apartLive = towards(this.apartLive, this.open, 2.6)
    this.gearLive = towards(this.gearLive, this.tunnel.gear, 4)
    this.cowlLive.forEach((v, i) => { this.cowlLive[i] = towards(v, this.cowl === i, 1.8) })
    this.zoom += (this.zoomTo - this.zoom) * (still ? 1 : 1 - Math.exp(-dt * 9))
    this.near = towards(this.near, this.focus !== null, 1.1)
    if (this.focus) this.closeUp = this.closeUp && this.near > 0.02 ? between(this.closeUp, this.focus.shot, still ? 1 : 1 - Math.exp(-dt * 5)) : this.focus.shot
    if (Math.abs(this.footerTo - this.footer) > 0.5) {
      this.footer += (this.footerTo - this.footer) * k
      this.camera.setViewOffset(this.host.clientWidth, this.host.clientHeight, 0, (this.footer - header(this.host.clientWidth)) / 2, this.host.clientWidth, this.host.clientHeight)
    }
    const now = aloft(this.flight, this.controls)
    const w = this.wings
    const conf = configAt(this.controls.lever, now.cas)
    for (const key of ['slat', 'flap', 'clMax'] as const) w[key] += (conf[key] - w[key]) * (still ? 1 : 1 - Math.exp(-dt * 1.4))
    w.gear = towards(w.gear, this.controls.gear, 4)
    const helm = steer(this.move, this.moveAt)
    for (const key of Object.keys(helm) as (keyof typeof helm)[]) this.helm[key] += (helm[key] - this.helm[key]) * (1 - Math.exp(-dt * 7))
    const m = takeToSky(momentAt(this.inside, this.apartLive, this.gearLive, this.live), this.sky, this.flight, now, w, this.helm, this.behind)
    this.pose(m, dt)
    if (this.pointer) this.hoverAt(this.pointer)
    this.pointer = null
    this.point(dt)
    this.paint(dt)
    if ((this.since += dt) > 0.09) { this.since = 0; this.onMoment(m) }
    this.renderer.render(this.scene, this.camera)
    if (this.forces.group.visible) this.onForces(this.tips.map((t) => this.onScreen(t)), MathUtils.smoothstep(this.sky, 0.8, 1))
  }
  private gearLive = 0
  private sky = 0
  private controls: Controls = CONTROLS_START
  private flight: Flight = FLIGHT_START
  private readonly wings: Wings = { slat: 0, flap: 0, clMax: configAt(0, 0).clMax, gear: 0 }
  private move = 0
  private moveAt = 0
  /** Cánh lái và thân đi theo động tác lái, mượt cả khi đổi giữa chừng. */
  private readonly helm = steer(0, 0)
  private drift = 0
  private behind = 0
  private apartLive = 0
  /** Động cơ đang được xẻ vỏ (0 trái, 1 phải), và mức mở của từng chiếc. */
  private cowl: number | null = null
  private readonly cowlLive = [0, 0]

  private pose(m: Moment, dt: number) {
    const day = Math.max(m.lights, m.sky)
    const night = 1 - day
    const { root, scenery, pieces, rotors } = this.plane
    this.rig.flaps(m.flap, m.slat)
    this.rig.spoilers(m.spoilers)
    this.rig.gear(m.gear)
    this.rig.elevator(m.elevator)
    this.rig.ailerons(m.aileron)
    this.rig.rudder(m.rudder)
    this.cowlLive.forEach((t, i) => this.rig.cowl(i, t))
    this.rig.apart(m.body, m.wing, m.engine, m.spread)
    this.rig.night(MathUtils.smoothstep(night, 0.4, 1))
    this.travel += (m.speed * dt) / SLOW
    for (const r of rotors) r.rotation.x += dt * (0.5 + 7 * m.jet) * (m.engine > 0.02 ? 0.35 : 1)

    // Trong hầm gió máy bay ngóc quanh bánh chính, ngoài trời thì xoay quanh trọng tâm.
    const pivot = PIVOT.clone().lerp(CENTRE, m.sky)
    this.craft.rotation.set(m.bank * DEG, m.yaw * DEG, -m.pitch * DEG, 'YZX')
    this.craft.position.copy(pivot).sub(pivot.clone().applyEuler(this.craft.rotation))
    root.updateMatrixWorld()

    // Đèn xưởng tắt từng dãy một.
    const bank = Math.round(day * BANKS)
    if (bank !== this.hallAt) { this.hallAt = bank; this.scene.environment = this.halls[bank]! }
    const lit = this.lit += (bank / BANKS - this.lit) * (1 - Math.exp(-dt * 9))
    this.dome.uniforms.uDay.value = lit
    this.host.style.setProperty('--lit', lit.toFixed(3))
    this.scene.environmentIntensity = 0.72 + 0.55 * (1 - lit)
    this.sky2.intensity = 0.3 + 0.2 * lit
    // Số đèn trong cảnh không đổi, chỉ đổi độ sáng: bật tắt đèn làm trình duyệt dựng lại mọi vật liệu và khựng hình.
    this.sun.intensity = 1.25 + 0.85 * lit
    this.sun.color.set('#cfe8f6').lerp(new Color('#fffaf0'), lit)
    this.rim.intensity = 3.2 * (1 - lit)
    const onFloor = MathUtils.smoothstep(lit, 0.02, 0.5) * (1 - MathUtils.smoothstep(m.sky, 0, 0.3))
    this.floor.visible = scenery.visible = pieces.person.visible = onFloor > 0.01
    const paint = (this.floor.children[0] as Mesh).material as unknown as { uniforms: { uColor: { value: Color }; uLine: { value: Color } } }
    paint.uniforms.uColor.value.set(PALETTE.floor).multiplyScalar(0.12 + 0.88 * lit)
    paint.uniforms.uLine.value.set(PALETTE.joint).multiplyScalar(0.12 + 0.88 * lit)
    scenery.traverse((o) => { if (o instanceof Mesh) { (o.material as MeshStandardMaterial).transparent = true; (o.material as MeshStandardMaterial).opacity = onFloor } })

    this.fly(m)

    const dark = 1 - lit
    this.lamps.set(this.clock, dark * (m.body > 0.02 ? 0 : 1))

    if (this.wind) {
      const u = this.wind.uniforms
      this.wind.set(m.alpha, m.spill)
      u.uStall.value = m.separated
      u.uBrake.value = Math.sin(Math.max(...m.spoilers) * DEG)
      const inner = m.spoilers[0]! / Math.max(1, m.spoilers[2]!)
      u.uBrakeSpan.value.set(MathUtils.lerp(SPOILERS[1]![0], SPOILERS[0]![0], inner), MathUtils.lerp(SPOILERS[3]![1], SPOILERS[4]![1], inner))
      u.uSteep.value = MathUtils.smoothstep(Math.abs(m.alpha), 9, 18)
      u.uTravel.value = this.travel % 1e4
      u.uOpacity.value = dark * MathUtils.smoothstep(m.speed, 8, 60) * (1 - 0.94 * Math.max(m.body, m.wing))
      u.uJet.value = m.jet
      u.uDensity.value = m.density * 1.1
      u.uTip.value = m.tip
      this.wind.mesh.visible = u.uOpacity.value > 0.01
    }

    const o = this.orbit
    const back = 1 - Math.exp(-dt * 8)
    o.az += (o.toAz - o.az) * back
    o.el += (o.toEl - o.el) * back
    const drift = reducedMotion() ? 0 : Math.sin(this.clock * 0.22) * 1.6
    // Bảng nút chiếm nhiều chiều cao thì lùi máy quay một chút cho máy bay vừa phần còn lại.
    const { clientWidth: w, clientHeight: h } = this.host
    const room = (h - this.footer - header(w)) / w
    let shot = { ...m.camera, distance: m.camera.distance * MathUtils.clamp(0.36 / room, 1, 1.4) * (1 + 0.011 * Math.max(0, Math.abs(m.alpha) - 6)) * (w < 700 ? 1 + 0.2 * m.sky : 1) }
    if (this.closeUp && this.near > 0) {
      this.craft.updateMatrixWorld()
      const at = this.craft.localToWorld(new Vector3(...this.closeUp.target)).toArray() as Shot['target']
      shot = between(shot, { ...this.closeUp, target: at }, MathUtils.smootherstep(this.near, 0, 1))
    }
    const [az, el] = [(shot.azimuth + o.az + drift) * DEG, MathUtils.clamp(shot.elevation + o.el, -35, 80) * DEG]
    const target = new Vector3(...shot.target)
    const d = shot.distance * this.zoom
    this.camera.position.set(target.x - d * Math.cos(el) * Math.cos(az), target.y + d * Math.sin(el), target.z + d * Math.cos(el) * Math.sin(az))
    if (day > 0.5 && m.sky < 0.5) this.camera.position.y = Math.max(this.camera.position.y, GROUND + 0.5)
    this.camera.lookAt(target)
    const near = MathUtils.clamp(d * 0.03, 0.15, 1.5)
    if (Math.abs(near - this.camera.near) > 0.02) { this.camera.near = near; this.camera.updateProjectionMatrix() }
  }
  private lit = 1

  /** Trời, mây và bốn mũi tên lực khi bay thử. */
  private fly(m: Moment) {
    const { uniforms, mesh } = this.clouds
    const height = (m.air?.flight.altitude ?? 0) / FACTS.ceiling.value
    this.dome.uniforms.uSky.value = m.sky
    this.dome.uniforms.uAirHigh.value.set(DAYLIGHT.high).lerp(new Color(DAYLIGHT.space), 0.75 * height)
    mesh.visible = m.sky > 0.01
    mesh.position.y = -34 - 95 * height
    uniforms.uShow.value = m.sky
    if (!m.air) { if (this.forces.group.visible) { this.forces.group.visible = false; this.onForces([], 0) } return }
    uniforms.uShift.value = this.drift
    const { now } = m.air
    const at = (x: number, y: number) => this.craft.localToWorld(new Vector3(x, y, 0))
    this.craft.updateMatrixWorld()
    const nose = new Vector3(-1, 0, 0).transformDirection(this.craft.matrixWorld)
    const top = new Vector3(0, 1, 0).transformDirection(this.craft.matrixWorld)
    const forces: Record<Force, ForceState> = {
      lift: { newtons: now.weight, from: at(17.5, 2.3), along: top },
      weight: { newtons: now.weight, from: at(17.5, -2.6), along: new Vector3(0, -1, 0) },
      thrust: { newtons: now.thrust, from: at(-0.7, -0.4), along: nose },
      drag: { newtons: now.drag, from: at(38.2, 1.2), along: nose.clone().negate() },
    }
    this.tips = this.forces.set(forces, MathUtils.smoothstep(m.sky, 0.75, 1))
  }
  private tips: Vector3[] = []

  private paint(dt: number) {
    const e = reducedMotion() ? 1 : 1 - Math.exp(-dt * 16)
    for (const [id, mix] of this.mixes) mix.value += ((id === MOVE_PARTS[this.move] ? MOVING : id === this.active && id !== this.focus?.id ? HIGHLIGHT : 0) - mix.value) * e
  }

  private point(dt: number) {
    const pin = this.hovered ?? this.picked
    const id = pin?.id ?? null
    if (id !== this.active) {
      this.active = id
      if (pin) this.pinAt.copy(pin.at)
      this.onActive(id)
    }
    if (!pin) return
    this.pinAt.lerp(pin.at, reducedMotion() ? 1 : 1 - Math.exp(-dt * 14))
    const p = this.onScreen(this.pinAt)
    this.onCallout({ x: p.x, y: p.y, visible: this.held || (p.z < 1 && p.x > 0 && p.y > 0 && p.x < this.host.clientWidth && p.y < this.host.clientHeight) })
  }
  private onScreen(at: Vector3) {
    const v = at.clone().project(this.camera)
    return { x: ((v.x + 1) / 2) * this.host.clientWidth, y: ((1 - v.y) / 2) * this.host.clientHeight, z: v.z }
  }

  private hoverAt(pointer: Vector2) {
    const under = this.pinUnder(pointer)
    const aim = this.aim(under)
    this.renderer.domElement.style.cursor = aim ? `zoom-${aim}` : ''
    if (this.held) return
    const pin = under && this.named(under) ? under : null
    const x = ((pointer.x + 1) / 2) * this.host.clientWidth
    const y = ((1 - pointer.y) / 2) * this.host.clientHeight
    if (pin && pin.id === this.hovered?.id) {
      const now = this.onScreen(this.hovered.at)
      if (Math.hypot(now.x - x, now.y - y) < PIN_SLACK) return
    } else if (this.hovered && this.reaching(x, y)) return
    this.hovered = pin
  }
  /** Bộ phận thuộc động cơ nào: 0 trái, 1 phải, -1 là không thuộc động cơ. */
  private engineOf(pin: Pin) {
    return this.plane.pieces.engines.findIndex((e) => { for (let o: Object3D | null = pin.group; o; o = o.parent) if (o === e) return true; return false })
  }
  /** Thẻ tên chỉ hiện khi máy bay đã tháo rời; riêng cái vỏ đang mở thì không cần thẻ. */
  private named(pin: Pin) { return this.open && !this.opened(pin) }
  private opened(pin: Pin) { return pin.id === 'nacelle' && this.cowl !== null && this.engineOf(pin) === this.cowl }
  /** Bấm vào đây thì máy quay sẽ lại gần (in), lùi ra (out) hay không làm gì. Máy bay còn nguyên thì không bấm được gì. */
  private aim(pin: Pin | null): 'in' | 'out' | null {
    if (!pin || !this.open) return this.focus ? 'out' : null
    return this.opened(pin) || pin.group.uuid === this.focus?.key ? 'out' : 'in'
  }

  private pinUnder(p: Vector2): Pin | null {
    this.ray.setFromCamera(p, this.camera)
    const shown = this.plane.root.children.filter((c) => c.visible)
    const seen = (h: Intersection) => {
      for (let o: Object3D | null = h.object; o; o = o.parent) if (!o.visible) return false
      const cuts = ((h.object as Mesh).material as MeshStandardMaterial).clippingPlanes as Plane[] | null
      return !cuts || cuts.every((c) => c.distanceToPoint(h.point) >= 0)
    }
    const hit = this.ray.intersectObjects(shown, true).find((h) => partOf(h.object) && seen(h))
    if (!hit) return null
    let group = hit.object
    while (!group.userData.part) group = group.parent!
    return { id: group.userData.part as string, at: hit.point.clone(), group }
  }

  /** Bấm vào bộ phận nào thì máy quay bay tới đó; bấm lại chính nó, hoặc bấm ra ngoài, thì về toàn cảnh. */
  private press(pin: Pin | null) {
    this.hovered = null
    if (!pin || this.aim(pin) !== 'in') { this.overview(); this.onPick(null); return }
    this.orbit.toAz = this.orbit.toEl = 0
    this.zoomTo = 1
    const engine = this.engineOf(pin)
    // Trong xưởng, bấm vỏ động cơ là mở vỏ ra. Xem tiếp khối khác của chính động cơ đó thì vỏ vẫn mở.
    const opens = this.place === 'xuong' && pin.id === 'nacelle'
    if (opens) this.cowl = engine
    else if (engine !== this.cowl) this.cowl = null
    this.focus = opens ? { key: 'cowl', id: 'cowl', shot: this.frameEngine(engine) } : { key: pin.group.uuid, id: pin.id, shot: this.frame(pin) }
    this.picked = opens ? null : pin
    this.onFocus(this.focus.id)
    this.onPick(this.picked?.id ?? null)
  }
  /** Nhìn ngang hông động cơ đang tách khối, hơi chếch từ phía trước. Khung hình dọc thì chỉ lấy đoạn quanh cái vỏ. */
  private frameEngine(i: number): Shot {
    const e = this.plane.pieces.engines[i]!
    e.updateWorldMatrix(true, false)
    const [front, back] = this.camera.aspect < 1 ? [-2.6, 5.4] : [-3.6, 9.4]
    const points = [0, 1, 2, 3, 4, 5, 6, 7].map((n) => e.localToWorld(new Vector3(n & 1 ? back : front, n & 2 ? 2.4 : -1.3, n & 4 ? 0.9 : -0.9)))
    return this.shotOf(points, new Vector3(-0.42, 0.14, i ? -1 : 1))
  }
  /** Góc máy lấy trọn một bộ phận: hướng nhìn theo điểm neo đã chọn sẵn, khoảng cách tính từ kích thước thật của nó. */
  private frame({ id, at, group }: Pin): Shot {
    const points: Vector3[] = []
    group.updateWorldMatrix(true, true)
    const collect = (o: Object3D) => {
      if (o !== group && o.userData.part) return
      if (o instanceof Mesh) {
        const position = o.geometry.getAttribute('position')
        const index = o.geometry.index
        const cuts = (o.material as MeshStandardMaterial).clippingPlanes ?? []
        const count = index?.count ?? position.count
        // Vài nghìn điểm là đủ để biết bề ngang; bước lẻ để không rơi mãi vào cùng một góc của tam giác.
        for (let i = 0; i < count; i += count > 6000 ? 7 : 1) {
          const p = new Vector3().fromBufferAttribute(position, index ? index.getX(i) : i).applyMatrix4(o.matrixWorld)
          if (cuts.every((c) => c.distanceToPoint(p) > -0.02)) points.push(p)
        }
      }
      o.children.forEach(collect)
    }
    collect(group)
    if (!points.length) points.push(at)
    const middle = new Box3().setFromPoints(points).getCenter(new Vector3())
    const anchors: Anchor[] = this.plane.anchors[id] ?? []
    const from = (anchors.find((a) => a.at.z * middle.z > 0) ?? anchors[0])?.from.clone() ?? this.camera.position.clone().sub(middle)
    if (this.place === 'xuong' && middle.y < 0) from.y = Math.max(from.y, 0.12)
    return this.shotOf(points, from)
  }
  private shotOf(points: Vector3[], from: Vector3): Shot {
    from.normalize()
    const middle = new Box3().setFromPoints(points).getCenter(new Vector3())
    // Chiếu các điểm lên khung hình: đưa tâm hình vào giữa rồi tính xem phải lùi ra bao xa.
    const right = new Vector3(0, 1, 0).cross(from).normalize()
    const up = from.clone().cross(right)
    for (const axis of [right, up]) {
      let [lo, hi] = [Infinity, -Infinity]
      for (const p of points) { const d = p.dot(axis); lo = Math.min(lo, d); hi = Math.max(hi, d) }
      middle.addScaledVector(axis, (lo + hi) / 2 - middle.dot(axis))
    }
    const { clientWidth: w, clientHeight: h } = this.host
    const tan = Math.tan((this.camera.fov * DEG) / 2)
    const [across, tall] = [tan * this.camera.aspect * 0.76, ((tan * Math.max(120, h - this.footerTo - header(w))) / h) * 0.8]
    let distance = 1.4
    for (const p of points) {
      p.sub(middle)
      distance = Math.max(distance, p.dot(from) + Math.max(Math.abs(p.dot(right)) / across, Math.abs(p.dot(up)) / tall))
    }
    return {
      target: this.craft.worldToLocal(middle).toArray() as Shot['target'], distance,
      azimuth: Math.atan2(from.z, -from.x) / DEG, elevation: Math.asin(from.y) / DEG,
    }
  }

  private listen() {
    const el = this.host
    const at = (e: PointerEvent) => {
      const b = this.renderer.domElement.getBoundingClientRect()
      return new Vector2(((e.clientX - b.left) / b.width) * 2 - 1, 1 - ((e.clientY - b.top) / b.height) * 2)
    }
    const on = <K extends keyof HTMLElementEventMap>(type: K, f: (e: HTMLElementEventMap[K]) => void) => {
      el.addEventListener(type, f, { passive: false })
      this.cleanup.push(() => el.removeEventListener(type, f))
    }
    let down: { x: number; y: number; az: number; el: number; moved: boolean } | null = null
    on('pointerdown', (e) => {
      if (e.target !== this.renderer.domElement) return
      down = { x: e.clientX, y: e.clientY, az: this.orbit.toAz, el: this.orbit.toEl, moved: false }
      this.renderer.domElement.setPointerCapture(e.pointerId)
    })
    on('pointermove', (e) => {
      if (down && e.buttons) {
        const [dx, dy] = [e.clientX - down.x, e.clientY - down.y]
        if (Math.hypot(dx, dy) > 5) down.moved = true
        if (down.moved) {
          this.orbit.toAz = down.az - dx * 0.28
          this.orbit.toEl = MathUtils.clamp(down.el + dy * 0.2, -40, 60)
        }
        return
      }
      if (e.pointerType === 'mouse') this.pointer = e.target === this.renderer.domElement || this.active ? at(e) : new Vector2(9, 9)
    })
    on('pointerup', (e) => {
      if (down && !down.moved) {
        const pin = this.pinUnder(at(e))
        this.press(pin)
      }
      down = null
    })
    on('wheel', (e) => {
      if (e.target !== this.renderer.domElement) return
      e.preventDefault()
      this.zoomTo = MathUtils.clamp(this.zoomTo * Math.exp(e.deltaY * 0.0011), 0.4, 1.5)
    })
    on('pointercancel', () => { down = null })
    on('pointerleave', () => { this.pointer = new Vector2(9, 9) })
  }
}
