// 地圖為主（方案 A）：每一區一顆大泡泡，圈裡寫課數、下面寫「東區 4門」。課越多顏色越深（粉彩黃→琥珀），課越少越淡。
// 泡泡太近會疊在一起、長者點不到：畫面上靠太近的幾區先合成一顆（寫「東區等 3 區」），點了放大就分開。
// 點單一區的泡泡 → onPick（列表捲到那一區）。已經知道你的位置：一開始就框住你和最近的幾區；不知道：框住全部。
// 「找我附近的課」：定位（還沒定位的話）後移到你附近。
import 'leaflet/dist/leaflet.css'
import L from 'leaflet'
import { useEffect, useMemo, useRef, useState } from 'react'
import { CircleMarker, MapContainer, Marker, TileLayer, Tooltip, useMap, useMapEvents } from 'react-leaflet'
import { heatLevel, km, type LatLng } from '../lib/geo'
import { useMyLocation } from '../lib/location'
import { Icon } from './ui'

export interface Bubble { key: string; title: string; lat: number; lng: number; count: number }

const TAINAN: [number, number] = [23.1, 120.3]
// 1–4 級的底色：課越多越深（輕盈版粉彩黃→琥珀），圈裡一律墨色字，最淺的也有 12:1
const HEAT = ['#FAF1CF', '#F6E7B0', '#EFD27A', '#E5B94A']
// 兩顆泡泡上下距離小於這個（圈＋下面的標籤高度）、左右又會碰到標籤，就合成一顆
const NEAR_Y = 92
/** 標籤大概多寬（17px 粗體：中文一字約 18px、數字約 10.5px、空白 5px，左右內距 20px） */
const labelW = (t: string) => 22 + [...t].reduce((w, ch) => w + (ch === ' ' ? 5 : /[\x21-\x7e]/.test(ch) ? 10.5 : 18), 0)
const labelOf = (title: string, n: number, k: number) => (k > 1 ? `${title}等${k}區 ${n}門` : `${title} ${n}門`)

const esc = (s: string) => s.replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]!)

function bubbleIcon(n: number, label: string, level: number): L.DivIcon {
  const size = 52 + level * 4 // 56–68px，比手指大
  return L.divIcon({
    className: 'bubble-icon',
    html: `<div class="bubble-pin"><span class="bubble-dot" style="width:${size}px;height:${size}px;`
      + `background:${HEAT[level - 1]}">${n}</span><span class="bubble-label">${esc(label)}</span></div>`,
    iconSize: [180, size + 44],
    iconAnchor: [90, size / 2],
  })
}

interface Cluster { key: string; seed: Bubble; members: Bubble[]; count: number }

type Placed = Cluster & { p: L.Point }
const widthOf = (c: Cluster) => labelW(labelOf(c.seed.title, c.count, c.members.length))
/** 兩顆（含標籤）在畫面上會不會疊到 */
const overlaps = (a: Placed, b: Placed) =>
  Math.abs(a.p.y - b.p.y) < NEAR_Y && Math.abs(a.p.x - b.p.x) < (widthOf(a) + widthOf(b)) / 2 + 12

/** 照目前縮放，把畫面上會疊到的泡泡合成一顆（課多的那區當代表、位置用它的）。
 *  合了以後標籤變長（「東區等3區」），可能又碰到旁邊的：一直合到沒有疊到為止 */
function cluster(items: Bubble[], at: (b: Bubble) => L.Point, focus?: string | null): Cluster[] {
  // 你住的區排最前面：和別區合在一起時由它當代表（寫「佳里區等3區」）
  const rank = (b: Bubble) => (b.key === focus ? Infinity : b.count)
  const out: Placed[] = [...items].sort((x, y) => rank(y) - rank(x))
    .map((b) => ({ key: b.key, seed: b, members: [b], count: b.count, p: at(b) }))
  for (let merged = true; merged;) {
    merged = false
    for (let i = 0; i < out.length && !merged; i++) {
      for (let j = i + 1; j < out.length && !merged; j++) {
        if (!overlaps(out[i], out[j])) continue
        const [a, b] = [out[i], out[j]]
        if (rank(b.seed) > rank(a.seed)) { a.seed = b.seed; a.p = b.p } // 你住的區、或課比較多的那邊當代表
        a.members.push(...b.members); a.count += b.count; a.key += `|${b.key}`
        out.splice(j, 1)
        merged = true
      }
    }
  }
  return out
}

