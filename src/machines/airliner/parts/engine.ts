import {
  BufferGeometry, DoubleSide, Float32BufferAttribute, Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, Vector3,
} from 'three'
import { naca4 } from '../../../core/geometry/airfoil'
import { loft, revolve, sectionFace, smoothProfile } from '../../../core/geometry/loft'
import { PALETTE } from '../../../core/palette'
import { FACTS } from '../spec'

const DEG = Math.PI / 180
const TIP = FACTS.fanDiameter.value / 2
const HUB = 0.27
const FAN_X = 1.02

const paint = new MeshStandardMaterial({ color: PALETTE.paint, roughness: 0.32, metalness: 0.05 })
const lip = new MeshStandardMaterial({ color: '#d5dadb', roughness: 0.16, metalness: 1 })
const titanium = new MeshStandardMaterial({ color: '#aab0b3', roughness: 0.28, metalness: 0.95 })
const vane = new MeshStandardMaterial({ color: '#8b9294', roughness: 0.45, metalness: 0.7 })
const hot = new MeshStandardMaterial({ color: '#8a7a6c', roughness: 0.42, metalness: 0.9 })
const black = new MeshStandardMaterial({ color: '#2c3130', roughness: 0.5, metalness: 0.2 })
const swirl = new MeshStandardMaterial({ color: '#ffffff', roughness: 0.5, side: DoubleSide })
const cut = new MeshStandardMaterial({ color: PALETTE.primer, roughness: 0.75, side: DoubleSide })

/**
 * Cánh quạt hoặc cánh dẫn dòng, vươn theo trục y. Trục máy là x, khí chảy theo +x.
 * Quạt quay theo chiều dương quanh x nên mép trước nghiêng về phía +z.
 */
function blade(r0: number, r1: number, section: (t: number) => { chord: number; stagger: number; thick: number; camber: number }, steps = 14, perSide = 12) {
  const rings = Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps
    const { chord, stagger, thick, camber } = section(t)
    const [c, s] = [Math.cos(stagger), Math.sin(stagger)]
    return naca4(camber, 0.45, thick, perSide).map(([x, y]) => {
      const along = (x - 0.5) * chord
      const out = y * chord
      return new Vector3(along * c - out * s, r0 + (r1 - r0) * t, -along * s - out * c)
    })
  })
  return loft(rings, { end: true })
}

function ringOf(geometry: BufferGeometry, material: MeshStandardMaterial, count: number, x: number) {
  const mesh = new InstancedMesh(geometry, material, count)
  for (let i = 0; i < count; i++) {
    mesh.setMatrixAt(i, new Matrix4().makeRotationX((i / count) * Math.PI * 2).setPosition(x, 0, 0))
  }
  mesh.computeBoundingSphere()
  return mesh
}

