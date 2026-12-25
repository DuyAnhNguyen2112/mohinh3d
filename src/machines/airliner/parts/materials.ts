import { DoubleSide, MeshPhysicalMaterial, MeshStandardMaterial } from 'three'
import { PALETTE } from '../../../core/palette'

const standard = (color: string, roughness: number, metalness: number) => new MeshStandardMaterial({ color, roughness, metalness })

export const MATERIALS = {
  paint: standard(PALETTE.paint, 0.3, 0.04),
  belly: standard(PALETTE.belly, 0.38, 0.06),
  wing: standard('#c3c9ca', 0.36, 0.25),
  control: standard('#d3d8d8', 0.36, 0.15),
  bare: standard('#d5dadb', 0.18, 1),
  steel: standard('#9ba2a4', 0.34, 0.85),
  chrome: standard('#eef1f2', 0.08, 1),
  gear: standard('#dfe2df', 0.42, 0.15),
  rubber: standard(PALETTE.rubber, 0.86, 0),
  dark: standard('#33393a', 0.55, 0.25),
  seam: new MeshStandardMaterial({ color: '#7d8583', roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),
  glass: new MeshPhysicalMaterial({ color: '#141c20', roughness: 0.06, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.03 }),
  port: new MeshStandardMaterial({ color: '#d4281c', emissive: '#d4281c', emissiveIntensity: 0.5, roughness: 0.25 }),
  starboard: new MeshStandardMaterial({ color: '#1d9a4b', emissive: '#1d9a4b', emissiveIntensity: 0.5, roughness: 0.25 }),
  lamp: new MeshStandardMaterial({ color: '#ffffff', emissive: '#ffffff', emissiveIntensity: 0.35, roughness: 0.2 }),
}

export const doubleSided = <M extends MeshStandardMaterial>(m: M): M => {
  const c = m.clone()
  c.side = DoubleSide
  return c as M
}
