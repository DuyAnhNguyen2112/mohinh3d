import {
  ACESFilmicToneMapping, BackSide, Box3, BoxGeometry, CircleGeometry, Color, DirectionalLight, Group, HemisphereLight, MathUtils,
  Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, PCFShadowMap, PerspectiveCamera, PMREMGenerator, Raycaster, Scene,
  ShaderMaterial, ShadowMaterial, Spherical, Timer, Vector2, Vector3, WebGLRenderer,
} from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import type { Machine, MachineView } from './machine'
import { PALETTE } from './palette'

/** Điểm trên màn hình mà thanh dẫn của nhãn chỉ vào. */
export interface CalloutPoint { x: number; y: number; visible: boolean }
/** Điểm trên bề mặt bộ phận, kèm hướng nhìn mà từ đó thấy được nó. */
interface Pin { id: string; at: Vector3; from: Vector3 }

interface Flight { t: number; from: Spherical; to: Spherical; fromTarget: Vector3; toTarget: Vector3 }
const FLIGHT_SECONDS = 1.1

/** Con trỏ đi xa điểm đang chỉ quá ngần này (px) thì thanh dẫn trượt theo. */
const PIN_SLACK = 110

/**
 * Pha màu tô sáng vào màu cuối cùng của bề mặt, sau khi đã tính cả hình sơn. Chỉ đổi material.color
 * thì trên sơn sẫm hay chữ vẽ sẵn sẽ ra màu bẩn, còn chỉ phát sáng thì trên sơn trắng không thấy.
 */
export function tintable(material: MeshStandardMaterial, mix: { value: number }) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTint = { value: new Color(PALETTE.select) }
    shader.uniforms.uMix = mix
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uTint; uniform float uMix;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, uTint, uMix);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance = mix(totalEmissiveRadiance, uTint * 0.3, uMix);')
  }
  material.customProgramCacheKey = () => 'tint'
  return material
}

/** Môi trường phản chiếu: nhà xưởng trắng với các dải đèn trần. */
function hangarEnvironment(renderer: WebGLRenderer) {
  const scene = new Scene()
  const add = (w: number, h: number, d: number, x: number, y: number, z: number, color: string, power = 1, side = 0) => {
    const m = new MeshBasicMaterial({ color: new Color(color).multiplyScalar(power) })
    if (side) m.side = BackSide
    const mesh = new Mesh(new BoxGeometry(w, h, d), m)
    mesh.position.set(x, y, z)
    scene.add(mesh)
  }
  add(60, 22, 60, 0, 8, 0, '#c6cbc3', 0.75, 1)
  add(59, 0.4, 59, 0, -2.6, 0, '#9fa69b', 0.55)
  for (let i = -3; i <= 3; i++) add(50, 0.2, 1.6, 0, 18, i * 8, '#ffffff', 7)
  add(0.3, 13, 44, -29, 5, 0, '#f4f8ff', 2.6)
  const pmrem = new PMREMGenerator(renderer)
  const target = pmrem.fromScene(scene, 0.03)
  pmrem.dispose()
  return target.texture
}

