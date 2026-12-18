// 課程總覽：還沒決定上什麼課，先看有哪些主題、各有多少課。
// 上面是樹狀圖（面積＝課程數，每塊有最小尺寸，都點得到）；選了主題就列出那個主題的課。
// 原本樹狀圖下面還有一排主題按鈕（門數、百分比），和樹狀圖重複，拿掉了。
import { useMemo, useRef } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { CourseTreemap } from '../components/CourseTreemap'
import { BackLink, Icon } from '../components/ui'
import type { AppData } from '../lib/data'
import { buildGalaxyData } from '../lib/galaxy/buildGalaxyData'
import { groupByTopic } from '../lib/galaxy/treemap'
import { TOPIC_COLORS, topicLabel } from '../lib/topics'

export function GalaxyPage({ data }: { data: AppData }) {
  const courses = useMemo(() => buildGalaxyData(data.courses), [data.courses])
  const groups = useMemo(() => groupByTopic(courses), [courses])
  const treemapGroups = useMemo(() => groups.map((g) => ({
    id: g.topic, label: topicLabel(g.topic), color: TOPIC_COLORS[g.topic], count: g.courses.length, parts: g.parts,
  })), [groups])
  // 選的主題、子議題放在網址上（?topic=…&sub=…）：點進一門課再按上一頁，清單還在
  const [params, setParams] = useSearchParams()
  const topic = groups.some((g) => g.topic === params.get('topic')) ? params.get('topic') : null
  const part = topic ? params.get('sub') : null
  const listRef = useRef<HTMLElement>(null)

  const select = (t: string, d: string | null) => {
    setParams(d ? { topic: t, sub: d } : { topic: t }, { replace: true })
    requestAnimationFrame(() => { listRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }) })
  }

  const list = useMemo(() => {
    if (topic === null) return []
    return courses
      .filter((c) => c.domain === topic && (part === null || c.subtopic === part))
      .sort((a, b) => b.sessions - a.sessions)
  }, [courses, topic, part])

  return (
    <main className="mx-auto max-w-[1180px] px-4 pb-12 sm:px-8">
      <BackLink to="/">回首頁</BackLink>
      <h2 className="mt-4 mb-4 text-[32px] leading-snug font-normal">有哪些課可以上？</h2>

      <CourseTreemap groups={treemapGroups} onSelect={(id, p) => { select(id, p) }}
        selectedId={topic} selectedPart={part} />

      {topic !== null && (
        <section ref={listRef} className="mt-8 scroll-mt-4" aria-live="polite">
          <div className="flex flex-wrap items-baseline gap-x-4 gap-y-2">
            <h3 className="text-[22px] font-bold">
              {part ?? topicLabel(topic)}：{list.length} 門課
            </h3>
          </div>
          <ul className="mt-3 divide-y divide-ink/20 overflow-hidden rounded-2xl bg-card shadow-card">
            {list.map((c) => (
              <li key={c.name}>
                {/* 整列可以按：開這門課的畫面（照區列出卡片） */}
                <Link to={`/course/${encodeURIComponent(c.name)}`}
                  className="flex items-center gap-3 px-4 py-3 text-text no-underline hover:bg-hover">
                  <span className="min-w-0 flex-1">
                    <span className="block text-[18px] font-bold">{c.name}</span>
                    <span className="block text-muted">
                      {c.districts.length ? c.districts.join('、') : '地區未標示'}
                      {c.weekdays ? `・週${c.weekdays}` : ''}
                      {c.timeSlots.length ? `・${c.timeSlots.join('、')}` : ''}
                      ・{c.sessions} 堂
                    </span>
                  </span>
                  <Icon name="chevron_right" className="shrink-0 text-[28px] text-muted" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  )
}
