/**
 * Màu trong cảnh 3D. Mỗi màu chất lưu chỉ mang một nghĩa trên toàn trang;
 * xanh sơn lót và tím thủy lực lấy theo màu thật trong xưởng máy bay.
 */
export const PALETTE = {
  wall: '#dce0d7',
  floor: '#bbc2b5',
  joint: '#98a191',
  paint: '#f4f5f1',
  belly: '#b4bbbd',
  metal: '#9aa1a3',
  darkMetal: '#4b5254',
  rubber: '#2a2d2c',
  primer: '#8d9c45',
  /** Bộ phận đang trỏ vào hoặc đang chọn. */
  select: '#1fae45',
  coldAir: '#2f7fb8',
  hotGas: '#e0562b',
  fuel: '#d9a21b',
  hydraulic: '#7a4fa3',
  warning: '#c8281e',
} as const
