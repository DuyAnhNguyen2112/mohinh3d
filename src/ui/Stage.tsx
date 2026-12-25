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

export function Stage<S>({ machine, params, ref, selected = null, onSelect, onState, labels = true, shift = 0 }: Props<S>) {
  const host = useRef<HTMLDivElement>(null)
  const viewer = useRef<Viewer<S>>(null)
  const callout = useRef<HTMLDivElement>(null)
  const [active, setActive] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  const live = useRef({ params, onSelect, onState })

  useEffect(() => { live.current = { params, onSelect, onState } })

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
    v.highlight = labels
    v.onActive = setActive
    v.onCallout = (p) => { if (callout.current) placeCallout(callout.current, p) }
    host.current!.dataset.ready = 'true'
    return () => {
      viewer.current = null
      v.dispose()
    }
  }, [machine, shift, labels])

  useEffect(() => viewer.current?.select(selected), [selected, machine])

  if (failed) {
    return (
      <div className="stage stage-failed">
        <p>Trình duyệt này chưa bật được đồ họa 3D (WebGL). Hãy cập nhật trình duyệt, hoặc bật “tăng tốc phần cứng” trong phần cài đặt rồi tải lại trang.</p>
      </div>
    )
  }
  const part = labels ? machine.parts.find((p) => p.id === active) : undefined
  return (
    <div className="stage" ref={host}>
      {part && (
        // key đổi theo bộ phận để hiệu ứng chạy lại từ đầu mỗi khi trỏ sang bộ phận khác.
        <div key={part.id} ref={callout} className="callout" aria-hidden="true">
          <i />
          <div><b>{part.name}</b><p>{part.hint}</p></div>
        </div>
      )}
    </div>
  )
}

/** Phần thanh dẫn chiếm theo mỗi chiều, khớp với --reach-x và --reach-y trong styles.css. */
const REACH = { x: 34, y: 42 }
const MARGIN = 8

/** Đặt nhãn thẳng vào DOM mỗi khung hình, không qua React. Nhãn lật sang phía còn chỗ khi sát mép khung. */
function placeCallout(el: HTMLElement, { x, y, visible }: CalloutPoint) {
  const box = el.lastElementChild as HTMLElement
  const frame = el.parentElement!
  const [w, h] = [box.offsetWidth + REACH.x + MARGIN, box.offsetHeight + REACH.y + MARGIN]
  const room = { right: x + w < frame.clientWidth, left: x - w > 0, up: y - h > 0, down: y + h < frame.clientHeight }
  // Giữ phía đang dùng nếu vẫn đủ chỗ, để nhãn không lật qua lật lại.
  if (!el.dataset.side || !room[el.dataset.side as 'left' | 'right']) el.dataset.side = room.right || !room.left ? 'right' : 'left'
  if (!el.dataset.drop || !room[el.dataset.drop as 'up' | 'down']) el.dataset.drop = room.up || !room.down ? 'up' : 'down'
  // Khung hẹp như điện thoại: hai bên đều thiếu chỗ thì kéo nhãn trở vào trong.
  const over = el.dataset.side === 'right' ? x + w - frame.clientWidth : w - x
  box.style.setProperty('--over', `${Math.max(0, over).toFixed(0)}px`)
  el.dataset.on = String(visible)
  el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`
}
