import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react'
import type { Machine, Params } from '../core/machine'
import { Viewer, WebGLUnavailable, type LabelPoint } from '../core/viewer'

export interface StageHandle {
  /** Bay tới xem một bộ phận. */
  focus: (id: string) => void
  /** Trở về góc nhìn toàn máy. */
  overview: () => void
}

interface Props<S> {
  machine: Machine<S>
  params: Params
  ref?: Ref<StageHandle>
  selected?: string | null
  onSelect?: (id: string | null) => void
  /** Gọi khoảng 10 lần mỗi giây, đủ cho mắt đọc số. */
  onState?: (state: S) => void
  /** Tắt hẳn nhãn, dùng cho trang chủ. */
  labels?: boolean
  /** Hiện tên mọi bộ phận đang quay về phía người xem, không chỉ bộ phận đang trỏ vào. */
  showAll?: boolean
  /** Đẩy máy sang phải, tính theo phần bề rộng khung. */
  shift?: number
}

const READOUT_PERIOD = 0.1

export function Stage<S>({ machine, params, ref, selected = null, onSelect, onState, labels = true, showAll = false, shift = 0 }: Props<S>) {
  const host = useRef<HTMLDivElement>(null)
  const viewer = useRef<Viewer<S>>(null)
  const tags = useRef(new Map<string, HTMLElement>())
  const [hovered, setHovered] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  const live = useRef({ params, onSelect, onState, selected, hovered, showAll })

  useEffect(() => { live.current = { params, onSelect, onState, selected, hovered, showAll } })

  useImperativeHandle(ref, () => ({
    focus: (id) => {
      // Trên điện thoại danh sách nằm dưới mô hình, nên cuộn lại cho thấy máy.
      host.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
      viewer.current?.focus(id)
    },
    overview: () => viewer.current?.overview(),
  }), [])

  useEffect(() => {
    let v: Viewer<S>
    try {
      v = new Viewer<S>(host.current!, shift)
    } catch (e) {
      if (!(e instanceof WebGLUnavailable)) throw e
      setFailed(true)
      return
    }
    viewer.current = v
    v.setMachine(machine)
    let state = machine.initialState(live.current.params)
    let since = READOUT_PERIOD
    v.onFrame = (dt) => {
      state = machine.step(state, live.current.params, dt)
      v.update(state, dt)
      if ((since += dt) >= READOUT_PERIOD) {
        since = 0
        live.current.onState?.(state)
      }
    }
    v.onPick = (id) => live.current.onSelect?.(id)
    v.onHover = setHovered
    v.onLabels = (points) => placeTags(points, tags.current, live.current)
    host.current!.dataset.ready = 'true'
    return () => {
      viewer.current = null
      v.dispose()
    }
  }, [machine, shift])

  useEffect(() => viewer.current?.select(selected), [selected, machine])

  if (failed) {
    return (
      <div className="stage stage-failed">
        <p>Trình duyệt này chưa bật được đồ họa 3D (WebGL). Hãy cập nhật trình duyệt, hoặc bật “tăng tốc phần cứng” trong phần cài đặt rồi tải lại trang.</p>
      </div>
    )
  }
  return (
    <div className="stage" ref={host}>
      {labels && machine.parts.map((p) => (
        <span
          key={p.id} className="tag" aria-hidden="true"
          ref={(el) => { if (el) tags.current.set(p.id, el); else tags.current.delete(p.id) }}
        >
          <b>{p.name}</b>
        </span>
      ))}
    </div>
  )
}

/**
 * Đặt nhãn thẳng vào DOM mỗi khung hình, không qua React. Nhãn đang chọn hoặc đang trỏ luôn hiện;
 * các nhãn còn lại nhường chỗ nếu đè lên nhãn đã đặt.
 */
function placeTags(points: LabelPoint[], tags: Map<string, HTMLElement>, view: { selected: string | null; hovered: string | null; showAll: boolean }) {
  const strong = (id: string) => id === view.selected || id === view.hovered
  const placed: { x: number; y: number; w: number }[] = []
  for (const p of points.toSorted((a, b) => Number(strong(b.id)) - Number(strong(a.id)))) {
    const tag = tags.get(p.id)
    if (!tag) continue
    let show = strong(p.id)
    if (!show && view.showAll && p.facing) {
      const w = Number(tag.dataset.w) || (tag.firstElementChild as HTMLElement).offsetWidth
      tag.dataset.w = String(w)
      show = placed.every((q) => Math.abs(q.x - p.x) > (q.w + w) / 2 + 6 || Math.abs(q.y - p.y) > 34)
    }
    if (show) placed.push({ x: p.x, y: p.y, w: Number(tag.dataset.w) || 120 })
    tag.dataset.on = String(show)
    tag.dataset.strong = String(strong(p.id))
    if (show) tag.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px)`
  }
}