/** Nền xưởng: sàn bê tông kẻ ô, nhòa dần vào tường nên không thấy đường chân trời. */
export function hangarFloor(radius: number, slab: number) {
  const paint = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uColor: { value: new Color(PALETTE.floor) }, uLine: { value: new Color(PALETTE.joint) }, uRadius: { value: radius }, uSlab: { value: slab } },
    vertexShader: `
      varying vec2 vAt;
      void main() { vAt = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform vec3 uColor, uLine; uniform float uRadius, uSlab; varying vec2 vAt;
      float noise(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void main() {
        vec2 cell = vAt / uSlab + 0.5;
        vec2 px = fwidth(cell);
        vec2 d = abs(fract(cell) - 0.5);
        vec2 line = smoothstep(0.5 - 0.004 - px * 1.2, vec2(0.5), d);
        float fade = 1.0 - smoothstep(0.12, 0.42, max(px.x, px.y));
        float r = length(vAt) / uRadius;
        float alpha = 1.0 - smoothstep(0.18, 0.95, r);
        vec3 color = mix(uColor, uLine, max(line.x, line.y) * fade * 0.3);
        gl_FragColor = vec4(color, alpha);
        #include <colorspace_fragment>
        gl_FragColor.rgb += (noise(gl_FragCoord.xy) - 0.5) / 255.0;
      }`,
  })
  const group = new Group()
  const surface = new Mesh(new CircleGeometry(radius, 96), paint)
  const shadow = new Mesh(new CircleGeometry(radius, 96), new ShadowMaterial({ opacity: 0.24, color: '#1f2a1a' }))
  shadow.receiveShadow = true
  shadow.position.z = radius * 2e-5
  surface.renderOrder = -2
  shadow.renderOrder = -1
  group.add(surface, shadow)
  group.rotation.x = -Math.PI / 2
  return group
}

export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches

export class WebGLUnavailable extends Error {}
export function openRenderer() {
  try {
    return new WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' })
  } catch (cause) {
    throw new WebGLUnavailable('Trình duyệt không mở được WebGL', { cause })
  }
}

export class Viewer<S = unknown> {
  onFrame: (dt: number) => void = () => {}
  onPick: (id: string | null) => void = () => {}
  /** Bộ phận đang được chỉ tới: cái con trỏ đang chạm, không có thì cái đang chọn. */
  onActive: (id: string | null) => void = () => {}
  onCallout: (point: CalloutPoint) => void = () => {}
  /** Con trỏ vừa rời bộ phận, đang ở (x, y): có phải nó đang đi sang nhãn không? Phải thì nhãn được giữ lại. */
  reaching: (x: number, y: number) => boolean = () => false
  /** Tắt ở trang chủ, nơi bấm vào máy là mở trang chứ không chọn bộ phận. */
  highlight = true

  private readonly renderer: WebGLRenderer
  private readonly scene = new Scene()
  private readonly camera = new PerspectiveCamera(32, 1, 0.05, 400)
  private readonly controls: OrbitControls
  private readonly timer = new Timer()
  private readonly ray = new Raycaster()
  /** Mức pha màu của từng bộ phận, dùng chung cho mọi vật liệu của nó. */
  private readonly mixes = new Map<string, { value: number }>()
  private readonly observer: ResizeObserver
  private readonly cleanup: (() => void)[] = []
  private view: MachineView<S> | null = null
  private home: Machine<S>['camera'] | null = null
  private flight: Flight | null = null
  private pointer: Vector2 | null = null
  private hovered: Pin | null = null
  private selected: string | null = null
  private selectedPin: Pin | null = null
  private held = false
  private active: string | null = null
  private readonly pinAt = new Vector3()

  /** `shift`: đẩy máy sang phải một phần bề rộng khung, chừa chỗ cho chữ bên trái. */
  constructor(private readonly host: HTMLElement, private readonly shift = 0) {
    this.renderer = openRenderer()
    const r = this.renderer
    r.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    r.toneMapping = ACESFilmicToneMapping
    r.toneMappingExposure = 1.02
    r.shadowMap.enabled = true
    r.shadowMap.type = PCFShadowMap
    host.append(r.domElement)

    this.scene.background = new Color(PALETTE.wall)
    this.scene.environment = hangarEnvironment(r)
    this.scene.environmentIntensity = 0.72
    this.scene.add(new HemisphereLight('#ffffff', '#b9c0b2', 0.5))

    this.controls = new OrbitControls(this.camera, r.domElement)
    this.controls.enableDamping = true
    this.controls.dampingFactor = 0.08
    this.controls.zoomToCursor = true
    this.controls.addEventListener('start', () => { this.flight = null })

    this.observer = new ResizeObserver(() => this.resize())
    this.observer.observe(host)
    this.listen()
    this.timer.connect(document)
    r.setAnimationLoop(() => this.tick())
  }

