import { useEffect } from 'react'
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom'
import { Header } from './components/ui'
import { VoiceAgent } from './components/VoiceAgent'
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

export default function App() {
  const { data, error } = useAppData()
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
          <Route path="/" element={<Home data={data} />} />
          <Route path="/topic" element={<TopicPicker data={data} />} />
          <Route path="/topic/:topic" element={<TopicResults data={data} />} />
          <Route path="/area" element={<AreaResults data={data} />} />
          <Route path="/galaxy" element={<GalaxyPage data={data} />} />
          <Route path="*" element={<Home data={data} />} />
        </Routes>
      )}
      <VoiceAgent />
    </BrowserRouter>
    </LocationProvider>
  )
}