function Bubbles({ items, onPick, focus }: { items: Bubble[]; onPick: (key: string) => void; focus?: string | null }) {
  const map = useMap()
  const [zoom, setZoom] = useState(() => map.getZoom())
  useMapEvents({ zoomend: () => setZoom(map.getZoom()) })
  const max = Math.max(1, ...items.map((b) => b.count))
  const clusters = useMemo(() => cluster(items, (b) => map.project([b.lat, b.lng], zoom), focus).map((c) => {
    const many = c.members.length > 1
    const label = labelOf(c.seed.title, c.count, c.members.length)
    return { ...c, many, label, icon: bubbleIcon(c.count, label, heatLevel(c.count, max)) }
  }), [items, zoom, map, max, focus])

  return clusters.map((c) => (
    <Marker key={c.key} position={[c.seed.lat, c.seed.lng]} icon={c.icon}
      title={c.many ? `${c.label}，點一下放大` : `${c.label}，點一下看這區的課`}
      eventHandlers={{
        click: () => c.many ? zoomInto(map, c.members) : onPick(c.seed.key),
      }} />
  ))
}

// 取景時四邊留的空間：上面有「找我附近的課」按鈕、下面被清單蓋住一截，泡泡不要躲在後面
const PAD_TL = L.point(56, 110), PAD_BR = L.point(56, 80)
const PAD = { paddingTopLeft: PAD_TL, paddingBottomRight: PAD_BR, maxZoom: 14 }

/** 點合併的泡泡：放大到那幾區；就算本來就框得住也至少放大一級，泡泡才會分開 */
function zoomInto(map: L.Map, members: Bubble[]) {
  const bounds = L.latLngBounds(members.map((b) => [b.lat, b.lng] as [number, number]))
  const z = Math.min(15, Math.max(map.getBoundsZoom(bounds, false, PAD_TL.add(PAD_BR)), map.getZoom() + 1))
  // 中心往下挪，扣掉上下留白不一樣多的差（Leaflet fitBounds 也是這樣算）
  const mid = map.project(bounds.getSouthWest(), z).add(map.project(bounds.getNorthEast(), z)).divideBy(2)
  map.setView(map.unproject(mid.add(PAD_BR.subtract(PAD_TL).divideBy(2)), z), z)
}

/** Leaflet 在縮放動畫進行中會忽略新的 setView／fitBounds：等動畫跑完再做 */
function whenIdle(map: L.Map, fn: () => void) {
  if ((map as unknown as { _animatingZoom?: boolean })._animatingZoom) map.once('zoomend', fn)
  else fn()
}

/** 框住全部的泡泡。有 focus（你住的區）而且它在這個縮放下會和別區合成一顆：試著再放大（最多一級），讓「我家那區有幾門」單獨一顆。
 *  放大後隔壁區可以整顆跑出畫面（清單裡還有），但不能半露在上面的按鈕或下面的清單底下；怎樣都不行就照原本框全部
 *  （你住的區會和隔壁合成「佳里區等3區」） */
function fitFocus(map: L.Map, items: Bubble[], focus?: string | null) {
  const bounds = L.latLngBounds(items.map((b) => [b.lat, b.lng] as [number, number]))
  const fit = map.getBoundsZoom(bounds, false, PAD_TL.add(PAD_BR))
  const f = items.find((b) => b.key === focus)
  const placed = (b: Bubble, z: number): Placed => ({ key: b.key, seed: b, members: [b], count: b.count, p: map.project([b.lat, b.lng], z) })
  const clash = (z: number) => !!f && items.some((b) => b !== f && overlaps(placed(f, z), placed(b, z)))
  if (!f || !clash(fit)) { map.fitBounds(bounds, PAD); return }
  const size = map.getSize()
  // 能完整看到的範圍：上面扣掉「找我附近的課」按鈕，下面扣掉清單蓋住的一截
  const top = 66, bottom = size.y - 30
  const ok = (z: number, center: L.LatLng) => {
    const mid = map.project(center, z)
    return items.every((b) => {
      const p = map.project([b.lat, b.lng], z).subtract(mid).add(size.divideBy(2))
      const half = Math.max(36, labelW(labelOf(b.title, b.count, 1)) / 2)
      const x0 = p.x - half, x1 = p.x + half, y0 = p.y - 36, y1 = p.y + 36 + 40 // 圈＋下面的標籤
      const outside = x1 < 0 || x0 > size.x || y1 < 0 || y0 > size.y
      const inside = x0 >= 0 && x1 <= size.x && y0 >= top && y1 <= bottom
      return b === f ? inside : inside || outside
    })
  }
  const c = bounds.getCenter()
  const centers = [L.latLng((f.lat + c.lat) / 2, (f.lng + c.lng) / 2), L.latLng(f.lat, f.lng), c]
  for (let z = fit + 0.25; z <= Math.min(14, fit + 1); z += 0.25) {
    if (clash(z)) continue
    const at = centers.find((ct) => ok(z, ct))
    if (at) { map.setView(at, z); return }
  }
  map.fitBounds(bounds, PAD)
}

