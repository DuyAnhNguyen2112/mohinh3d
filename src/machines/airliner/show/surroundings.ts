import {
  AdditiveBlending, BackSide, BoxGeometry, CanvasTexture, Color, Group, Mesh, MeshBasicMaterial,
  PMREMGenerator, Scene, ShaderMaterial, SphereGeometry, Sprite, SpriteMaterial, type Texture, Vector3, type WebGLRenderer,
} from 'three'
import { PALETTE } from '../../../core/palette'
import { DAYLIGHT } from './air'

/** Màu trời đêm: xanh dầu lấy từ chính màu sơn máy bay, tối dần lên cao. */
const NIGHT = { low: '#17495c', high: '#0a2634' }

export const BANKS = 7
/** Phản chiếu của xưởng khi còn `on` dãy đèn sáng. Tắt hết thì chỉ còn hai vệt sáng dài hắt lên vỏ máy bay. */
function hall(renderer: WebGLRenderer, on: number): Texture {
  const scene = new Scene()
  const add = (w: number, h: number, d: number, x: number, y: number, z: number, color: string, power = 1, side = 0) => {
    const m = new MeshBasicMaterial({ color: new Color(color).multiplyScalar(power) })
    if (side) m.side = BackSide
    const mesh = new Mesh(new BoxGeometry(w, h, d), m)
    mesh.position.set(x, y, z)
    scene.add(mesh)
  }
  const day = on / BANKS
  const mix = (a: string, b: string) => `#${new Color(b).lerp(new Color(a), day).getHexString()}`
  add(60, 22, 60, 0, 8, 0, mix('#c6cbc3', '#2a6076'), 0.32 + 0.43 * day, 1)
  add(59, 0.4, 59, 0, -2.6, 0, mix('#9fa69b', '#1c4656'), 0.22 + 0.33 * day)
  for (let i = -3; i <= 3; i++) if (i + 3 < on) add(50, 0.2, 1.6, 0, 18, i * 8, '#ffffff', 7)
  if (on > 0) add(0.3, 13, 44, -29, 5, 0, '#f4f8ff', 2.6 * day)
  if (on < BANKS) {
    add(46, 0.3, 1.1, 0, 17, 9, '#cfeaff', 9 * (1 - day))
    add(46, 0.3, 0.8, 0, 13, -20, '#9fd0ea', 7 * (1 - day))
    add(0.3, 5, 9, 28, 6, -10, '#ffdcae', 2.4 * (1 - day))
  }
  const pmrem = new PMREMGenerator(renderer)
  const texture = pmrem.fromScene(scene, 0.03).texture
  pmrem.dispose()
  return texture
}
export const hallStages = (renderer: WebGLRenderer) => Array.from({ length: BANKS + 1 }, (_, i) => hall(renderer, i))

/** Vòm trời: tường xưởng sáng đều ban ngày, chuyển thành trời đêm có quầng sáng ở chân trời, hoặc trời xanh khi bay thử. */
export function buildSky() {
  const uniforms = { uDay: { value: 1 }, uWall: { value: new Color(PALETTE.wall) }, uLow: { value: new Color(NIGHT.low) }, uHigh: { value: new Color(NIGHT.high) }, uSky: { value: 0 }, uAirLow: { value: new Color(DAYLIGHT.low) }, uAirHigh: { value: new Color(DAYLIGHT.high) } }
  const mesh = new Mesh(new SphereGeometry(900, 48, 32), new ShaderMaterial({
    uniforms, side: BackSide, depthWrite: false,
    vertexShader: 'varying vec3 vAt; void main() { vAt = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float uDay, uSky; uniform vec3 uWall, uLow, uHigh, uAirLow, uAirHigh; varying vec3 vAt;
      float noise(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void main() {
        float h = normalize(vAt).y;
        vec3 night = mix(uLow, uHigh, smoothstep(-0.02, 0.34, abs(h + 0.01)));
        vec3 air = mix(uAirLow, uAirHigh, smoothstep(0.02, 0.85, h));
        gl_FragColor = vec4(mix(mix(night, uWall, uDay), air, uSky), 1.0);
        #include <colorspace_fragment>
        gl_FragColor.rgb += (noise(gl_FragCoord.xy) - 0.5) / 180.0;
      }`,
  }))
  mesh.renderOrder = -10
  return { mesh, uniforms }
}


function glowTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const x = c.getContext('2d')!
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64)
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.08, 'rgba(255,255,255,.8)'); g.addColorStop(0.25, 'rgba(255,255,255,.2)'); g.addColorStop(1, 'rgba(255,255,255,0)')
  x.fillStyle = g
  x.fillRect(0, 0, 128, 128)
  return new CanvasTexture(c)
}
/** Quầng sáng của các đèn trên máy bay. `blink`: 0 sáng đều, 1 nháy đỏ, 2 chớp trắng. */
export function buildLamps(tipLeft: Vector3, tail: Vector3) {
  const map = glowTexture()
  const group = new Group()
  const lamp = (at: Vector3, color: string, size: number, blink = 0) => {
    const s = new Sprite(new SpriteMaterial({ map, color, blending: AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 }))
    s.position.copy(at)
    s.scale.setScalar(size)
    s.renderOrder = 6
    group.add(s)
    return { s, blink }
  }
  const right = tipLeft.clone().setZ(-tipLeft.z)
  const v = (x: number, y: number, z: number) => new Vector3(x, y, z)
  const all = [
    lamp(tipLeft, '#ff2b1c', 2.4), lamp(right, '#27e06a', 2.4), lamp(tail, '#ffffff', 1.6),
    lamp(v(14.6, 2.2, 0), '#ff2a1a', 3.2, 1), lamp(v(14.57, -2.4, 0), '#ff2a1a', 3, 1),
    lamp(tipLeft.clone().add(v(0.4, 0.05, 0.05)), '#ffffff', 5, 2), lamp(right.clone().add(v(0.4, 0.05, -0.05)), '#ffffff', 5, 2),
  ]
  return {
    group,
    set(t: number, night: number) {
      all.forEach(({ s, blink }) => {
        const pulse = blink === 1 ? Math.max(0, 1 - ((t % 1.2) / 0.25)) : blink === 2 ? ((t % 1.3) < 0.05 || ((t % 1.3) > 0.13 && (t % 1.3) < 0.18) ? 1 : 0) : 1
        s.material.opacity = night * pulse
      })
    },
  }
}
