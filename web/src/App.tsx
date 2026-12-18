import { useEffect } from 'react'
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom'
import { VoiceAgent } from './components/VoiceAgent'
import { useAppData } from './lib/data'
import { LocationProvider } from './lib/location'
import { AreaResults } from './pages/AreaResults'
import { CoursePage } from './pages/CoursePage'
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
      {/* 原本頁首「台南樂齡課程搜尋」佔的上方空間，留成留白 */}
      <div className="pt-4 sm:pt-8">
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
          <Route path="/course/:name" element={<CoursePage data={data} />} />
          <Route path="*" element={<Home data={data} />} />
        </Routes>
      )}
      </div>
      <VoiceAgent />
    </BrowserRouter>
    </LocationProvider>
  )
}
