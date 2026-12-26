import {
  BufferGeometry, DoubleSide, Float32BufferAttribute, Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, Vector3,
} from 'three'
import { naca4 } from '../../../core/geometry/airfoil'
import { loft, revolve, sectionFace, smoothProfile } from '../../../core/geometry/loft'
import { densify, patch, type Surface } from '../../../core/geometry/surface'
import { PALETTE } from '../../../core/palette'
import { FACTS } from '../spec'
import { MATERIALS } from './materials'

const DEG = Math.PI / 180
const TIP = FACTS.fanDiameter.value / 2
const HUB = 0.31
const FAN_X = 1.12

const paint = MATERIALS.blue
const duct = new MeshStandardMaterial({ color: '#59625f', roughness: 0.6, metalness: 0.3, side: DoubleSide })
const lip = new MeshStandardMaterial({ color: '#d5dadb', roughness: 0.16, metalness: 1 })
const titanium = new MeshStandardMaterial({ color: '#aab0b3', roughness: 0.28, metalness: 0.95 })
const vane = new MeshStandardMaterial({ color: '#8b9294', roughness: 0.45, metalness: 0.7 })
const hot = new MeshStandardMaterial({ color: '#77716b', roughness: 0.4, metalness: 0.9 })
const cowl = new MeshStandardMaterial({ color: '#6d7376', roughness: 0.38, metalness: 0.85 })
const black = new MeshStandardMaterial({ color: '#2c3130', roughness: 0.5, metalness: 0.2 })
const swirl = new MeshStandardMaterial({ color: '#ffffff', roughness: 0.5, side: DoubleSide })
const cut = new MeshStandardMaterial({ color: PALETTE.primer, roughness: 0.75, side: DoubleSide })

/**
 * Cánh quạt hoặc cánh dẫn dòng, vươn theo trục y. Trục máy là x, khí chảy theo +x.
 * Quạt quay theo chiều dương quanh x nên mép trước nghiêng về phía +z.
 */
