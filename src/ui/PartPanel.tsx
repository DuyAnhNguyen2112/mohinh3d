import type { PartInfo } from '../core/machine'

export function PartPanel({ parts, selected, onSelect }: {
  parts: PartInfo[]; selected: string | null; onSelect: (id: string | null) => void
}) {
  const part = parts.find((p) => p.id === selected)
  return (
    <aside className="panel" aria-label="Giải thích bộ phận">
      <div className="panel-text" aria-live="polite">
        {part ? (
          <>
            <h2>{part.name}</h2>
            <p className="english" lang="en">{part.english}</p>
            <p className="brief">{part.brief}</p>
            <details key={part.id}>
              <summary>Đọc sâu hơn</summary>
              {part.detail.map((d) => <p key={d}>{d}</p>)}
            </details>
          </>
        ) : (
          <>
            <h2>Bấm vào một bộ phận</h2>
            <p className="brief">Kéo để xoay, cuộn hoặc chụm hai ngón để phóng to. Bấm vào chi tiết nào trên mô hình, phần giải thích sẽ hiện ở đây.</p>
          </>
        )}
      </div>
      <ul className="panel-list" aria-label="Danh sách bộ phận">
        {parts.map((p) => (
          <li key={p.id}>
            <button type="button" aria-pressed={p.id === selected} onClick={() => onSelect(p.id === selected ? null : p.id)}>{p.name}</button>
          </li>
        ))}
      </ul>
    </aside>
  )
}
