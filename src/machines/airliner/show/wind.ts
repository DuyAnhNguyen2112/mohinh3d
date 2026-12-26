import {
  AdditiveBlending, Color, DataArrayTexture, Float32BufferAttribute, FloatType, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, NearestFilter,
  RGBAFormat, ShaderMaterial, Vector2, Vector4,
} from 'three'
import { PALETTE } from '../../../core/palette'
import { FLOW_ALPHA } from '../physics/flowSets'
import { STATIONS } from '../physics/flow'
import { onWing } from '../parts/wing'

/** Gió trong cảnh chạy chậm hơn thật bấy nhiêu lần để mắt theo kịp. */
export const SLOW = 5
/** Mép trước cánh ở z = 3 m, để biết gió rối bắt đầu từ đâu. */
const LEAD = onWing(3, [0, 0])
/** Bản lề tấm cản ở z = 4 m. */
const HINGE = onWing(4, [0.66, 0])
const HINGE_SWEEP = (onWing(12, [0.66, 0]).x - HINGE.x) / 8
const SWEEP = (onWing(14, [0, 0]).x - LEAD.x) / 11

const vertex = /* glsl */ `
precision highp sampler2DArray;
uniform sampler2DArray uPaths; uniform ivec4 uLayer; uniform vec4 uWeight; uniform vec2 uView; uniform float uPixel, uTravel, uStall, uBrake; uniform vec2 uLead, uHinge, uBrakeSpan;
attribute vec4 aLine; attribute float aFrom; attribute float aSeed;
varying float vSide; varying float vTime; varying float vSpeed; varying float vX; varying float vKind; varying float vSeed; varying float vY; varying float vNear; varying float vHug;
vec4 at(int i) {
  int line = int(aLine.x);
  vec4 p = uWeight.x * texelFetch(uPaths, ivec3(i, line, uLayer.x), 0) + uWeight.y * texelFetch(uPaths, ivec3(i, line, uLayer.y), 0)
    + uWeight.z * texelFetch(uPaths, ivec3(i, line, uLayer.z), 0) + uWeight.w * texelFetch(uPaths, ivec3(i, line, uLayer.w), 0);
  // Thất tốc: gió sát mặt trên không bám cánh nữa mà cuộn rối, càng về sau càng rộng. Phần này là minh họa.
  float past = p.x - uLead.x - uLead.y * abs(p.z);
  if (aLine.w == 1.0 && uStall > 0.0 && past > 0.0) {
    float size = uStall * min(2.1, 0.3 * past);
    float t = p.x - uTravel;
    float s = aSeed * 40.0;
    p.y += size * (0.45 + 0.5 * sin(0.95 * t + s) + 0.3 * sin(1.9 * t + 1.7 * s));
    p.z += size * 0.5 * sin(1.3 * t + 2.1 * s);
  }
  // Tấm cản dựng lên: gió sát lưng cánh bị hất qua đầu tấm rồi rối ở phía sau. Cũng là minh họa.
  float behind = p.x - uHinge.x - uHinge.y * abs(p.z);
  if (aLine.w == 1.0 && uBrake > 0.01 && behind > -1.2) {
    float hit = uBrake * smoothstep(uBrakeSpan.x - 0.5, uBrakeSpan.x + 0.1, p.z) * (1.0 - smoothstep(uBrakeSpan.y - 0.1, uBrakeSpan.y + 0.5, p.z));
    float t = p.x - uTravel;
    float s = aSeed * 40.0;
    float grow = smoothstep(0.3, 5.0, behind);
    p.y += hit * (0.95 * smoothstep(-1.2, 0.5, behind) + grow * (0.55 * sin(1.2 * t + s) + 0.3 * sin(2.1 * t + 1.7 * s)));
    p.z += hit * grow * 0.5 * sin(1.5 * t + 2.1 * s);
  }
  p.z *= aLine.y;
  return p;
}
void main() {
  int i = int(position.x);
  vec4 p = at(i);
  bool last = i == ${STATIONS.length - 1};
  vec4 q = at(last ? i - 1 : i + 1);
  vSpeed = length(q.xyz - p.xyz) / max(1e-4, abs(q.w - p.w));
  vTime = p.w; vX = p.x; vSide = position.y; vKind = aLine.z; vHug = 1.0 - smoothstep(0.8, 1.7, abs(p.z)); vSeed = aSeed;
  vY = (modelMatrix * vec4(p.xyz, 1.0)).y;
  vec4 a = projectionMatrix * modelViewMatrix * vec4(p.xyz, 1.0);
  vec4 b = projectionMatrix * modelViewMatrix * vec4(q.xyz, 1.0);
  vNear = smoothstep(1.5, 6.0, a.w);
  if (a.w < 0.3 || b.w < 0.3 || p.x < aFrom) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec2 d = (b.xy / b.w - a.xy / a.w) * uView * (last ? -1.0 : 1.0);
  float l = length(d);
  d = l < 1e-5 ? vec2(1.0, 0.0) : d / l;
  float world = aLine.z > 2.5 ? 0.09 : 0.032;
  float width = clamp(world * uView.y * projectionMatrix[1][1] / a.w, 1.3 * uPixel, 4.5 * uPixel);
  a.xy += vec2(-d.y, d.x) * position.y * width / uView * a.w;
  gl_Position = a;
}`
const fragment = /* glsl */ `
uniform float uOpacity, uFront, uJet, uDensity, uTip; uniform vec3 uSlow, uFast, uHot;
varying float vSide; varying float vTime; varying float vSpeed; varying float vX; varying float vKind; varying float vSeed; varying float vY; varying float vNear; varying float vHug;
uniform float uTravel, uSteep;
void main() {
  // Mỗi đường có một số riêng; góc nhìn nào gió chồng lên nhau quá dày thì chỉ giữ lại một phần.
  float keep = vKind > 0.5 ? 1.0 : smoothstep(uDensity, uDensity - 0.08, fract(vSeed * 7.31));
  // Mũi chếch nhiều thì các đường gió sát thân chụm lại thành một vệt dày trước mũi; làm mờ đoạn đó.
  keep *= 1.0 - vHug * uSteep * (1.0 - smoothstep(-1.0, 3.0, vX));
  if (keep < 0.01) discard;
  float gap = vKind > 2.5 ? 7.0 : 17.0;
  float f = fract((vTime - uTravel) / gap + vSeed);
  float head = pow(f, 3.5) * smoothstep(1.0, 0.985, f);
  float line = 1.0 - vSide * vSide;
  float ends = smoothstep(-18.0, -7.0, vX) * (1.0 - smoothstep(48.0, 66.0, vX));
  float front = 1.0 - smoothstep(uFront - 6.0, uFront, vX);
  float quick = smoothstep(0.78, 1.28, vSpeed);
  vec3 color = mix(uSlow, uFast, quick);
  float glow = mix(0.07, 0.1, quick) + head * mix(0.5, 0.85, quick);
  if (vKind > 0.5 && vKind < 1.5) { glow = glow * 1.2 + 0.32 * uTip * smoothstep(20.0, 26.0, vX); color = mix(color, uFast, 0.7 * uTip); }
  if (vKind > 2.5) { color = uHot; glow = (0.1 + head) * uJet * (1.0 - smoothstep(18.0, 40.0, vX)) * 0.8; }
  else if (vKind > 1.5) glow *= mix(0.6, 1.0, uJet);
  gl_FragColor = vec4(color, 1.0) * glow * line * ends * front * uOpacity * vNear * keep;
  #include <colorspace_fragment>
}`

