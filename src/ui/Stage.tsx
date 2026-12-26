import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react'
import type { Machine, Params } from '../core/machine'
import { Viewer, WebGLUnavailable, type CalloutPoint } from '../core/viewer'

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
  /** Tắt nhãn và tô màu, dùng cho trang chủ. */
  labels?: boolean
  /** Đẩy máy sang phải, tính theo phần bề rộng khung. */
  shift?: number
}

const READOUT_PERIOD = 0.1

export const NoWebGL = () => (
  <div className="stage stage-failed">
    <p>Trình duyệt này chưa bật được đồ họa 3D (WebGL). Hãy cập nhật trình duyệt, hoặc bật “tăng tốc phần cứng” trong phần cài đặt rồi tải lại trang.</p>
  </div>
)

export function Stage<S>({ machine, params, ref, selected = null, onSelect, onState, labels = true, shift = 0 }: Props<S>) {
  const host = useRef<HTMLDivElement>(null)
  const viewer = useRef<Viewer<S>>(null)
  const callout = useRef<HTMLDivElement>(null)
  const [active, setActive] = useState<string | null>(null)
  /** Bộ phận có nhãn đang mở phần giải thích dài. */
  const [open, setOpen] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  const live = useRef({ params, onSelect, onState })

  useEffect(() => { live.current = { params, onSelect, onState } })

  useImperativeHandle(ref, () => ({
    focus: (id) => {
      setOpen(null)
      // Trên điện thoại danh sách nằm dưới mô hình, nên cuộn lại cho thấy máy.
      host.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
      viewer.current?.focus(id)
    },
    overview: () => {
      setOpen(null)
      viewer.current?.overview()
    },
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
    v.onPick = (id) => {
      setOpen(null)
      live.current.onSelect?.(id)
    }
    v.highlight = labels
    v.onActive = setActive
    v.onCallout = (p) => { if (callout.current) placeCallout(callout.current, p) }
    v.reaching = corridor(callout)
    host.current!.dataset.ready = 'true'
    return () => {
      viewer.current = null
      v.dispose()
    }
  }, [machine, shift, labels])

  useEffect(() => viewer.current?.select(selected), [selected, machine])
  useEffect(() => {
    viewer.current?.hold(open !== null)
    if (open === null) return
    const close = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(null) }
    addEventListener('keydown', close)
    return () => removeEventListener('keydown', close)
  }, [open])

  if (failed) return <NoWebGL />
  const part = labels ? machine.parts.find((p) => p.id === active) : undefined
  return (
    <div className="stage" ref={host}>
      {part && (
        // key đổi theo bộ phận để hiệu ứng chạy lại từ đầu mỗi khi trỏ sang bộ phận khác.
        <div key={part.id} ref={callout} className="callout" data-open={open === part.id}>
          <i />
          <div className="card">
            <h2>{part.name} <span lang="en">{part.english}</span></h2>
            <p>{open === part.id ? part.brief : part.hint}</p>
            <div className="card-more" id="card-more" inert={open !== part.id}>
              <div>{part.detail.map((d) => <p key={d}>{d}</p>)}</div>
            </div>
            <button type="button" aria-expanded={open === part.id} aria-controls="card-more"
              onClick={() => { setOpen(open === part.id ? null : part.id); onSelect?.(part.id) }}>
              {open === part.id ? 'Thu gọn' : 'Xem thêm'}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

/** Phần thanh dẫn chiếm theo mỗi chiều, khớp với --reach-x và --reach-y trong styles.css. */
const REACH = { x: 34, y: 42 }
const MARGIN = 8
/** Con trỏ có bấy nhiêu mili giây để đi từ bộ phận sang nhãn. */
const REACH_TIME = 700

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

/**
 * Đặt nhãn thẳng vào DOM mỗi khung hình, không qua React. Nhãn lật sang phía còn chỗ và luôn nằm trọn trong khung.
 * `top0`, `bottom0` là phần mép trên và mép dưới thẻ không được lấn vào, ví dụ thanh tiêu đề hay bảng chỉnh.
 */
export function placeCallout(el: HTMLElement, { x, y, visible }: CalloutPoint, top0 = MARGIN, bottom0 = 0) {
  const box = el.lastElementChild as HTMLElement
  const frame = el.parentElement!
  const [w, h] = [box.offsetWidth, box.offsetHeight]
  const room = {
    right: x + REACH.x + w + MARGIN < frame.clientWidth, left: x - REACH.x - w - MARGIN > 0,
    up: y - REACH.y - h - top0 > 0, down: y + REACH.y + h + MARGIN < frame.clientHeight - bottom0,
  }
  // Giữ phía đang dùng nếu vẫn đủ chỗ, để nhãn không lật qua lật lại.
  if (!el.dataset.side || !room[el.dataset.side as 'left' | 'right']) el.dataset.side = room.right || !room.left ? 'right' : 'left'
  if (!el.dataset.drop || (!room[el.dataset.drop as 'up' | 'down'] && room.up !== room.down)) el.dataset.drop = room.up || !room.down ? 'up' : 'down'
  const left = clamp(el.dataset.side === 'right' ? x + REACH.x : x - REACH.x - w, MARGIN, frame.clientWidth - w - MARGIN)
  const top = clamp(el.dataset.drop === 'up' ? y - REACH.y - h : y + REACH.y, top0, frame.clientHeight - bottom0 - h - MARGIN)
  box.style.left = `${(left - x).toFixed(1)}px`
  box.style.top = `${(top - y).toFixed(1)}px`
  // Khung hẹp, nhãn đè lên chính điểm đang chỉ: bỏ thanh dẫn.
  el.dataset.covered = String(x > left - 4 && x < left + w + 4 && y > top - 4 && y < top + h + 4)
  el.dataset.on = String(visible)
  el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`
}

/**
 * Cho con trỏ một lối đi từ bộ phận sang nhãn: chừng nào nó còn tiến lại gần nhãn thì nhãn chưa đổi,
 * dù dọc đường lướt qua bộ phận khác. Không có lối này thì nhãn biến mất trước khi bấm được "Xem thêm".
 */
export function corridor(callout: { current: HTMLElement | null }) {
  let trip = { start: 0, seen: 0, gap: Infinity }
  return (x: number, y: number) => {
    const el = callout.current
    if (!el || el.dataset.on !== 'true') return false
    const now = performance.now()
    if (now - trip.seen > 250) trip = { start: now, seen: now, gap: Infinity }
    const box = (el.lastElementChild as HTMLElement).getBoundingClientRect()
    const frame = el.parentElement!.getBoundingClientRect()
    const [px, py] = [x + frame.left, y + frame.top]
    const gap = Math.hypot(px - clamp(px, box.left, box.right), py - clamp(py, box.top, box.bottom))
    const reaching = gap < 130 && gap <= trip.gap + 1 && now - trip.start < REACH_TIME
    trip = { start: trip.start, seen: now, gap: Math.min(trip.gap, gap) }
    return reaching
  }
}