/** 畫面要框住哪裡：near＝你和最近的三區；不然＝全部的區。條件改了（泡泡換了）、要不要 near 變了、按了「找我附近的課」都重框一次 */
function Frame({ items, me, near: wantNear, signal, focus }: {
  items: Bubble[]; me: LatLng | null; near: boolean; signal: number; focus?: string | null
}) {
  const map = useMap()
  const sig = items.map((b) => b.key).join('|')
  const framed = useRef<string | null>(null)
  const near = wantNear && !!me
  useEffect(() => {
    // 按了「找我附近的課」但還沒拿到位置：先不動，等位置來了再移過去
    if (!near && framed.current === sig) return
    framed.current = sig
    whenIdle(map, () => {
      if (near && me) {
        const near = [...items].sort((a, b) => km(me, a) - km(me, b)).slice(0, 3)
        map.fitBounds([[me.lat, me.lng], ...near.map((b) => [b.lat, b.lng] as [number, number])], PAD)
      } else if (!items.length) map.setView(TAINAN, 10)
      else if (items.length === 1) map.setView([items[0].lat, items[0].lng], 13)
      else fitFocus(map, items, focus)
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, sig, near, signal])
  return null
}

// 預設大小（配 ListSheet）：手機上高度留出下面清單露出的一截、上下框線；桌機上在右邊、捲動時釘住
const SHEET_SIZE = 'h-[calc(100dvh-280px)] min-h-[320px] lg:h-[calc(100vh-7rem)] lg:rounded-[28px] lg:shadow-card'

/** startNear：已經知道你的位置時，一開始就框住你附近（依興趣找課）；false＝先框住全部的泡泡（依地區找課：你選的區和隔壁區），
 *  按了「找我附近的課」才移到你附近。focus：框全部時優先讓這一區（你住的區）單獨一顆 */
export function BubbleMap({ items, onPick, startNear = true, focus = null, className = SHEET_SIZE }: {
  items: Bubble[]; onPick: (key: string) => void; startNear?: boolean; focus?: string | null; className?: string
}) {
  const { me, status, locate } = useMyLocation()
  const [signal, setSignal] = useState(0)
  const findNear = () => { if (!me) locate(); setSignal((n) => n + 1) }

  return (
    // isolate + z-0：Leaflet 的圖層 z-index 到 1000，不包起來會蓋過篩選抽屜和上方釘住的那列
    <div className="relative z-0 isolate">
      {/* zoomSnap 0.25：框的時候可以停在兩級中間，畫面用得比較滿 */}
      <MapContainer center={TAINAN} zoom={10} zoomSnap={0.25} scrollWheelZoom={false} className={`w-full ${className}`}>
        <TileLayer url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" maxZoom={19}
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' />
        <Frame items={items} me={me} near={startNear || signal > 0} signal={signal} focus={focus} />
        <Bubbles items={items} onPick={onPick} focus={focus} />
        {me && (
          <>
            <CircleMarker center={[me.lat, me.lng]} radius={20} interactive={false}
              pathOptions={{ stroke: false, fillColor: '#1A73E8', fillOpacity: 0.18 }} />
            <CircleMarker center={[me.lat, me.lng]} radius={9}
              pathOptions={{ color: '#FFFFFF', weight: 3, fillColor: '#1A73E8', fillOpacity: 1 }}>
              <Tooltip direction="top" offset={[0, -10]} className="!text-[18px] !font-bold">你在這裡</Tooltip>
            </CircleMarker>
          </>
        )}
      </MapContainer>
      <button type="button" onClick={findNear} disabled={status === 'locating'}
        className="absolute top-3 left-1/2 z-[1000] inline-flex min-h-tap -translate-x-1/2 items-center gap-2 whitespace-nowrap
          rounded-full border border-line bg-card px-5 font-medium text-text shadow-float
          hover:bg-hover disabled:opacity-80">
        <Icon name="near_me" className="text-[24px]" />
        {status === 'locating' ? '正在找你的位置…' : '找我附近的課'}
      </button>
      {/* 自己按了「找我附近的課」卻拿不到位置，才在按鈕下面說一聲；頁面自動定位失敗不吵（照住的區排就好） */}
      {signal > 0 && (status === 'denied' || status === 'error') && (
        <p role="alert" className="absolute top-[72px] right-3 left-3 z-[1000] mx-auto max-w-[420px] rounded-[18px] bg-warn-bg px-4 py-3
          text-[18px] leading-normal text-warn-text shadow-float">
          {status === 'denied'
            ? '沒有拿到你的位置。請到手機的「設定」→「隱私權」→「定位服務」允許瀏覽器使用位置，再按一次。'
            : '找不到你的位置，請稍後再按一次。'}
        </p>
      )}
    </div>
  )
}
