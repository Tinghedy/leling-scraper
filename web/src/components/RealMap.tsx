// 真實地圖（Leaflet + OpenStreetMap 圖資）：標出上課地點和「你在這裡」。
// 同一個地點的課合成一個圖釘，點了跳出這裡有哪些課；位置是大概的（只到路名、村里或查不到）用虛線圈。
import 'leaflet/dist/leaflet.css'
import { useEffect } from 'react'
import { CircleMarker, MapContainer, Popup, TileLayer, Tooltip, useMap } from 'react-leaflet'
import type { Course } from '../lib/courseLogic'
import { distanceText, groupByPlace, isRough, type LatLng } from '../lib/geo'
import { Icon } from './ui'

const TAINAN: [number, number] = [23.1, 120.3]

function FitBounds({ points }: { points: LatLng[] }) {
  const map = useMap()
  const sig = points.map((p) => `${p.lat.toFixed(4)},${p.lng.toFixed(4)}`).join('|')
  useEffect(() => {
    if (!points.length) { map.setView(TAINAN, 10); return }
    if (points.length === 1) { map.setView([points[0].lat, points[0].lng], 15); return }
    map.fitBounds(points.map((p) => [p.lat, p.lng] as [number, number]), { padding: [36, 36], maxZoom: 16 })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, sig])
  return null
}

// 跳出的框只列前兩門，多的請看地圖下方的課程列表（手機上框太長會蓋住地圖）
const MAX_IN_POPUP = 2

/** onPick：點了跳出的框，列表捲到這個地點那一組（key 和列表用同一個 placeKey） */
export function RealMap({ rows, me, onPick, className = '' }: {
  rows: Course[]; me: LatLng | null; onPick?: (key: string) => void; className?: string
}) {
  const places = groupByPlace(rows, me).filter((p): p is typeof p & { lat: number; lng: number } => p.lat !== null && p.lng !== null)
  // 有定位：畫面先框住你和離你最近的幾個地點（places 已經由近到遠），不要一開就縮到整個台南
  const near = me ? places.slice(0, 5) : places
  const points = me ? [me, ...near] : near
  const noCoords = rows.length - places.reduce((n, p) => n + p.rows.length, 0)

  return (
    // isolate + z-0：Leaflet 的圖層 z-index 到 1000，不包起來會蓋過篩選抽屜（z-50）和上方釘住的那列（z-30）
    <div className="relative z-0 isolate">
      <MapContainer center={TAINAN} zoom={10} scrollWheelZoom={false}
        className={`h-[55vh] w-full rounded-2xl border-[1.5px] border-ink ${className}`}>
        <TileLayer url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" maxZoom={19}
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' />
        <FitBounds points={points} />
        {places.map((p) => {
          const rough = p.rows.some(isRough)
          return (
            <CircleMarker key={p.key} center={[p.lat, p.lng]} radius={12}
              pathOptions={{ color: '#242223', weight: 2, fillColor: '#E8D575', fillOpacity: 0.95, dashArray: rough ? '4 4' : undefined }}>
              {/* 左上角留位置給 ＋／－ 縮放鈕，跳出的框不要被蓋住 */}
              <Popup autoPanPaddingTopLeft={[64, 16]} autoPanPaddingBottomRight={[16, 16]}>
                {/* 整個框都可以點：點了捲到下面這個地點的課 */}
                <button type="button" onClick={() => onPick?.(p.key)} disabled={!onPick}
                  className="block w-full cursor-pointer text-left text-[18px] leading-snug text-text">
                  <span className="block text-[20px] font-bold">{p.title}</span>
                  <span className="block text-muted">
                    {[p.title.startsWith(p.center) ? '' : p.center, p.dist !== null ? `離你${distanceText(p.dist)}` : '']
                      .filter(Boolean).join(' · ')}
                  </span>
                  {rough && <span className="mt-1 block font-bold text-soft-text">位置是大概的，出發前請打電話確認</span>}
                  <ul className="mt-2 list-disc pl-5">
                    {p.rows.slice(0, MAX_IN_POPUP).map((c) => <li key={c.id}>{c.course_name}</li>)}
                  </ul>
                  {onPick && (
                    <span className="mt-2 inline-flex items-center gap-1 font-bold text-[#1A73E8] underline underline-offset-4">
                      看這裡的 {p.rows.length} 門課<Icon name="arrow_downward" className="text-[22px]" />
                    </span>
                  )}
                </button>
              </Popup>
            </CircleMarker>
          )
        })}
        {me && (
          <CircleMarker center={[me.lat, me.lng]} radius={11}
            pathOptions={{ color: '#FFFFFF', weight: 4, fillColor: '#1A73E8', fillOpacity: 1 }}>
            <Tooltip permanent direction="top" offset={[0, -12]} className="!text-[18px] !font-bold">你在這裡</Tooltip>
          </CircleMarker>
        )}
      </MapContainer>
      <p className="mt-2 text-[18px] text-muted">
        {me ? '藍點＝你現在的位置，' : ''}黃圈＝上課地點，點一下看這裡有哪些課；虛線圈＝位置是大概的。
        {noCoords > 0 && ` 另有 ${noCoords} 門還沒有地點座標（線上課、外縣市校外教學，或地點還沒查到），地圖上沒有。`}
      </p>
    </div>
  )
}
