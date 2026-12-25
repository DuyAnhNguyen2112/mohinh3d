import type { ParamDef, Params, ReadoutDef } from '../core/machine'
import { CONFIDENCE_LABEL } from '../core/facts'

const format = (value: number, digits: number) =>
  value.toLocaleString('vi-VN', { minimumFractionDigits: digits, maximumFractionDigits: digits })

export function Slider({ def, value, onChange }: { def: ParamDef; value: number; onChange: (v: number) => void }) {
  const fill = ((value - def.min) / (def.max - def.min)) * 100
  return (
    <div className="slider">
      <div className="slider-head">
        <label htmlFor={`p-${def.id}`}>{def.label}</label>
        <output htmlFor={`p-${def.id}`}>{format(value, def.step < 1 ? 1 : 0)} {def.unit}</output>
      </div>
      <input
        id={`p-${def.id}`} type="range" min={def.min} max={def.max} step={def.step} value={value}
        aria-describedby={`h-${def.id}`} style={{ '--fill': `${fill}%` } as React.CSSProperties}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      {def.marks && (
        <div className="slider-marks">
          {def.marks.map((m) => <button key={m.value} type="button" onClick={() => onChange(m.value)}>{m.label}</button>)}
        </div>
      )}
      <p id={`h-${def.id}`}>{def.help}</p>
    </div>
  )
}

export function Controls<S>({ params, defs, onChange, readouts, state, notes }: {
  params: Params; defs: ParamDef[]; onChange: (id: string, v: number) => void; readouts: ReadoutDef<S>[]; state: S | null; notes: string[]
}) {
  return (
    <section className="deck" aria-label="Điều khiển và số liệu">
      <div className="deck-sliders">
        {defs.map((d) => <Slider key={d.id} def={d} value={params[d.id] ?? d.initial} onChange={(v) => onChange(d.id, v)} />)}
      </div>
      <div>
        <dl className="deck-readouts">
          {readouts.map((r) => (
            <div key={r.id} data-readout={r.id}>
              <dt>{r.label}</dt>
              <dd><strong>{state ? format(r.value(state), r.digits) : '…'}</strong> {r.unit}</dd>
              <dd className="confidence">{CONFIDENCE_LABEL[r.confidence]}</dd>
            </div>
          ))}
        </dl>
        <p className="deck-notes">{notes.join(' ')}</p>
      </div>
    </section>
  )
}
