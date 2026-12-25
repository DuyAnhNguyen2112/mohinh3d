import type { PartInfo } from '../core/machine'

export function PartPanel({ parts, selected, onSelect }: {
  parts: PartInfo[]; selected: string | null; onSelect: (id: string | null) => void
}) {
  const part = parts.find((p) => p.id === selected)
  const groups = [...new Set(parts.map((p) => p.group))]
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
            <p className="brief">Trỏ chuột vào chi tiết nào thì tên của nó hiện ra ngay trên mô hình. Bấm vào để đọc kỹ hơn ở đây, hoặc chọn tên trong danh sách dưới để máy quay bay tới tận nơi. Kéo để xoay, cuộn hoặc chụm hai ngón để phóng to.</p>
          </>
        )}
      </div>
      <nav className="panel-list" aria-label="Danh sách bộ phận">
        {groups.map((g) => (
          <section key={g}>
            <h3>{g}</h3>
            <ul>
              {parts.filter((p) => p.group === g).map((p) => (
                <li key={p.id}>
                  <button type="button" aria-pressed={p.id === selected} onClick={() => onSelect(p.id === selected ? null : p.id)}>{p.name}</button>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </nav>
    </aside>
  )
}
