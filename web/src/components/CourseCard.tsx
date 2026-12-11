import { memo } from 'react'
import { badge, type Course, missingText, sessionsText } from '../lib/courseLogic'
import { distanceOf, distanceText, hasCoords, isRough } from '../lib/geo'
import { useMyLocation } from '../lib/location'
import { AskCourse } from './AskCourse'
import { Icon } from './ui'

const BADGE_STYLE = {
  ongoing: 'bg-primary', upcoming: 'bg-soft text-soft-text', ended: 'bg-gray-bg text-muted', unknown: 'bg-gray-bg text-muted',
}

/** 卡片裡的一行：圖示＋文字；warn＝紅字粗體 */
const Row = ({ icon, children, warn }: { icon: string; children: string; warn?: boolean }) => (
  <div className={`mt-1 flex items-start gap-2 ${warn ? 'font-bold text-warn' : ''}`}>
    <Icon name={icon} className={`mt-0.5 text-[24px] ${warn ? '' : 'text-muted'}`} />
    <span>{children}</span>
  </div>
)

/** 來源是哪裡：教育部樂齡學習網的公告，或中心的 Facebook 貼文 */
const sourceName = (u: string) => (/facebook\.com/.test(u) ? '中心臉書貼文' : '教育部樂齡網公告')
const linkRow = 'flex min-h-tap items-center gap-2 rounded-lg text-muted hover:bg-soft'

/** 課程來源收成一行（來源很少人看，三顆「看原文」按鈕太佔位置）：
 *  一筆＝「查看課程來源」直接開；多筆＝「查看課程來源（3）」點了才展開，每筆寫是哪裡的公告 */
function Sources({ urls }: { urls: string[] }) {
  if (!urls.length) return null
  if (urls.length === 1) {
    return (
      <a href={urls[0]} target="_blank" rel="noopener" className={`mt-2 -mb-2 ${linkRow}`}>
        <Icon name="link" className="text-[24px]" />
        <span className="underline underline-offset-4">查看課程來源</span>
        <Icon name="open_in_new" className="text-[20px]" />
      </a>
    )
  }
  // 同一種來源有好幾筆就編號：教育部樂齡網公告 1、教育部樂齡網公告 2
  const names = urls.map(sourceName)
  const label = (i: number) => {
    const same = names.filter((n) => n === names[i])
    return same.length > 1 ? `${names[i]} ${names.slice(0, i + 1).filter((n) => n === names[i]).length}` : names[i]
  }
  return (
    <details className="group mt-2 -mb-2">
      <summary className={`${linkRow} cursor-pointer list-none [&::-webkit-details-marker]:hidden`}>
        <Icon name="link" className="text-[24px]" />
        <span className="underline underline-offset-4">查看課程來源（{urls.length}）</span>
        <Icon name="expand_more" className="text-[24px] transition-transform group-open:rotate-180" />
      </summary>
      <ul className="mb-2 pl-8">
        {urls.map((u, i) => (
          <li key={u}>
            <a href={u} target="_blank" rel="noopener" className="inline-flex min-h-tap items-center gap-1.5 underline underline-offset-4 hover:bg-soft">
              {label(i)}<Icon name="open_in_new" className="text-[20px]" />
            </a>
          </li>
        ))}
      </ul>
    </details>
  )
}

/** 星期、時間只寫有的部分（週四 14:00–15:30、只有「週四」、只有「14:00–15:30」）；都沒有＝null，那一行不顯示 */
function whenKnown(c: Course): string | null {
  const days = c.weekday.length ? '週' + c.weekday.join('、') : ''
  const clock = c.start_time ? `${c.start_time}${c.end_time ? `–${c.end_time}` : ''}` : ''
  return [days, clock].filter(Boolean).join(' ') || null
}

/** 卡片：狀態徽章 → 主題 → 課名 → 時間、堂數、地點 → 警示 → 查看課程來源（收成一行）
 *  沒有的資訊整行不顯示（不寫「星期沒寫」「日期沒寫」），缺日期或時間時用紅字提醒打電話確認 */
/** className：預設卡片下方留間距（直排）；放進左右滑動的那排時改成 w-full */
// memo：左右滑動時那一排會一直重畫（更新「第幾門」），卡片本身沒變就不重畫
export const CourseCard = memo(function CourseCard({ c, today, className = 'mb-4' }: {
  c: Course; today: string; className?: string
}) {
  const [kind, text] = badge(c, today)
  const miss = missingText(c)
  const when = whenKnown(c)
  const place = `${c.center.replace('樂齡學習中心', '')} · ${c.venue || '地點沒寫'}`
  const { me } = useMyLocation()
  const d = distanceOf(c, me)
  const far = c.geo === 'online' ? '線上課' : c.geo === 'trip' ? '校外教學（外縣市）'
    : d === null ? null : `離你${distanceText(d)}${isRough(c) ? '（位置是大概的）' : ''}`
  // 點地點直接開 Google 地圖導航（起點不填＝用手機現在的位置；有裝 App 會開 App）。目的地：
  // 有門牌的地址 → 地址（Google 對台灣門牌最準）；沒門牌但座標準 → 座標（不會被 Google 配到別的地方）；
  // 都沒有 → 「臺南市X區＋地點名稱」
  const dest = c.geo === 'online' || c.geo === 'trip' ? null
    : c.address && /號/.test(c.address) ? c.address
    : hasCoords(c) && !isRough(c) ? `${c.lat},${c.lng}`
    : c.address ?? `臺南市${c.district}${(c.venue ?? '').replace(/[（(].*?[)）]/g, '').trim() || c.center}`
  const mapUrl = dest && `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(dest)}`
  return (
    <article className={`${className} rounded-2xl border-[1.5px] border-ink bg-card px-[18px] py-4`}>
      <span className={`inline-block rounded-full border-[1.5px] border-ink px-3.5 py-0.5 font-bold ${BADGE_STYLE[kind]}`}>
        {text}
      </span>
      {/* 資料來源（教育部公告／Facebook）不顯示；要看來源按最下面的「查看課程來源」。有主題的才寫主題 */}
      {c.domain && <div className="mt-2 text-[18px] text-muted">{c.domain}</div>}
      <h3 className="mt-1 mb-2 text-[22px] leading-snug font-bold">{c.course_name}</h3>
      {when && <Row icon="schedule">{when}</Row>}
      {c.dates.length > 0 && <Row icon="calendar_month">{sessionsText(c)}</Row>}
      {mapUrl ? (
        <a href={mapUrl} target="_blank" rel="noopener" aria-label={`${place}，用 Google 地圖導航`}
          className="-my-1 flex min-h-tap flex-wrap items-center gap-x-2 rounded-lg text-text hover:bg-soft">
          <Icon name="location_on" className="text-[24px] text-muted" />
          <span className="underline decoration-1 underline-offset-4">{place}</span>
          <span className="inline-flex items-center gap-0.5 font-bold text-[#1A73E8]">
            <Icon name="directions" className="text-[22px]" />導航
          </span>
        </a>
      ) : <Row icon="location_on">{place}</Row>}
      {far && me && <Row icon="near_me">{far}</Row>}
      {miss && <Row icon="warning" warn>建議打電話向中心確認</Row>}
      <Sources urls={c.source_urls} />
      <AskCourse c={c} />
    </article>
  )
})
