import {
  ACESFilmicToneMapping, Box3, CanvasTexture, CircleGeometry, Color, DirectionalLight, Group, HemisphereLight, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, Object3D, PCFShadowMap, PerspectiveCamera, PMREMGenerator, Raycaster,
  RepeatWrapping, Scene, ShadowMaterial, Timer, Vector2, Vector3, WebGLRenderer, BoxGeometry, BackSide,
} from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import type { Machine, MachineView } from './machine'
import { PALETTE } from './palette'

export interface LabelPoint { id: string; x: number; y: number; visible: boolean }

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

/** Nền xưởng: mặt sàn nhòa dần vào tường, không thấy đường chân trời. */
function hangarFloor(radius: number) {
  const size = 512
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const c = canvas.getContext('2d')!
  const g = c.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
  g.addColorStop(0, `${PALETTE.floor}ff`)
  g.addColorStop(0.35, `${PALETTE.floor}e6`)
  g.addColorStop(1, `${PALETTE.floor}00`)
  c.fillStyle = g
  c.fillRect(0, 0, size, size)
  // Rắc nhiễu rất nhẹ để dải chuyển màu không hiện thành vòng tròn đồng tâm.
  const image = c.getImageData(0, 0, size, size)
  for (let i = 3; i < image.data.length; i += 4) image.data[i]! += (Math.random() - 0.5) * 5
  c.putImageData(image, 0, 0)
  const map = new CanvasTexture(canvas)
  map.colorSpace = 'srgb'
  map.wrapS = map.wrapT = RepeatWrapping
  const group = new Group()
  const paint = new Mesh(new CircleGeometry(radius, 96), new MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false }))
  const shadow = new Mesh(new CircleGeometry(radius, 96), new ShadowMaterial({ opacity: 0.22, color: '#1f2a1a' }))
  shadow.receiveShadow = true
  shadow.position.z = 0.002
  paint.renderOrder = -2
  shadow.renderOrder = -1
  group.add(paint, shadow)
  group.rotation.x = -Math.PI / 2
  return group
}

export class WebGLUnavailable extends Error {}

export class Viewer<S = unknown> {
  onFrame: (dt: number) => void = () => {}
  onPick: (id: string | null) => void = () => {}
  onHover: (id: string | null) => void = () => {}
  onLabels: (points: LabelPoint[]) => void = () => {}

  private readonly renderer: WebGLRenderer
  private readonly scene = new Scene()
  private readonly camera = new PerspectiveCamera(32, 1, 0.05, 400)
  private readonly controls: OrbitControls
  private readonly timer = new Timer()
  private readonly ray = new Raycaster()
  private readonly partMaterials = new Map<string, MeshStandardMaterial[]>()
  private readonly observer: ResizeObserver
  private readonly cleanup: (() => void)[] = []
  private view: MachineView<S> | null = null
  private pointer: Vector2 | null = null
  private hovered: string | null = null
  private selected: string | null = null

  /** `shift`: đẩy máy sang phải một phần bề rộng khung, chừa chỗ cho chữ bên trái. */
  constructor(private readonly host: HTMLElement, private readonly shift = 0) {
    try {
      this.renderer = new WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' })
    } catch (cause) {
      throw new WebGLUnavailable('Trình duyệt không mở được WebGL', { cause })
    }
    const r = this.renderer
    r.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    r.toneMapping = ACESFilmicToneMapping
    r.toneMappingExposure = 1.02
    r.shadowMap.enabled = true
    r.shadowMap.type = PCFShadowMap
    host.append(r.domElement)

    this.scene.background = new Color(PALETTE.wall)
    this.scene.environment = hangarEnvironment(r)
    this.scene.environmentIntensity = 0.85
    this.scene.add(new HemisphereLight('#ffffff', '#b9c0b2', 0.5))

    this.controls = new OrbitControls(this.camera, r.domElement)
    this.controls.enableDamping = true
    this.controls.dampingFactor = 0.08
    this.controls.maxPolarAngle = Math.PI * 0.53

    this.observer = new ResizeObserver(() => this.resize())
    this.observer.observe(host)
    this.listen()
    this.timer.connect(document)
    r.setAnimationLoop(() => this.tick())
  }

