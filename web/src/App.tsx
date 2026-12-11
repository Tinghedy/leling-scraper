import { useEffect, useState } from 'react'
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom'
import { AssistiveButton } from './components/AssistiveButton'
import { Header, Icon } from './components/ui'
import { useAppData } from './lib/data'
import { LocationProvider } from './lib/location'
import { AreaResults } from './pages/AreaResults'
import { GalaxyPage } from './pages/GalaxyPage'
import { Home } from './pages/Home'
import { TopicPicker } from './pages/TopicPicker'
import { TopicResults } from './pages/TopicResults'

/** 換頁（路徑變了）就捲回頂端；只改篩選或選區不捲 */
function ScrollTop() {
  const { pathname } = useLocation()
  useEffect(() => { window.scrollTo(0, 0) }, [pathname])
  return null
}

/** 用AI問：還沒接上 AI，先清楚說明（不放假的輸入框） */
function AskPanel({ onClose }: { onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#242223]/40 p-6" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby="ask-title" onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[400px] rounded-3xl border-[1.5px] border-ink bg-bg p-5 shadow-xl">
        <h2 id="ask-title" className="flex items-center gap-2 text-[24px] font-bold"><Icon name="forum" className="text-[30px]" />用AI問</h2>
        <p className="mt-3">這個功能還在準備中。之後可以直接打字或用說的，例如「我住東區，週三早上有什麼運動課？」</p>
        <button type="button" autoFocus onClick={onClose}
          className="mt-5 min-h-tap w-full rounded-full border-[1.5px] border-ink bg-primary font-bold">知道了</button>
      </div>
    </div>
  )
}

export default function App() {
  const { data, error } = useAppData()
  const [asking, setAsking] = useState(false)
  return (
    <LocationProvider>
    <BrowserRouter>
      <ScrollTop />
      <Header />
      {error ? (
        <p className="px-8 text-warn">資料載入失敗（{error}），請重新整理。</p>
      ) : !data ? (
        <p className="px-8 text-muted" role="status">載入中…</p>
      ) : (
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/topic" element={<TopicPicker data={data} />} />
          <Route path="/topic/:topic" element={<TopicResults data={data} />} />
          <Route path="/area" element={<AreaResults data={data} />} />
          <Route path="/galaxy" element={<GalaxyPage data={data} />} />
          <Route path="*" element={<Home />} />
        </Routes>
      )}
      <AssistiveButton onAsk={() => setAsking(true)} />
      {asking && <AskPanel onClose={() => setAsking(false)} />}
    </BrowserRouter>
    </LocationProvider>
  )
}
