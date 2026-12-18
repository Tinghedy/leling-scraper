// 課程的判斷邏輯：從 Streamlit 版 app.py 一對一翻過來（status、matches、sort_key、date 文字…）。
// 純函式、不碰畫面，方便測試；「今天」一律用台北時間（不用使用者裝置的時區）。

export type Slot = 'morning' | 'afternoon' | 'evening'
export type SourceType = 'moe_doc' | 'fb_post'

export interface Course {
  id: number
  course_name: string | null
  center: string
  district: string
  venue: string | null
  weekday: string[]
  start_time: string | null
  end_time: string | null
  time_slot: Slot | null
  domain: string | null
  /** 主題底下的子議題（data/subtopic_semantic.json，例如「舞蹈律動」）；沒有是 null */
  subtopic?: string | null
  dates: string[]          // YYYY-MM-DD，已排序
  source_type: SourceType
  source_urls: string[]
  /** 上課地點座標（geocode_venues.py）；線上課、外縣市校外教學、還沒查的是 null */
  lat?: number | null
  lng?: number | null
  /** 座標精準度：address 門牌／street 路名或村里／place 地名／center 中心本部／approx 大概位置／manual 人工／trip 外縣市／online 線上 */
  geo?: GeoPrecision | null
  /** 確切地址，點地點開 Google 地圖時拿去搜尋；不知道是 null */
  address?: string | null
}

export type GeoPrecision = 'address' | 'street' | 'place' | 'center' | 'approx' | 'manual' | 'trip' | 'online'

export type Status = 'upcoming' | 'ongoing' | 'ended' | 'unknown'
export type StatusFilter = 'ongoing' | 'week' | 'upcoming'

export const WEEKDAYS = ['一', '二', '三', '四', '五', '六', '日']
export const SLOTS: Record<Slot, string> = { morning: '上午', afternoon: '下午', evening: '晚上' }
export const STATUS_FILTERS: Record<StatusFilter, string> = { ongoing: '進行中', week: '本週有課', upcoming: '即將開課' }

/** 台北今天的日期，YYYY-MM-DD（和 dates 同格式，可以直接比字串） */
export function todayTpe(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei' }).format(now)
}

function ordinal(d: string): number {
  const [y, m, dd] = d.split('-').map(Number)
  return Date.UTC(y, m - 1, dd) / 86_400_000
}

/** 星期一＝0 … 星期日＝6（和 Python 的 date.weekday() 一樣） */
function weekdayIndex(d: string): number {
  const [y, m, dd] = d.split('-').map(Number)
  return (new Date(Date.UTC(y, m - 1, dd)).getUTCDay() + 6) % 7
}

/** 這週日的日期 */
export function weekEnd(today: string): string {
  const t = ordinal(today) + 6 - weekdayIndex(today)
  return new Date(t * 86_400_000).toISOString().slice(0, 10)
}

/** 最後一個上課日過了才算已結束；沒有日期的視為未結束（unknown） */
export function status(c: Course, today: string): Status {
  const ds = c.dates
  if (!ds.length) return 'unknown'
  if (ds[ds.length - 1] < today) return 'ended'
  return ds[0] > today ? 'upcoming' : 'ongoing'
}

export function nextDate(c: Course, today: string): string | null {
  return c.dates.find((d) => d >= today) ?? null
}

export function noTime(c: Course): boolean {
  return !c.dates.length || !c.weekday.length || !c.start_time
}

/** 未結束的照下一次上課日由近到遠；時間沒寫的排後面；已結束的放最後，最近結束的在前 */
export function compareCourses(a: Course, b: Course, today: string): number {
  const key = (c: Course): [number, number, string] => {
    if (status(c, today) === 'ended') return [2, -ordinal(c.dates[c.dates.length - 1]), c.center]
    const nd = nextDate(c, today)
    return [noTime(c) ? 1 : 0, nd ? ordinal(nd) : 1e9, c.center]
  }
  const [ka, kb] = [key(a), key(b)]
  if (ka[0] !== kb[0]) return ka[0] - kb[0]
  if (ka[1] !== kb[1]) return ka[1] - kb[1]
  return ka[2] < kb[2] ? -1 : ka[2] > kb[2] ? 1 : 0
}

/** "yes"＝星期、時段確定符合；"maybe"＝選了星期或時段，但這門課沒寫星期或時間，無法確定；null＝不符合 */
export function matches(c: Course, wd: string[], slot: Slot[]): 'yes' | 'maybe' | null {
  let maybe = false
  if (wd.length) {
    if (!c.weekday.length) maybe = true
    else if (!c.weekday.some((w) => wd.includes(w))) return null
  }
  if (slot.length) {
    if (!c.start_time) maybe = true
    else if (!c.time_slot || !slot.includes(c.time_slot)) return null
  }
  return maybe ? 'maybe' : 'yes'
}

/** 狀態篩選：進行中、本週有課（今天到本週日之間有上課日）、即將開課；選多個＝符合任一個 */
export function statusOk(c: Course, chosen: StatusFilter[], today: string): boolean {
  if (!chosen.length) return true
  const st = status(c, today)
  const we = weekEnd(today)
  return (chosen.includes('ongoing') && st === 'ongoing')
    || (chosen.includes('upcoming') && st === 'upcoming')
    || (chosen.includes('week') && c.dates.some((d) => today <= d && d <= we))
}

