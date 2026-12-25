import { useEffect, useRef, useState } from 'react'
import type { Machine, Params } from '../core/machine'
import { Viewer, WebGLUnavailable } from '../core/viewer'

interface Props<S> {
  machine: Machine<S>
  params: Params
  selected?: string | null
  onSelect?: (id: string | null) => void
  /** Gọi khoảng 10 lần mỗi giây, đủ cho mắt đọc số. */
  onState?: (state: S) => void
  labels?: boolean
  /** Đẩy máy sang phải, tính theo phần bề rộng khung. */
  shift?: number
}

const READOUT_PERIOD = 0.1

export function Stage<S>({ machine, params, selected = null, onSelect, onState, labels = true, shift = 0 }: Props<S>) {
  const host = useRef<HTMLDivElement>(null)
  const viewer = useRef<Viewer<S>>(null)
  const tags = useRef(new Map<string, HTMLElement>())
  const live = useRef({ params, onSelect, onState })
  const [hovered, setHovered] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => { live.current = { params, onSelect, onState } })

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
    v.onLabels = (points) => {
      for (const p of points) {
        const tag = tags.current.get(p.id)
        if (tag) tag.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px)`
      }
    }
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
          key={p.id} className="tag" aria-hidden="true" data-on={p.id === hovered || p.id === selected}
          ref={(el) => { if (el) tags.current.set(p.id, el); else tags.current.delete(p.id) }}
        >
          <b>{p.name}</b>
        </span>
      ))}
    </div>
  )
}
