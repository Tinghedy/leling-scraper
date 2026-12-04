import { badge, type Course, missingText, sessionsText } from '../lib/courseLogic'
import { Icon } from './ui'

const BADGE_STYLE = {
  ongoing: 'bg-primary', upcoming: 'bg-soft text-soft-text', ended: 'bg-gray-bg text-muted', unknown: 'bg-gray-bg text-muted',
}
const SOURCE_SHORT = { moe_doc: '教育部公告', fb_post: 'Facebook' }

/** 星期、時間只寫有的部分（週四 14:00–15:30、只有「週四」、只有「14:00–15:30」）；都沒有＝null，那一行不顯示 */
function whenKnown(c: Course): string | null {
  const days = c.weekday.length ? '週' + c.weekday.join('、') : ''
  const clock = c.start_time ? `${c.start_time}${c.end_time ? `–${c.end_time}` : ''}` : ''
  return [days, clock].filter(Boolean).join(' ') || null
}

/** 卡片：狀態徽章 → 主題 · 來源 → 課名 → 時間、堂數、地點 → 警示 → 看原文
 *  沒有的資訊整行不顯示（不寫「星期沒寫」「日期沒寫」），缺日期或時間時用紅字提醒打電話確認 */
export function CourseCard({ c, today }: { c: Course; today: string }) {
  const [kind, text] = badge(c, today)
  const miss = missingText(c)
  const when = whenKnown(c)
  const meta = [c.domain, SOURCE_SHORT[c.source_type]].filter(Boolean).join(' · ')
  const place = `${c.center.replace('樂齡學習中心', '')} · ${c.venue || '地點沒寫'}`
  const Row = ({ icon, children, warn }: { icon: string; children: string; warn?: boolean }) => (
    <div className={`mt-1 flex items-start gap-2 ${warn ? 'font-bold text-warn' : ''}`}>
      <Icon name={icon} className={`mt-0.5 text-[24px] ${warn ? '' : 'text-muted'}`} />
      <span>{children}</span>
    </div>
  )
  return (
    <article className="mb-4 rounded-2xl border-[1.5px] border-ink bg-card px-[18px] py-4">
      <span className={`inline-block rounded-full border-[1.5px] border-ink px-3.5 py-0.5 font-bold ${BADGE_STYLE[kind]}`}>
        {text}
      </span>
      {meta && <div className="mt-2 text-[18px] text-muted">{meta}</div>}
      <h3 className="mt-1 mb-2 text-[22px] leading-snug font-bold">{c.course_name}</h3>
      {when && <Row icon="schedule">{when}</Row>}
      {c.dates.length > 0 && <Row icon="calendar_month">{sessionsText(c)}</Row>}
      <Row icon="location_on">{place}</Row>
      {miss && <Row icon="warning" warn>建議打電話向中心確認</Row>}
      <div className="mt-3 flex flex-wrap gap-2">
        {c.source_urls.map((u, i) => (
          <a key={u} href={u} target="_blank" rel="noopener"
            className="inline-flex min-h-tap items-center gap-1.5 rounded-full border-[1.5px] border-ink bg-card px-[18px]
              font-bold no-underline hover:bg-soft">
            <Icon name="open_in_new" className="text-[22px]" />看原文{c.source_urls.length > 1 ? ` ${i + 1}` : ''}
          </a>
        ))}
      </div>
    </article>
  )
}
