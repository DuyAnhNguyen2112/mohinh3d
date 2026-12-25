/**
 * Nội suy bậc ba đơn điệu (PCHIP): đi qua mọi điểm và không vọt quá giữa hai điểm,
 * nên thân máy bay không bị gợn dù các trạm cách nhau không đều.
 */
export function monotone(points: [number, number][]): (x: number) => number {
  const n = points.length
  const xs = points.map((p) => p[0])
  const ys = points.map((p) => p[1])
  const h = xs.slice(1).map((x, i) => x - xs[i]!)
  const d = h.map((w, i) => (ys[i + 1]! - ys[i]!) / w)
  if (h.some((w) => w <= 0)) throw new Error('monotone: các điểm phải tăng dần theo x')
  const m = ys.map((_, i) => {
    if (i === 0) return d[0]!
    if (i === n - 1) return d[n - 2]!
    const [a, b] = [d[i - 1]!, d[i]!]
    if (a * b <= 0) return 0
    const w1 = 2 * h[i]! + h[i - 1]!
    const w2 = h[i]! + 2 * h[i - 1]!
    return (w1 + w2) / (w1 / a + w2 / b)
  })
  return (x) => {
    const c = Math.min(xs[n - 1]!, Math.max(xs[0]!, x))
    let i = 0
    while (i < n - 2 && c > xs[i + 1]!) i++
    const t = (c - xs[i]!) / h[i]!
    const [t2, t3] = [t * t, t * t * t]
    return (2 * t3 - 3 * t2 + 1) * ys[i]! + (t3 - 2 * t2 + t) * h[i]! * m[i]! +
      (3 * t2 - 2 * t3) * ys[i + 1]! + (t3 - t2) * h[i]! * m[i + 1]!
  }
}

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
export const range = (n: number) => Array.from({ length: n }, (_, i) => i)
/** n + 1 số chia đều từ a tới b. */
export const linspace = (a: number, b: number, n: number) => range(n + 1).map((i) => lerp(a, b, i / n))
