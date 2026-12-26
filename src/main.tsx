import '@fontsource-variable/saira/wdth.css'
import '@fontsource/be-vietnam-pro/400.css'
import '@fontsource/be-vietnam-pro/600.css'
import './ui/styles.css'
import { StrictMode, Suspense, useSyncExternalStore } from 'react'
import { createRoot } from 'react-dom/client'
import { MACHINES } from './machines/registry'
import { Home, MachinePage, machineById, SourcesPage } from './ui/Pages'

// Dùng #ten-may thay cho đường dẫn thật vì GitHub Pages chỉ phục vụ file tĩnh.
const subscribe = (f: () => void) => {
  addEventListener('hashchange', f)
  return () => removeEventListener('hashchange', f)
}

function App() {
  const route = useSyncExternalStore(subscribe, () => location.hash.slice(1))
  const Page = MACHINES.find((m) => m.id === route)?.page
  const current = machineById(route)
  const featured = machineById('may-bay')!
  return (
    <Suspense fallback={<p className="loading">Đang dựng mô hình…</p>}>
      {route === 'nguon' ? <SourcesPage machine={featured} />
        : Page ? <Page />
        : current ? <MachinePage key={route} machine={current} />
        : <Home machine={featured} />}
    </Suspense>
  )
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