/** Vệt xoắn trắng sơn trên chóp quạt. */
function spiral(radiusAt: (x: number) => number, x0: number, x1: number) {
  const n = 90
  const position: number[] = []
  const index: number[] = []
  for (let i = 0; i <= n; i++) {
    const t = i / n
    const x = x0 + (x1 - x0) * t
    const width = 0.002 + 0.022 * Math.sin(Math.PI * t) ** 0.7
    const a = t * Math.PI * 1.6
    for (const w of [-width, width]) {
      const r = radiusAt(x + w) + 0.003
      position.push(x + w, r * Math.cos(a), r * Math.sin(a))
    }
    if (i < n) index.push(2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2)
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(position, 3))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

export interface EngineParts { root: Group; rotor: Group; anchors: Record<string, Vector3> }

/** Động cơ turbofan, miệng hút ở x = 0. `open` cắt hở vỏ để thấy bên trong. */
export function buildEngine({ open = false } = {}): EngineParts {
  const root = new Group()
  const part = (id: string, ...children: (Mesh | Group)[]) => {
    const g = new Group()
    g.userData.part = id
    g.add(...children)
    root.add(g)
    return g
  }

  const R = FACTS.nacelleWidth.value / 2
  const L = FACTS.nacelleLength.value
  const outer = smoothProfile([[0.02, 0.985], [0.12, 1.055], [0.45, 1.135], [1.25, R], [2.1, 1.16], [2.75, 1.05], [3.25, 0.935]])
  const inner = smoothProfile([[3.25, 0.918], [2.6, 0.925], [1.9, 0.925], [1.35, 0.885], [0.95, 0.885], [0.45, 0.862], [0.2, 0.872], [0.04, 0.925]])
  const lipProfile = smoothProfile([[0.2, 0.872], [0.04, 0.925], [0, 0.955], [0.02, 0.985], [0.12, 1.055], [0.24, 1.093]])
  // Góc 0 hướng về +z, góc âm hướng lên trên: phần hở nằm ở phía trên, quay về người xem.
  const start = open ? 32 * DEG : 0
  const sweep = open ? 248 * DEG : Math.PI * 2
  const inside = paint.clone()
  inside.side = DoubleSide
  const metalLip = lip.clone()
  metalLip.side = DoubleSide
  part(
    'nacelle',
    new Mesh(revolve([...outer.filter(([x]) => x >= 0.24), ...inner.filter(([x]) => x >= 0.2)], 96, start, sweep), inside),
    new Mesh(revolve(lipProfile, 96, start, sweep), metalLip),
    ...(open ? [start, start + sweep].map((phi) => new Mesh(sectionFace([...outer, ...inner], phi), cut)) : []),
  )

  const fanBlade = blade(HUB - 0.02, TIP, (t) => ({
    chord: 0.19 + 0.06 * t,
    stagger: (24 + 38 * t ** 0.8) * DEG,
    thick: 0.1 - 0.068 * t,
    camber: 0.055 - 0.045 * t,
  }))
  const rotor = new Group()
  rotor.name = 'rotor'
  const fan = new Group()
  fan.userData.part = 'fan'
  fan.add(ringOf(fanBlade, titanium, FACTS.fanBlades.value, FAN_X))

  const nose = 0.5
  const spinnerProfile = smoothProfile([[nose, 0.001], [nose + 0.05, 0.05], [nose + 0.2, 0.155], [FAN_X - 0.13, HUB - 0.015], [FAN_X + 0.13, HUB + 0.012]])
  const radiusAt = (x: number) => {
    const i = Math.max(1, spinnerProfile.findIndex(([px]) => px >= x))
    const [a, b] = [spinnerProfile[i - 1]!, spinnerProfile[i]!]
    return a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0])
  }
  const spinner = new Group()
  spinner.userData.part = 'spinner'
  spinner.add(new Mesh(revolve(spinnerProfile, 64), black), new Mesh(spiral(radiusAt, nose + 0.06, FAN_X - 0.12), swirl))
  rotor.add(fan, spinner)
  root.add(rotor)

  const guide = blade(0.5, 0.918, () => ({ chord: 0.2, stagger: -9 * DEG, thick: 0.08, camber: 0.05 }), 2, 8)
  part('guideVanes', ringOf(guide, vane, 48, 1.85))

  const coreCowl = smoothProfile([[1.32, 0.485], [1.4, 0.505], [1.9, 0.53], [2.6, 0.6], [3.2, 0.565], [3.75, 0.43], [3.98, 0.375]])
  const nozzle: [number, number][] = [[3.98, 0.375], ...smoothProfile([[3.98, 0.362], [3.8, 0.385], [3.5, 0.42]])]
  const plug = smoothProfile([[3.5, 0.27], [3.8, 0.262], [4.1, 0.185], [L - 0.04, 0.05], [L, 0.001]])
  const nozzleMaterial = hot.clone()
  nozzleMaterial.side = DoubleSide
  // Hai vách chắn ở đầu và cuối lõi, để không nhìn xuyên qua phần ruột chưa dựng.
  const bulkhead = black.clone()
  bulkhead.side = DoubleSide
  part('core', new Mesh(revolve(coreCowl), vane), new Mesh(revolve(nozzle), nozzleMaterial), new Mesh(revolve(plug), hot),
    new Mesh(revolve([[1.32, 0.485], [1.33, 0.27]]), bulkhead), new Mesh(revolve([[3.5, 0.42], [3.51, 0.27]]), bulkhead))

  return {
    root,
    rotor,
    anchors: {
      fan: new Vector3(FAN_X, 0.62, 0),
      spinner: new Vector3(nose + 0.05, 0, 0),
      nacelle: new Vector3(1.4, -0.75, 0.9),
      guideVanes: new Vector3(2.0, 0.55, 0.45),
      core: new Vector3(3.3, 0.45, 0.25),
    },
  }
}
