import { use, useRef, useState } from 'react'
import { CONFIDENCE_LABEL } from '../core/facts'
import { initialParams, type Machine } from '../core/machine'
import { MACHINES } from '../machines/registry'
import { Controls } from './Controls'
import { PartPanel } from './PartPanel'
import { Stage, type StageHandle } from './Stage'

const loaded = new Map<string, Promise<Machine>>()
/** Mỗi máy chỉ tải một lần; use() cần cùng một promise giữa các lần vẽ. */
export function machineById(id: string) {
  const entry = MACHINES.find((m) => m.id === id)
  if (!entry?.load) return null
  const promise = loaded.get(id) ?? entry.load()
  loaded.set(id, promise)
  return promise
}

export function Home({ machine: promise }: { machine: Promise<Machine> }) {
  const machine = use(promise)
  const [params] = useState(() => initialParams(machine.params))
  return (
    <main className="home">
      <div className="home-text">
        <h1>Máy móc chạy thế nào?</h1>
        <p>Xoay, bấm vào từng bộ phận và kéo thanh thông số để thấy cỗ máy phản ứng ra sao.</p>
        <ul>
          {MACHINES.map((m) => (
            <li key={m.id}>
              {m.load ? <a href={`#${m.id}`}>{m.name}</a> : <span>{m.name}</span>}
              <small>{m.note}</small>
            </li>
          ))}
        </ul>
      </div>
      <Stage machine={machine} params={params} labels={false} shift={0.2} onSelect={() => { location.hash = machine.id }} />
    </main>
  )
}

export function MachinePage({ machine: promise }: { machine: Promise<Machine> }) {
  const machine = use(promise)
  const [params, setParams] = useState(() => initialParams(machine.params))
  const [selected, setSelected] = useState<string | null>(null)
  const [state, setState] = useState<unknown>(null)
  const stage = useRef<StageHandle>(null)
  const choose = (id: string | null) => {
    setSelected(id)
    if (id) stage.current?.focus(id)
  }
  return (
    <main className="machine">
      <header>
        <a href="#">Tất cả máy</a>
        <h1>{machine.name}</h1>
        <p>{machine.summary}</p>
        <a href="#nguon">Nguồn số liệu</a>
      </header>
      <Stage ref={stage} machine={machine} params={params} selected={selected} onSelect={setSelected} onState={setState} />
      <div className="stage-tools">
        <button type="button" onClick={() => { setSelected(null); stage.current?.overview() }}>Xem toàn máy</button>
      </div>
      <PartPanel parts={machine.parts} selected={selected} onSelect={choose} />
      <Controls defs={machine.params} params={params} readouts={machine.readouts} state={state} notes={machine.caveats}
        onChange={(id, v) => setParams((p) => ({ ...p, [id]: v }))} />
    </main>
  )
}

export function SourcesPage({ machine: promise }: { machine: Promise<Machine> }) {
  const machine = use(promise)
  return (
    <main className="sources">
      <a href={`#${machine.id}`}>Quay lại {machine.name.toLowerCase()}</a>
      <h1>Nguồn số liệu</h1>
      <p>
        “Đã xác minh” là số đọc trực tiếp từ tài liệu ghi bên cạnh. “Ước tính” là số suy ra hoặc lấy từ nguồn thứ cấp.
        “Giả định” là số chúng tôi tự chọn cho hợp lý vì chưa tìm được tài liệu.
      </p>
      <div className="table-scroll">
        <table>
          <thead><tr><th>Thông số</th><th>Giá trị</th><th>Độ tin cậy</th><th>Nguồn</th></tr></thead>
          <tbody>
            {Object.entries(machine.facts).map(([id, f]) => {
              const s = f.source ? machine.sources[f.source] : undefined
              return (
                <tr key={id}>
                  <td>{f.note}</td>
                  <td className="number">{f.value.toLocaleString('vi-VN', { maximumFractionDigits: 4 })} {f.unit}</td>
                  <td>{CONFIDENCE_LABEL[f.confidence]}</td>
                  <td>{s ? <a href={s.url}>{s.publisher}</a> : 'Không có'}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <h2>Tài liệu</h2>
      <ul>
        {Object.entries(machine.sources).map(([id, s]) => (
          <li key={id}>
            <a href={s.url}>{s.title}</a>, {s.publisher}{s.issued && `, ${s.issued}`}. Tra ngày {s.accessed.split('-').reverse().join('/')}.
          </li>
        ))}
      </ul>
      <p>Tên và logo trên mô hình thuộc về các hãng sở hữu, chỉ dùng để mô tả đúng chiếc máy bay ngoài đời. Trang này là mô hình học tập, không thuộc và không liên kết với các hãng đó.</p>
    </main>
  )
}