  setMachine(machine: Machine<S>) {
    const { position, target, min, max, floor, slab } = machine.camera
    this.home = machine.camera
    this.view = machine.build()
    this.scene.add(this.view.root)
    if (this.view.scenery) {
      this.view.scenery.traverse((o) => { o.receiveShadow = true })
      this.scene.add(this.view.scenery)
    }
    this.camera.position.set(...position)
    this.controls.target.set(...target)
    this.controls.minDistance = min
    this.controls.maxDistance = max

    const box = new Box3().setFromObject(this.view.root)
    const size = box.getSize(new Vector3()).length()
    const ground = hangarFloor(size * 2.6, slab)
    ground.position.set(target[0], floor, target[2])
    this.scene.add(ground)

    const sun = new DirectionalLight('#fffaf0', 2.1)
    sun.position.set(...target).add(new Vector3(-0.55, 1, 0.5).multiplyScalar(size))
    sun.target.position.set(...target)
    sun.castShadow = true
    const map = this.host.clientWidth > 800 && this.renderer.capabilities.maxTextureSize >= 8192 ? 4096 : 2048
    sun.shadow.mapSize.set(map, map)
    sun.shadow.radius = 5
    sun.shadow.normalBias = size * 0.002
    const s = size * 0.62
    Object.assign(sun.shadow.camera, { left: -s, right: s, top: s, bottom: -s, near: size * 0.1, far: size * 3 })
    this.scene.add(sun, sun.target)

    // Mỗi bộ phận có vật liệu riêng để tô sáng mà không lan sang bộ phận khác.
    const own = new Map<string, MeshStandardMaterial>()
    this.view.root.traverse((o) => {
      if (!(o instanceof Mesh)) return
      o.castShadow = o.receiveShadow = true
      const part = partOf(o)
      if (!part || !(o.material instanceof MeshStandardMaterial)) return
      const key = `${part}:${o.material.uuid}`
      const mix = this.mixes.get(part) ?? { value: 0 }
      this.mixes.set(part, mix)
      const material = own.get(key) ?? tintable(o.material.clone(), mix)
      own.set(key, material)
      o.material = material
    })
    this.resize()
  }

  update(state: S, dt: number) {
    this.view?.update(state, dt)
  }

  select(id: string | null) {
    this.selected = id
  }

  /** Giữ nhãn ở bộ phận đang chỉ, trong lúc người dùng đọc phần giải thích dài: trỏ vào chỗ khác không đổi nhãn. */
  hold(on: boolean) {
    this.held = on
    if (!on || !this.hovered) return
    this.selectedPin = this.hovered
    this.selected = this.hovered.id
    this.hovered = null
  }

  /** Bay tới góc nhìn đẹp nhất của một bộ phận, chọn chiếc gần người xem nhất. */
  focus(id: string) {
    const anchor = this.view?.anchors[id]?.toSorted((a, b) => a.at.distanceTo(this.camera.position) - b.at.distanceTo(this.camera.position))[0]
    if (!anchor) return
    this.selectedPin = { id, at: anchor.at, from: anchor.from }
    const fov = MathUtils.degToRad(this.camera.fov)
    const distance = anchor.size / (2 * Math.tan(fov / 2) * Math.min(1.2, this.camera.aspect))
    this.fly(anchor.at.clone().addScaledVector(anchor.from, Math.max(this.controls.minDistance, distance)), anchor.at)
  }

  /** Trở về góc nhìn ban đầu. */
  overview() {
    if (this.home) this.fly(new Vector3(...this.home.position), new Vector3(...this.home.target))
  }

