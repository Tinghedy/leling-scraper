// 距離：上課地點座標（geocode_venues.py 查的）和使用者位置之間的直線距離。
import type { Course, GeoPrecision } from './courseLogic'

export interface LatLng { lat: number; lng: number }

/** 兩點直線距離（公里），haversine */
export function km(a: LatLng, b: LatLng): number {
  const r = Math.PI / 180
  const dLat = (b.lat - a.lat) * r, dLng = (b.lng - a.lng) * r
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLng / 2) ** 2
  return 6371 * 2 * Math.asin(Math.sqrt(h))
}

export const hasCoords = (c: Course): c is Course & { lat: number; lng: number } =>
  typeof c.lat === 'number' && typeof c.lng === 'number'

/** 這門課離使用者幾公里；沒有座標（線上課、外縣市、還沒查）或還沒定位＝null */
export function distanceOf(c: Course, me: LatLng | null): number | null {
  return me && hasCoords(c) ? km(me, c) : null
}

/** 「約 350 公尺」「約 2.3 公里」「約 15 公里」 */
export function distanceText(d: number): string {
  if (d < 1) return `約 ${Math.max(50, Math.round(d * 20) * 50)} 公尺`
  return `約 ${d < 10 ? d.toFixed(1) : Math.round(d)} 公里`
}

/** 座標不是地點本身時，提醒位置是大概的 */
const ROUGH: GeoPrecision[] = ['street', 'approx']
export const isRough = (c: Course): boolean => !!c.geo && ROUGH.includes(c.geo)

/** 由近到遠；沒有距離的放最後，順序不變 */
export function byDistance<T extends Course>(rows: T[], me: LatLng): T[] {
  const d = new Map(rows.map((c) => [c.id, distanceOf(c, me)]))
  return [...rows].sort((a, b) => (d.get(a.id) ?? Infinity) - (d.get(b.id) ?? Infinity))
}

/** 同一個地點＝座標一樣（地圖上一個圖釘、列表上一組）；沒座標的＝'none' */
export const placeKey = (c: Course): string => (hasCoords(c) ? `${c.lat.toFixed(5)},${c.lng.toFixed(5)}` : 'none')
export const placeId = (key: string): string => `place-${key.replace(/[^\d]/g, '-')}`
export const centerShort = (c: Course): string => c.center.replace('樂齡學習中心', '樂齡中心')

/** 地點名稱：都在中心本部的寫「X樂齡中心本部」（venue 會寫本部2樓、本部三樓）；其他用最短的那種寫法、去掉括號裡的地址 */
export function placeTitle(rows: Course[]): string {
  const short = centerShort(rows[0])
  if (rows.every((c) => c.geo === 'center')) return `${short}本部`
  const names = rows.map((c) => (c.venue ?? '').replace(/[（(].*?[)）]/g, '').trim()).filter(Boolean)
  return names.sort((a, b) => a.length - b.length)[0] ?? short
}

export interface PlaceGroup<T extends Course = Course> {
  key: string; title: string; center: string; lat: number | null; lng: number | null; dist: number | null; rows: T[]
}

/** 依地點分組：有位置（且 sortNear）就由近到遠，否則照原本順序（第一門課出現的先後）；沒座標的一組放最後 */
export function groupByPlace<T extends Course>(rows: T[], me: LatLng | null = null, sortNear = true): PlaceGroup<T>[] {
  const m = new Map<string, T[]>()
  for (const c of rows) {
    const k = placeKey(c)
    m.set(k, [...(m.get(k) ?? []), c])
  }
  const groups = [...m.entries()].map(([key, rs]): PlaceGroup<T> => {
    const first = rs[0]
    const lat = hasCoords(first) ? first.lat : null, lng = hasCoords(first) ? first.lng : null
    return {
      key, rows: rs, lat, lng,
      title: key === 'none' ? '線上課、外縣市校外教學、地點沒查到' : placeTitle(rs),
      center: centerShort(first),
      dist: me && lat !== null && lng !== null ? km(me, { lat, lng }) : null,
    }
  })
  const rank = (g: PlaceGroup<T>) => (g.key === 'none' ? Infinity : me && sortNear ? g.dist ?? Infinity : 0)
  return groups.map((g, i) => ({ g, i })).sort((a, b) => rank(a.g) - rank(b.g) || a.i - b.i).map(({ g }) => g)
}

/** 依行政區分組（真實地圖上一區一顆泡泡）。lat/lng＝泡泡位置：anchors（那區樂齡中心）；沒有就用那區課的平均座標。
 *  組內有位置就由近到遠；dist＝最近一門的距離。組的順序：有位置照最近一門由近到遠，沒有就課多的在前 */
export function groupByDistrict<T extends Course>(rows: T[], anchors: Record<string, [number, number]> = {},
  me: LatLng | null = null): PlaceGroup<T>[] {
  const m = new Map<string, T[]>()
  for (const c of rows) m.set(c.district, [...(m.get(c.district) ?? []), c])
  const groups = [...m.entries()].map(([d, rs]): PlaceGroup<T> => {
    const pts = rs.filter((c): c is T & LatLng => hasCoords(c))
    const mean = pts.length ? [pts.reduce((s, c) => s + c.lat, 0) / pts.length, pts.reduce((s, c) => s + c.lng, 0) / pts.length] : null
    const at = anchors[d] ?? mean
    return {
      key: d, title: d, center: '', lat: at?.[0] ?? null, lng: at?.[1] ?? null, rows: me ? byDistance(rs, me) : rs,
      dist: me && pts.length ? Math.min(...pts.map((c) => km(me, c))) : null,
    }
  })
  return groups.sort((a, b) => (me ? (a.dist ?? Infinity) - (b.dist ?? Infinity) : 0) || b.rows.length - a.rows.length
    || (a.key < b.key ? -1 : 1))
}

/** 泡泡顏色深淺 1–4 級：數字越小越淺。1 門一定最淺、2 門最多第 2 級…4 門以上才可能最深；
 *  課很多時再和最多的那區比（東區 23 門最深、北區 4 門就淺），一眼看出哪裡課多 */
export const heatLevel = (n: number, max: number): number =>
  Math.max(1, Math.min(4, n, Math.ceil((4 * n) / Math.max(max, 1))))
