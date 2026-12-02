import { useEffect } from 'react'
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom'
import { BackLink, Header } from './components/ui'
import { useAppData } from './lib/data'
import { Home } from './pages/Home'
import { TopicPicker } from './pages/TopicPicker'
import { TopicResults } from './pages/TopicResults'

/** 換頁（路徑變了）就捲回頂端；只改篩選或選區不捲 */
function ScrollTop() {
  const { pathname } = useLocation()
  useEffect(() => { window.scrollTo(0, 0) }, [pathname])
  return null
}

function AreaComingSoon() {
  return (
    <main className="mx-auto max-w-[1180px] px-4 sm:px-8">
      <div className="mt-2"><BackLink to="/">回首頁</BackLink></div>
      <p className="mt-6">「依地區找課」製作中。</p>
    </main>
  )
}

export default function App() {
  const { data, error } = useAppData()
  return (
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
          <Route path="/area" element={<AreaComingSoon />} />
          <Route path="*" element={<Home />} />
        </Routes>
      )}
    </BrowserRouter>
  )
}
