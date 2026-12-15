import { memo, type ReactNode } from 'react'
import { type Course, missingText, placeLabel, short } from '../lib/courseLogic'
import { hasCoords, isRough } from '../lib/geo'
import { Link, useLocation } from 'react-router-dom'
import { AskCourse } from './AskCourse'
import { Icon } from './ui'

/** 卡片裡的一行：圖示＋文字；warn＝紅字粗體 */
const Row = ({ icon, children, warn }: { icon: string; children: ReactNode; warn?: boolean }) => (
  <div className={`mt-1 flex items-start gap-2 ${warn ? 'font-bold text-warn' : 'text-muted'}`}>
    <Icon name={icon} className="mt-0.5 shrink-0 text-[24px]" />
    <span>{children}</span>
  </div>
)

/** 來源是哪裡：教育部樂齡學習網的公告，或中心的 Facebook 貼文 */
const sourceName = (u: string) => (/facebook\.com/.test(u) ? '中心臉書貼文' : '教育部樂齡網公告')
/** 標籤的外框（黃色＝多堂；灰色＝說明；藍色＝可以按） */
const chip = 'inline-flex items-center rounded-md border px-2.5 py-0.5 text-[18px]'
const linkRow = 'flex min-h-tap items-center gap-1.5 rounded-lg text-[18px] text-muted hover:bg-soft'

/** 課程來源收成一行（來源很少人看，三顆「看原文」按鈕太佔位置）：
 *  一筆＝「查看課程來源」直接開；多筆＝「查看課程來源（3）」點了才展開，每筆寫是哪裡的公告 */
