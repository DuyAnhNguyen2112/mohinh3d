export type Point2 = [number, number]

/**
 * Biên dạng cánh NACA 4 số, dây cung dài 1, x từ mép trước (0) tới mép sau (1).
 * Điểm chạy: mép sau → mặt trên → mép trước → mặt dưới → mép sau.
 */
export function naca4(camber: number, camberAt: number, thickness: number, perSide = 24): Point2[] {
  const half = (x: number) =>
    5 * thickness *
    (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x ** 2 + 0.2843 * x ** 3 - 0.1036 * x ** 4)
  const mean = (x: number): Point2 => {
    if (camber === 0) return [0, 0]
    return x < camberAt
      ? [(camber / camberAt ** 2) * (2 * camberAt * x - x * x), ((2 * camber) / camberAt ** 2) * (camberAt - x)]
      : [
          (camber / (1 - camberAt) ** 2) * (1 - 2 * camberAt + 2 * camberAt * x - x * x),
          ((2 * camber) / (1 - camberAt) ** 2) * (camberAt - x),
        ]
  }
  const side = (x: number, sign: 1 | -1): Point2 => {
    const [y, slope] = mean(x)
    const a = Math.atan(slope)
    const t = half(x)
    return [x - sign * t * Math.sin(a), y + sign * t * Math.cos(a)]
  }
  // Chia theo cosin để dày điểm ở mép trước, nơi độ cong lớn nhất.
  const xs = Array.from({ length: perSide + 1 }, (_, i) => (1 + Math.cos((Math.PI * i) / perSide)) / 2)
  const upper = xs.map((x) => side(x, 1))
  const lower = xs.slice(0, -1).reverse().map((x) => side(x, -1))
  return [...upper, ...lower]
}