  setMachine(machine: Machine<S>) {
    const { position, target, min, max, floor } = machine.camera
    this.view = machine.build()
    this.scene.add(this.view.root)
    this.camera.position.set(...position)
    this.controls.target.set(...target)
    this.controls.minDistance = min
    this.controls.maxDistance = max

    const box = new Box3().setFromObject(this.view.root)
    const size = box.getSize(new Vector3()).length()
    const ground = hangarFloor(size * 2.4)
    ground.position.y = floor
    this.scene.add(ground)

    const sun = new DirectionalLight('#fffaf0', 2.1)
    sun.position.set(...target).add(new Vector3(-0.55, 1, 0.5).multiplyScalar(size))
    sun.target.position.set(...target)
    sun.castShadow = true
    sun.shadow.mapSize.set(2048, 2048)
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
      const material = own.get(key) ?? o.material.clone()
      own.set(key, material)
      o.material = material
      const list = this.partMaterials.get(part) ?? []
      if (!list.includes(material)) this.partMaterials.set(part, [...list, material])
    })
    this.resize()
  }

  update(state: S, dt: number) {
    this.view?.update(state, dt)
  }

  select(id: string | null) {
    this.selected = id
    this.paint()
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

  private paint() {
    for (const [id, materials] of this.partMaterials) {
      const power = id === this.selected ? 0.42 : id === this.hovered ? 0.2 : 0
      for (const m of materials) {
        m.emissive.set(PALETTE.select)
        m.emissiveIntensity = power
      }
    }
  }

  private resize() {
    const { clientWidth: w, clientHeight: h } = this.host
    if (!w || !h) return
    this.renderer.setSize(w, h)
    this.camera.aspect = w / h
    if (this.shift && w > 800) this.camera.setViewOffset(w, h, -w * this.shift, 0, w, h)
    else this.camera.clearViewOffset()
    // Khung nhìn hẹp: mở rộng góc nhìn để máy không bị cắt hai bên.
    this.camera.fov = Math.min(62, 32 * Math.max(1, 1.25 / this.camera.aspect))
    this.camera.updateProjectionMatrix()
  }

  private tick() {
    this.timer.update()
    // Chặn bước nhảy lớn khi quay lại trang, nhưng vẫn giữ đúng nhịp trên máy chạy 4 hình/giây.
    const dt = Math.min(this.timer.getDelta(), 0.25)
    this.onFrame(dt)
    this.controls.update()
    if (this.pointer) {
      const id = this.partAt(this.pointer)
      this.pointer = null
      if (id !== this.hovered) {
        this.hovered = id
        this.renderer.domElement.style.cursor = id ? 'pointer' : 'grab'
        this.paint()
        this.onHover(id)
      }
    }
    this.renderer.render(this.scene, this.camera)
    this.projectLabels()
  }

  private projectLabels() {
    if (!this.view) return
    const { clientWidth: w, clientHeight: h } = this.host
    this.onLabels(
      Object.entries(this.view.anchors).map(([id, p]) => {
        const v = p.clone().applyMatrix4(this.view!.root.matrixWorld).project(this.camera)
        return { id, x: ((v.x + 1) / 2) * w, y: ((1 - v.y) / 2) * h, visible: v.z < 1 }
      }),
    )
  }

  private partAt(p: Vector2): string | null {
    if (!this.view) return null
    this.ray.setFromCamera(p, this.camera)
    for (const hit of this.ray.intersectObject(this.view.root, true)) {
      const id = partOf(hit.object)
      if (id) return id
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
      if (down && Math.hypot(e.clientX - down.clientX, e.clientY - down.clientY) < 6) this.onPick(this.partAt(at(e)))
      down = null
    })
    on('pointerleave', () => { this.pointer = new Vector2(9, 9) })
  }
}

/** Bộ phận chứa vật thể này: nhãn gần nhất tính từ vật thể lên gốc. */
export function partOf(o: Object3D | null): string | null {
  for (let p = o; p; p = p.parent) if (typeof p.userData.part === 'string') return p.userData.part
  return null
}