function Sources({ urls }: { urls: string[] }) {
  if (!urls.length) return null
  if (urls.length === 1) {
    return (
      <a href={urls[0]} target="_blank" rel="noopener" className={linkRow}>
        <Icon name="link" className="text-[24px]" />
        <span className="underline underline-offset-4">課程來源</span>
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
    <details className="group">
      <summary className={`${linkRow} cursor-pointer list-none [&::-webkit-details-marker]:hidden`}>
        <Icon name="link" className="text-[24px]" />
        <span className="underline underline-offset-4">課程來源（{urls.length}）</span>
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

/** 上課時間（關鍵，深色半粗）：「週一 14:00–15:30」；上課期間（補充，灰色小字）：「10/5～12/28」，只有一堂寫「12/21」。
 *  堂數不寫（多堂的另外標「多堂」標籤）；沒寫的那段是 null */
function whenParts(c: Course): { when: string | null; span: string | null } {
  const ds = c.dates
  const span = !ds.length ? null : ds.length === 1 ? short(ds[0]) : `${short(ds[0])}～${short(ds[ds.length - 1])}`
  const days = c.weekday.length ? '週' + c.weekday.join('、') : ''
  const clock = c.start_time ? `${c.start_time}${c.end_time ? `–${c.end_time}` : ''}` : ''
  return { when: [days, clock].filter(Boolean).join(' ') || null, span }
}

/** 卡片（參考 KKday 的層次），用字級、粗細、顏色分四層，長輩一眼看得出重點：
 *  1 主標：課名（24 粗 深黑）
 *  2 關鍵：上課時間「週一 14:00–15:30」（20 半粗 深黑）
 *  3 一般：區＋路名（手機：20 粗 藍＝可以按，點了導航；桌機：20 一般 深黑＋藍色「導航」）
 *  4 補充：上課期間、課程來源、標籤（18 一般 灰）
 *  順序：課名 → 時間（＋期間）→ 地點 → 來源 → 問問這堂課 → 標籤。
 *  「進行中・下一堂」不放卡片（資訊太多；已結束的課預設就不顯示）
 *  堂數、上課地點名稱、離你多遠都不放卡片（老師說資訊太多）：地點用「導航」直接開地圖 */
/** className：預設卡片下方留間距（直排）；放進左右滑動的那排時改成 w-full */
// memo：左右滑動時那一排會一直重畫（更新「第幾門」），卡片本身沒變就不重畫
export const CourseCard = memo(function CourseCard({ c, className = 'mb-4' }: {
  c: Course; className?: string
}) {
  const miss = missingText(c)
  const { when, span } = whenParts(c)
  const spot = placeLabel(c)
  const area = c.geo === 'online' ? '線上課' : c.geo === 'trip' ? '校外教學（外縣市）'
    : spot ? `${c.district}・${spot}` : c.district
  // 點「導航」直接開 Google 地圖（起點不填＝用手機現在的位置；有裝 App 會開 App）。目的地：
  // 有門牌的地址 → 地址（Google 對台灣門牌最準）；沒門牌但座標準 → 座標（不會被 Google 配到別的地方）；
  // 都沒有 → 「臺南市X區＋地點名稱」
  const dest = c.geo === 'online' || c.geo === 'trip' ? null
    : c.address && /號/.test(c.address) ? c.address
    : hasCoords(c) && !isRough(c) ? `${c.lat},${c.lng}`
    : c.address ?? `臺南市${c.district}${(c.venue ?? '').replace(/[（(].*?[)）]/g, '').trim() || c.center}`
  const mapUrl = dest && `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(dest)}`
  const multi = c.dates.length > 1
  const loc = useLocation()
  const topicPath = c.domain ? `/topic/${encodeURIComponent(c.domain)}` : ''
  return (
    <article className={`${className} rounded-2xl border-[1.5px] border-ink bg-card px-[18px] py-4`}>
      {/* 課名只排一行，太長用「…」，卡片才會一樣高；完整課名放 title（滑鼠移上去看得到，讀屏也會唸完整的） */}
      <h3 title={c.course_name ?? undefined} className="truncate text-[24px] leading-snug font-bold text-text">{c.course_name}</h3>
      {(when || span) && (
        <div className="mt-1 flex items-start gap-2">
          <Icon name="schedule" className="mt-0.5 shrink-0 text-[24px] text-muted" />
          <div>
            {when && <p className="font-semibold text-text">{when}</p>}
            {span && <p className="text-[18px] text-muted">{when ? span : `上課日 ${span}`}</p>}
          </div>
        </div>
      )}
      {/* 地點：區＋路名（沒路名寫地點名稱或里名，見 placeLabel），點了開 Google 地圖導航。
          手機：整行就是藍色連結（藍色＝可以按，不另外放「導航」字，一行放得下）；
          桌機：地點維持深色，後面接藍色「導航」 */}
      {mapUrl ? (
        <a href={mapUrl} target="_blank" rel="noopener" aria-label={`${area}，用 Google 地圖導航`}
          className="-mx-1 flex min-h-tap w-fit max-w-full flex-wrap items-center gap-x-3 rounded-lg px-1 hover:bg-soft">
          <span className="flex items-center gap-2 font-bold text-link underline underline-offset-4 sm:font-normal sm:text-text sm:no-underline">
            <Icon name="location_on" className="shrink-0 text-[24px] sm:text-muted" />{area}
          </span>
          <span className="hidden items-center gap-1 font-bold text-link sm:inline-flex">
            <Icon name="directions" className="text-[24px]" /><span className="underline underline-offset-4">導航</span>
          </span>
        </a>
      ) : (
        <div className="flex min-h-tap items-center gap-2 text-text">
          <Icon name="location_on" className="shrink-0 text-[24px] text-muted" />{area}
        </div>
      )}
      {miss && <Row icon="warning" warn>{`${miss}，建議打電話向中心確認`}</Row>}
      <Sources urls={c.source_urls} />
      {/* 底列：左邊標籤、右下角「問問這堂課」圖示按鈕 */}
      <div className="mt-3 flex items-end justify-between gap-3">
        {(multi || c.domain) ? <ul aria-label="標籤" className="flex flex-wrap items-center gap-2">
          {/* 多堂：淡黃底深黃字（有顏色好辨認；不用藍色，藍色留給「可以按」） */}
          {multi && <li className={`${chip} border-soft-text/30 bg-soft font-bold text-soft-text`}>多堂</li>}
          {/* 主題標籤可以按（藍字＝可以按）：切到那個主題的找課頁，並記住從哪裡來，那頁左上角會有「回地區搜尋」 */}
          {c.domain && (
            <li>
              {loc.pathname === topicPath ? (
                <span className={`${chip} border-muted/30 bg-gray-bg text-muted`}>{c.domain}</span>
              ) : (
                <Link to={topicPath} state={{ from: loc.pathname + loc.search }} aria-label={`看更多「${c.domain}」的課`}
                  className={`${chip} min-h-tap border-link/40 bg-card font-bold text-link no-underline hover:bg-soft`}>
                  {c.domain}<Icon name="chevron_right" className="-mr-1 text-[22px]" />
                </Link>
              )}
            </li>
          )}
        </ul> : <span />}
        <AskCourse c={c} />
      </div>
    </article>
  )
})