  private fly(position: Vector3, target: Vector3) {
    const to = new Spherical().setFromVector3(position.clone().sub(target))
    if (reducedMotion()) {
      this.camera.position.copy(position)
      this.controls.target.copy(target)
      return
    }
    const from = new Spherical().setFromVector3(this.camera.position.clone().sub(this.controls.target))
    // Quay theo đường ngắn hơn quanh máy.
    to.theta = from.theta + MathUtils.euclideanModulo(to.theta - from.theta + Math.PI, 2 * Math.PI) - Math.PI
    this.flight = { t: 0, from, to, fromTarget: this.controls.target.clone(), toTarget: target.clone() }
  }

  private advanceFlight(dt: number) {
    const f = this.flight
    if (!f) return
    f.t = Math.min(1, f.t + dt / FLIGHT_SECONDS)
    const k = MathUtils.smootherstep(f.t, 0, 1)
    const at = new Spherical(MathUtils.lerp(f.from.radius, f.to.radius, k), MathUtils.lerp(f.from.phi, f.to.phi, k), MathUtils.lerp(f.from.theta, f.to.theta, k))
    this.controls.target.lerpVectors(f.fromTarget, f.toTarget, k)
    this.camera.position.setFromSpherical(at).add(this.controls.target)
    if (f.t === 1) this.flight = null
  }

  dispose() {
    this.renderer.setAnimationLoop(null)
    this.observer.disconnect()
    this.cleanup.forEach((f) => f())
    this.controls.dispose()
    this.timer.dispose()
    this.scene.traverse((o) => {
      if (!(o instanceof Mesh)) return
      o.geometry.dispose()
      for (const m of [o.material].flat()) m.dispose()
    })
    this.scene.environment?.dispose()
    this.renderer.dispose()
    this.renderer.domElement.remove()
  }

  /** Đưa màu của từng bộ phận về đích một cách êm, không bật tắt đột ngột. */
  private paint(dt: number) {
    const ease = reducedMotion() ? 1 : 1 - Math.exp(-dt * 16)
    for (const [id, mix] of this.mixes) {
      const goal = !this.highlight ? 0 : id === this.active ? 0.86 : id === this.selected ? 0.4 : 0
      mix.value = Math.abs(goal - mix.value) < 0.004 ? goal : mix.value + (goal - mix.value) * ease
    }
  }

  private resize() {
    const { clientWidth: w, clientHeight: h } = this.host
    if (!w || !h) return
    this.renderer.setSize(w, h)
    this.camera.aspect = w / h
    const shifted = this.shift > 0 && w > 1000
    if (shifted) this.camera.setViewOffset(w, h, -w * this.shift, 0, w, h)
    else this.camera.clearViewOffset()
    // Khung nhìn hẹp: mở rộng góc nhìn để máy không bị cắt hai bên.
    this.camera.fov = Math.min(62, 32 * Math.max(1, (shifted ? 1.95 : 1.25) / this.camera.aspect))
    this.camera.updateProjectionMatrix()
  }

  private tick() {
    this.timer.update()
    // Chặn bước nhảy lớn khi quay lại trang, nhưng vẫn giữ đúng nhịp trên máy chạy 4 hình/giây.
    const dt = Math.min(this.timer.getDelta(), 0.25)
    this.onFrame(dt)
    this.advanceFlight(dt)
    this.controls.update()
    // Không cho máy quay chui xuống dưới sàn.
    if (this.home) this.camera.position.y = Math.max(this.camera.position.y, this.home.floor + 0.25)
    // Mặt phẳng gần tỉ lệ với khoảng cách để các lớp sát nhau không nhấp nháy.
    const near = MathUtils.clamp(this.camera.position.distanceTo(this.controls.target) * 0.03, 0.05, 1.5)
    if (Math.abs(near - this.camera.near) > 0.02) {
      this.camera.near = near
      this.camera.updateProjectionMatrix()
    }
    if (this.pointer) this.hover(this.pointer)
    this.pointer = null
    this.point(dt)
    this.paint(dt)
    this.renderer.render(this.scene, this.camera)
  }