function blade(r0: number, r1: number, section: (t: number) => { chord: number; stagger: number; thick: number; camber: number; sweep?: number }, steps = 14, perSide = 12) {
  const rings = Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps
    const { chord, stagger, thick, camber, sweep = 0 } = section(t)
    const [c, s] = [Math.cos(stagger), Math.sin(stagger)]
    return naca4(camber, 0.45, thick, perSide).map(([x, y]) => {
      const along = (x - 0.5) * chord
      const out = y * chord
      return new Vector3(along * c - out * s + sweep, r0 + (r1 - r0) * t, -along * s - out * c)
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

// Biên dạng ngoài đo từ ảnh; phần bên trong phỏng theo tỉ lệ thường gặp của động cơ quạt lớn.
const R = FACTS.nacelleWidth.value / 2
const L = FACTS.nacelleLength.value
const outer = smoothProfile([[0.02, 1.035], [0.12, 1.13], [0.4, 1.235], [0.9, R - 0.005], [1.6, R], [2.3, 1.24], [3, 1.15], [L, 0.985]])
const inner = smoothProfile([[L, 0.968], [3.1, 1.02], [2.3, 1.06], [1.6, 1.052], [0.95, 1.05], [0.5, 1.0], [0.2, 0.955], [0.04, 0.975]])
const lipProfile = smoothProfile([[0.2, 0.955], [0.04, 0.975], [0, 1.0], [0.02, 1.035], [0.12, 1.13], [0.3, 1.21]])
const coreCowl = smoothProfile([[1.42, 0.53], [1.52, 0.56], [2.1, 0.62], [2.8, 0.69], [3.4, 0.645], [3.95, 0.475]])
const collar = smoothProfile([[3.95, 0.475], [4.1, 0.438], [4.28, 0.4]])
const nozzle: [number, number][] = [[4.28, 0.4], ...smoothProfile([[4.28, 0.386], [4.05, 0.41], [3.75, 0.45]])]

/** Nửa vỏ động cơ bị xẻ dọc: `side` 1 là nửa phía +z, -1 là nửa phía -z. Mặt cắt màu sơn lót cho thấy bề dày của vỏ. */
export function buildCowlHalf(side: 1 | -1): Group {
  const half = new Group()
  half.userData.part = 'nacelle'
  const start = side === 1 ? -Math.PI / 2 : Math.PI / 2
  const rim = lip.clone()
  rim.side = DoubleSide
  const turn = (profile: [number, number][], material: MeshStandardMaterial) => new Mesh(revolve(profile, 64, start, Math.PI), material)
  half.add(turn(outer.filter(([x]) => x >= 0.29), paint.clone()), turn([outer.at(-1)!, ...inner.filter(([x]) => x >= 0.2)], duct), turn(lipProfile, rim))
  for (const phi of [start, start + Math.PI]) half.add(new Mesh(sectionFace([...outer, ...inner], phi), cut))
  return half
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

  // Góc 0 hướng về +z, góc âm hướng lên trên: phần hở nằm ở phía trên, quay về người xem.
  const start = open ? 32 * DEG : 0
  const sweep = open ? 248 * DEG : Math.PI * 2
  const skin = paint.clone()
  if (open) skin.side = DoubleSide
  const metalLip = lip.clone()
  metalLip.side = DoubleSide
  // Miệng gió làm mát hình tam giác trên vai vỏ động cơ.
  const radius = (x: number) => {
    const i = Math.max(1, outer.findIndex(([px]) => px >= x))
    const [a, b] = [outer[i - 1]!, outer[i]!]
    return a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]) + 0.006
  }
  const shoulder: Surface = (x, a) => new Vector3(x, radius(x) * Math.cos(a), radius(x) * Math.sin(a))
  const scoop = patch(shoulder, densify([[0.98, 0.74], [1.7, 0.87], [1.76, 0.6]], 0.05, true), true, 8)
  part(
    'nacelle',
    new Mesh(revolve(outer.filter(([x]) => x >= 0.29), 96, start, sweep), skin),
    new Mesh(revolve([outer.at(-1)!, ...inner.filter(([x]) => x >= 0.2)], 96, start, sweep), duct),
    new Mesh(revolve(lipProfile, 96, start, sweep), metalLip),
    ...(open ? [start, start + sweep].map((phi) => new Mesh(sectionFace([...outer, ...inner], phi), cut)) : [new Mesh(scoop, black)]),
  )

  // Cánh quạt bản rộng, uốn chữ S: giữa cánh nhô ra trước, đầu cánh ngả về sau.
  const fanBlade = blade(HUB - 0.03, TIP, (t) => ({
    chord: 0.27 + 0.62 * t - 0.44 * t * t,
    stagger: (20 + 40 * t ** 0.85) * DEG,
    thick: 0.1 - 0.072 * t,
    camber: 0.06 - 0.05 * t,
    sweep: -0.09 * Math.sin(Math.PI * t) + 0.09 * t ** 3,
  }), 18, 14)
  const rotor = new Group()
  rotor.name = 'rotor'
  const fan = new Group()
  fan.userData.part = 'fan'
  fan.add(ringOf(fanBlade, titanium, FACTS.fanBlades.value, FAN_X))

  const nose = 0.56
  const spinnerProfile = smoothProfile([[nose, 0.001], [nose + 0.05, 0.05], [nose + 0.2, 0.17], [FAN_X - 0.13, HUB - 0.015], [FAN_X + 0.15, HUB + 0.012]])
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

  const guide = blade(0.56, 1.058, () => ({ chord: 0.24, stagger: -9 * DEG, thick: 0.08, camber: 0.05 }), 2, 8)
  part('guideVanes', ringOf(guide, vane, 44, 2))

  const plug = smoothProfile([[3.75, 0.29], [4.1, 0.295], [4.5, 0.255], [4.8, 0.13], [5.0, 0.035], [5.05, 0.001]])
  const nozzleMaterial = hot.clone()
  nozzleMaterial.side = DoubleSide
  // Hai vách chắn ở đầu và cuối lõi, để không nhìn xuyên qua phần ruột chưa dựng.
  const bulkhead = black.clone()
  bulkhead.side = DoubleSide
  part('core', new Mesh(revolve(coreCowl), cowl), new Mesh(revolve(collar), titanium), new Mesh(revolve(nozzle), nozzleMaterial), new Mesh(revolve(plug), hot),
    new Mesh(revolve([[1.42, 0.53], [1.43, 0.3]]), bulkhead), new Mesh(revolve([[3.75, 0.45], [3.76, 0.29]]), bulkhead))

  return {
    root,
    rotor,
    anchors: {
      fan: new Vector3(FAN_X, 0.75, 0),
      spinner: new Vector3(nose + 0.05, 0, 0),
      nacelle: new Vector3(1.5, -0.8, 1.0),
      guideVanes: new Vector3(2.1, 0.65, 0.5),
      core: new Vector3(3.9, 0.4, 0.28),
    },
  }
}