export interface Filters {
  weekday: string[]
  slot: Slot[]
  status: StatusFilter[]
  ended: boolean
  /** 主題（只有「依地區找課」用）；空的＝全部。和 app.py 一樣，選了主題就不含還沒分類（domain 是 null）的課 */
  topic: string[]
}

export const NO_FILTERS: Filters = { weekday: [], slot: [], status: [], ended: false, topic: [] }

/** 套用側邊欄的篩選條件；verdict="maybe" 只要沒寫星期或時間、無法確定的課 */
export function applyFilters(rows: Course[], f: Filters, today: string, verdict: 'yes' | 'maybe' = 'yes'): Course[] {
  return rows.filter((c) => (!f.topic.length || (c.domain !== null && f.topic.includes(c.domain)))
    && matches(c, f.weekday, f.slot) === verdict
    && (f.ended || status(c, today) !== 'ended') && statusOk(c, f.status, today))
}

/** 2026-10-08 → 10/8 */
export function short(d: string): string {
  const [, m, dd] = d.split('-').map(Number)
  return `${m}/${dd}`
}

/** 週四 14:00–15:30 */
export function whenText(c: Course): string {
  const days = c.weekday.length ? '週' + c.weekday.join('、') : '星期沒寫'
  const clock = c.start_time ? `${c.start_time}–${c.end_time ?? '?'}` : '時間沒寫'
  return `${days} ${clock}`
}

/** 共 14 堂（10/1～12/31） */
export function sessionsText(c: Course): string {
  const ds = c.dates
  if (!ds.length) return '日期沒寫'
  const span = ds.length === 1 ? short(ds[0]) : `${short(ds[0])}～${short(ds[ds.length - 1])}`
  return `共 ${ds.length} 堂（${span}）`
}

/** 卡片左上的狀態徽章：[樣式, 文字] */
export function badge(c: Course, today: string): [Status, string] {
  const st = status(c, today)
  const nd = nextDate(c, today)
  if (st === 'ongoing') return [st, '進行中 · ' + (nd === today ? '今天上課' : nd ? `下一堂 ${short(nd)}` : '')]
  if (st === 'upcoming') return [st, `即將開課 · ${short(nd!)} 開始`]
  return [st, st === 'ended' ? '已結束' : '日期沒寫']
}

/** 依實際缺的欄位寫警示；有日期就一定有星期，所以只看日期和開始時間 */
export function missingText(c: Course): string | null {
  const noDate = !c.dates.length
  const noClock = !c.start_time
  if (noDate && noClock) return '日期和時間都沒寫'
  if (noDate) return '上課日期沒寫'
  if (noClock) return '上課時間沒寫'
  return null
}

/** 關鍵字搜尋：課名、中心、地點、區名；空白分開的每個字都要出現（不分大小寫，忽略「臺／台」差異） */
export function searchCourses(rows: Course[], q: string): Course[] {
  const norm = (s: string) => s.toLowerCase().replaceAll('臺', '台')
  const words = norm(q).split(/\s+/).filter(Boolean)
  if (!words.length) return []
  return rows.filter((c) => {
    const hay = norm([c.course_name, c.center, c.venue, c.district].filter(Boolean).join(' '))
    // 空白分開＝都要有；一個詞裡用「或」連起來＝有任一個就算（「東區 太極或瑜」＝東區的太極課或瑜珈課）
    return words.every((w) => {
      const alts = w.split('或').filter(Boolean)
      return !alts.length || alts.some((a) => hay.includes(a))
    })
  })
}

/** 卡片上地點那行「區」後面的小地名，讓長輩知道大概在哪：
 *  1. 地址或地點裡有路名 → 路名（中山路二段）
 *  2. 沒有路名（台南鄉下很多只寫「○○里○號」）→ 地點名稱，去掉括號、地址、市區前綴（竹港社區活動中心）
 *  3. 地點太空泛（活動中心、中心本部）或沒寫 → 里名（環湖里）
 *  都沒有＝null，只寫區 */
export function placeLabel(c: Pick<Course, 'address' | 'venue' | 'district'>): string | null {
  const road = (s: string | null | undefined) =>
    s?.match(/([^市區鄉鎮里村縣\d\s（(]{1,6}?(?:大道|路|街)(?:[一二三四五六七八九十]段)?)/)?.[1] ?? null
  const r = road(c.address) ?? road(c.venue)
  if (r) return r
  let v = (c.venue ?? '')
    .replace(/[（(].*?[)）]/g, '')          // 括號裡多半是地址
    .split(/\s+/)[0]                         // 空白後面多半是地址或教室（六甲國中 視聽教室）
    .replace(/^(臺南市|台南市)/, '')
    .replace(new RegExp(`^${c.district}(?!民)`), '') // 「將軍區民老人文康活動中心」的「區民」是名稱的一部分，不切
    .trim()
  const cut = v.indexOf(c.district, 1)     // 後面黏著地址（紫竹據點龍崎區龍船里5鄰11號）就切掉
  if (cut > 0) v = v.slice(0, cut)
  const generic = /^(活動中心|本中心|中心|中心本部|本部.*|.{0,1})$/
  if (v && !generic.test(v)) return v.length > 12 ? v.slice(0, 12) + '…' : v
  return c.address?.match(/區(.{1,3}里)/)?.[1] ?? null
}