  private hover(pointer: Vector2) {
    const pin = this.pinUnder(pointer)
    this.renderer.domElement.style.cursor = pin ? 'pointer' : 'grab'
    if (this.held) return
    const x = ((pointer.x + 1) / 2) * this.host.clientWidth
    const y = ((1 - pointer.y) / 2) * this.host.clientHeight
    if (pin && pin.id === this.hovered?.id) {
      // Vẫn ở trên cùng bộ phận: giữ nguyên chỗ chỉ cho nhãn đứng yên, trừ khi con trỏ đã đi xa.
      const now = this.onScreen(this.hovered.at)
      if (Math.hypot(now.x - x, now.y - y) < PIN_SLACK) return
    } else if (this.hovered && this.reaching(x, y)) return
    this.hovered = pin
  }

  /** Báo cho giao diện biết nhãn phải chỉ vào đâu ở khung hình này. */
  private point(dt: number) {
    const pin = this.hovered ?? (this.selectedPin?.id === this.selected ? this.selectedPin : null)
    const id = pin?.id ?? null
    if (id !== this.active) {
      this.active = id
      if (pin) this.pinAt.copy(pin.at)
      this.onActive(id)
    }
    if (!pin) return
    this.pinAt.lerp(pin.at, reducedMotion() ? 1 : 1 - Math.exp(-dt * 14))
    const p = this.onScreen(this.pinAt)
    const towards = this.camera.position.clone().sub(this.pinAt).normalize().dot(pin.from)
    const inside = p.x > 0 && p.y > 0 && p.x < this.host.clientWidth && p.y < this.host.clientHeight
    this.onCallout({ x: p.x, y: p.y, visible: this.held || (inside && p.z < 1 && (pin === this.hovered || towards > 0.05)) })
  }

  private onScreen(at: Vector3) {
    const v = at.clone().project(this.camera)
    return { x: ((v.x + 1) / 2) * this.host.clientWidth, y: ((1 - v.y) / 2) * this.host.clientHeight, z: v.z }
  }

  private pinUnder(p: Vector2): Pin | null {
    if (!this.view) return null
    this.ray.setFromCamera(p, this.camera)
    for (const hit of this.ray.intersectObject(this.view.root, true)) {
      const id = partOf(hit.object)
      if (id) return { id, at: hit.point.clone(), from: this.camera.position.clone().sub(hit.point).normalize() }
    }
    return null
  }

  private listen() {
    const el = this.renderer.domElement
    const at = (e: PointerEvent) => {
      const b = el.getBoundingClientRect()
      return new Vector2(((e.clientX - b.left) / b.width) * 2 - 1, 1 - ((e.clientY - b.top) / b.height) * 2)
    }
    let down: PointerEvent | null = null
    const on = <K extends keyof HTMLElementEventMap>(type: K, f: (e: HTMLElementEventMap[K]) => void) => {
      el.addEventListener(type, f)
      this.cleanup.push(() => el.removeEventListener(type, f))
    }
    on('pointermove', (e) => { if (e.pointerType === 'mouse' && !e.buttons) this.pointer = at(e) })
    on('pointerdown', (e) => { down = e })
    on('pointerup', (e) => {
      // Kéo để xoay không được tính là bấm chọn.
      if (down && Math.hypot(e.clientX - down.clientX, e.clientY - down.clientY) < 6) {
        this.selectedPin = this.pinUnder(at(e))
        this.onPick(this.selectedPin?.id ?? null)
      }
      down = null
    })
    // Nghe trên cả khung chứ không chỉ trên hình: con trỏ đi từ hình sang nhãn thì chưa coi là rời đi.
    const leave = () => { this.pointer = new Vector2(9, 9) }
    this.host.addEventListener('pointerleave', leave)
    this.cleanup.push(() => this.host.removeEventListener('pointerleave', leave))
  }
}

/** Bộ phận chứa vật thể này: nhãn gần nhất tính từ vật thể lên gốc. */
export function partOf(o: Object3D | null): string | null {
  for (let p = o; p; p = p.parent) if (typeof p.userData.part === 'string') return p.userData.part
  return null
}
