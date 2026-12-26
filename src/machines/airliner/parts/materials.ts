import { DoubleSide, MeshPhysicalMaterial, MeshStandardMaterial } from 'three'
import { PALETTE } from '../../../core/palette'

const standard = (color: string, roughness: number, metalness: number) => new MeshStandardMaterial({ color, roughness, metalness })
/** Hình sơn nằm sát vỏ: đẩy nhẹ về phía mắt để không bị vỏ đè lên khi nhìn từ xa. */
const decal = (color: string, roughness = 0.34) =>
  new MeshStandardMaterial({ color, roughness, metalness: 0.03, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })

/** Màu sơn Vietnam Airlines, gốc từ sổ tay nhận diện của hãng rồi chỉnh cho hợp ánh sáng trong cảnh. */
export const LIVERY = { blue: '#125a7c', gold: '#c79044', cream: '#e9e0c8', white: '#f6f6f2' }

export const MATERIALS = {
  blue: standard(LIVERY.blue, 0.32, 0.04),
  gold: standard(LIVERY.gold, 0.32, 0.12),
  cream: standard(LIVERY.cream, 0.34, 0.03),
  goldMark: decal(LIVERY.gold),
  whiteMark: decal(LIVERY.white),
  redMark: decal('#d3222a'),
  yellowMark: decal('#ffd21f'),
  grayMark: decal('#a9b0b1'),
  darkMark: decal('#2a3133'),
  wing: standard('#c3c9ca', 0.36, 0.25),
  control: standard('#d3d8d8', 0.36, 0.15),
  frame: standard('#cfd4d3', 0.4, 0.2),
  bare: standard('#d5dadb', 0.18, 1),
  steel: standard('#9ba2a4', 0.34, 0.85),
  chrome: standard('#eef1f2', 0.08, 1),
  gear: standard('#dfe2df', 0.42, 0.15),
  rubber: standard(PALETTE.rubber, 0.86, 0),
  dark: standard('#33393a', 0.55, 0.25),
  seam: new MeshStandardMaterial({ color: '#0b3d55', roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),
  wingSeam: new MeshStandardMaterial({ color: '#7d8583', roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),
  glass: new MeshPhysicalMaterial({ color: '#25323a', roughness: 0.06, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 0.55 }),
  port: new MeshStandardMaterial({ color: '#d4281c', emissive: '#d4281c', emissiveIntensity: 0.5, roughness: 0.25 }),
  starboard: new MeshStandardMaterial({ color: '#1d9a4b', emissive: '#1d9a4b', emissiveIntensity: 0.5, roughness: 0.25 }),
  lamp: new MeshStandardMaterial({ color: '#ffffff', emissive: '#ffffff', emissiveIntensity: 0.35, roughness: 0.2 }),
}

export const doubleSided = <M extends MeshStandardMaterial>(m: M): M => {
  const c = m.clone()
  c.side = DoubleSide
  return c as M
}
