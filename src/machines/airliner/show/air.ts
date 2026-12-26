import { Color, ConeGeometry, CylinderGeometry, Group, Mesh, MeshBasicMaterial, PlaneGeometry, Quaternion, ShaderMaterial, Vector3 } from 'three'
import { tonnes } from './story'

/** Trời khi bay thử: sáng ở chân trời, xanh sẫm trên đỉnh. Càng lên cao đỉnh trời càng tối. */
export const DAYLIGHT = { low: '#c4dcea', high: '#2a6ba3', space: '#123a66', deep: '#4f86ad' }

/** Biển mây bên dưới. Máy bay đứng yên trong cảnh, mây trôi về sau theo `uShift`. */
export function buildClouds() {
  const uniforms = { uShift: { value: 0 }, uShow: { value: 0 }, uLow: { value: new Color(DAYLIGHT.low) }, uDeep: { value: new Color(DAYLIGHT.deep) } }
  const mesh = new Mesh(new PlaneGeometry(2400, 2400).rotateX(-Math.PI / 2), new ShaderMaterial({
    uniforms, transparent: true, depthWrite: false,
    vertexShader: 'varying vec3 vAt; void main() { vec4 p = modelMatrix * vec4(position, 1.0); vAt = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }',
    fragmentShader: `uniform float uShift, uShow; uniform vec3 uLow, uDeep; varying vec3 vAt;
      float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
      }
      float puff(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * noise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; a *= 0.5; } return s; }
      void main() {
        vec2 p = vec2(vAt.x - uShift, vAt.z) / 95.0;
        float d = puff(p);
        float cover = smoothstep(0.40, 0.62, d);
        // Mặt mây phía đón nắng sáng hơn phía khuất.
        float light = clamp(0.5 + 3.2 * (d - puff(p + vec2(0.10, -0.12))), 0.0, 1.0);
        vec3 cloud = mix(vec3(0.72, 0.80, 0.88), vec3(1.0), light);
        float far = smoothstep(220.0, 900.0, distance(vAt.xz, cameraPosition.xz));
        gl_FragColor = vec4(mix(mix(uDeep, cloud, cover), uLow, far), uShow * (1.0 - smoothstep(850.0, 1150.0, length(vAt.xz))));
        #include <colorspace_fragment>
      }`,
  }))
  mesh.renderOrder = -5
  mesh.visible = false
  return { mesh, uniforms }
}

/** Một tấn lực vẽ dài bấy nhiêu mét. Lực đẩy và lực cản nhỏ hơn lực nâng nhiều, nên phải vẽ to gấp `BOOST` lần mới thấy. */
const PER_TONNE = 0.105
export const BOOST = 6
export type Force = 'lift' | 'weight' | 'thrust' | 'drag'
export const FORCES: Force[] = ['lift', 'weight', 'thrust', 'drag']
export interface ForceState { newtons: number; from: Vector3; along: Vector3 }

/** Bốn mũi tên lực. `set` trả về đầu mũi tên để đặt chữ. */
export function buildForces() {
  const group = new Group()
  const material = new MeshBasicMaterial({ color: '#0b2430', transparent: true })
  const shaft = new CylinderGeometry(0.17, 0.17, 1, 16).translate(0, 0.5, 0)
  const tip = new ConeGeometry(0.55, 1.25, 24).translate(0, 0.625, 0)
  const arrows = FORCES.map(() => {
    const g = new Group()
    const parts = [new Mesh(shaft, material), new Mesh(tip, material)] as const
    g.add(...parts)
    group.add(g)
    return { g, parts }
  })
  const up = new Vector3(0, 1, 0)
  const turn = new Quaternion()
  return {
    group,
    set(forces: Record<Force, ForceState>, shown: number) {
      group.visible = shown > 0.01
      material.opacity = shown
      return FORCES.map((id, i) => {
        const { newtons, from, along } = forces[id]
        const length = tonnes(newtons) * PER_TONNE * (id === 'thrust' || id === 'drag' ? BOOST : 1)
        const { g, parts } = arrows[i]!
        g.visible = length > 0.05
        g.position.copy(from)
        g.quaternion.copy(turn.setFromUnitVectors(up, along))
        const head = Math.min(1, length / 1.25)
        parts[1].scale.setScalar(head)
        parts[1].position.y = length - 1.25 * head
        parts[0].scale.set(1, Math.max(0.001, length - 1.25 * head), 1)
        return from.clone().addScaledVector(along, length + 0.4)
      })
    },
  }
}