export interface Wind {
  mesh: Mesh
  set(alpha: number, flap: number): void
  uniforms: Record<'uTravel' | 'uOpacity' | 'uFront' | 'uJet' | 'uPixel' | 'uDensity' | 'uTip' | 'uStall' | 'uSteep' | 'uBrake', { value: number }> & { uView: { value: Vector2 }; uBrakeSpan: { value: Vector2 } }
}

/** Đọc các đường gió đã tính sẵn và dựng thành những vệt sáng trôi theo đúng tốc độ gió ở từng chỗ. */
export function buildWind(file: ArrayBuffer): Wind {
  const raw = new Int16Array(file)
  const [sets, lines, stations] = [raw[0]!, raw[1]!, raw[2]!]
  const head = 4 + lines * 2
  const data = new Float32Array(sets * lines * stations * 4)
  // Tệp chỉ ghi hiệu số giữa hai điểm liền nhau; cộng dồn để ra tọa độ.
  for (let i = 0; i < sets * lines * stations * 3; i++) if (i % (stations * 3) > 2) raw[head + i]! += raw[head + i - 3]!
  for (let i = 0, k = head, o = 0; i < sets * lines * stations; i++, o += 4) {
    data[o] = STATIONS[i % stations]!
    data[o + 1] = raw[k++]! / 500
    data[o + 2] = raw[k++]! / 500
    data[o + 3] = raw[k++]! / 50
  }
  const paths = new DataArrayTexture(data, stations, lines, sets)
  Object.assign(paths, { format: RGBAFormat, type: FloatType, minFilter: NearestFilter, magFilter: NearestFilter })
  paths.needsUpdate = true

  const g = new InstancedBufferGeometry()
  const position: number[] = []
  const index: number[] = []
  for (let i = 0; i < stations; i++) {
    position.push(i, -1, 0, i, 1, 0)
    if (i < stations - 1) index.push(2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2)
  }
  g.setAttribute('position', new Float32BufferAttribute(position, 3))
  g.setIndex(index)
  const [line, from, seed] = [new Float32Array(lines * 8), new Float32Array(lines * 2), new Float32Array(lines * 2)]
  for (let i = 0; i < lines * 2; i++) {
    const n = i % lines
    const kind = raw[4 + n * 2]!
    line.set([n, i < lines ? 1 : -1, kind % 10, Math.floor(kind / 10)], i * 4)
    from[i] = raw[5 + n * 2]! / 100
    seed[i] = (i * 0.618034) % 1
  }
  g.setAttribute('aLine', new InstancedBufferAttribute(line, 4))
  g.setAttribute('aFrom', new InstancedBufferAttribute(from, 1))
  g.setAttribute('aSeed', new InstancedBufferAttribute(seed, 1))
  g.instanceCount = lines * 2

  // Cùng một màu lam của không khí lạnh: chậm thì trầm, nhanh thì sáng gần trắng.
  const cold = new Color(PALETTE.coldAir)
  const uniforms = {
    uPaths: { value: paths }, uLayer: { value: [0, 0, 0, 0] }, uWeight: { value: new Vector4(1, 0, 0, 0) },
    uView: { value: new Vector2(1, 1) }, uPixel: { value: 1 }, uTravel: { value: 0 }, uOpacity: { value: 0 }, uFront: { value: 80 }, uJet: { value: 0 }, uDensity: { value: 1.1 }, uTip: { value: 0 }, uStall: { value: 0 }, uSteep: { value: 0 }, uBrake: { value: 0 }, uBrakeSpan: { value: new Vector2() }, uHinge: { value: new Vector2(HINGE.x - 4 * HINGE_SWEEP, HINGE_SWEEP) }, uLead: { value: new Vector2(LEAD.x - 3 * SWEEP, SWEEP) },
    uSlow: { value: cold.clone().multiplyScalar(0.95) }, uFast: { value: cold.clone().lerp(new Color('#ffffff'), 0.72) }, uHot: { value: new Color(PALETTE.hotGas) },
  }
  const mesh = new Mesh(g, new ShaderMaterial({ uniforms, vertexShader: vertex, fragmentShader: fragment, transparent: true, depthWrite: false, blending: AdditiveBlending, side: 2 }))
  mesh.frustumCulled = false
  mesh.renderOrder = 5
  return {
    mesh,
    uniforms,
    set(alpha, flap) {
      const a = Math.min(FLOW_ALPHA.length - 1.0001, Math.max(0, (alpha - FLOW_ALPHA[0]!) / (FLOW_ALPHA[1]! - FLOW_ALPHA[0]!)))
      const i = Math.floor(a)
      const [t, f] = [a - i, Math.min(1, Math.max(0, flap))]
      uniforms.uLayer.value = [i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 3]
      uniforms.uWeight.value.set((1 - t) * (1 - f), (1 - t) * f, t * (1 - f), t * f)
    },
  }
}
