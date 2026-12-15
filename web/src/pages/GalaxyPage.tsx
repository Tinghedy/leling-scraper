// 課程總覽：還沒決定上什麼課，先看有哪些主題、各有多少課。
// 上面是樹狀圖（面積＝課程數），下面是主題清單（小方塊點不到時從這裡點）；選了主題就列出那個主題的課。
import { useMemo, useRef, useState } from 'react'
import { CourseTreemap } from '../components/CourseTreemap'
import { BackLink } from '../components/ui'
import type { AppData } from '../lib/data'
import { buildGalaxyData } from '../lib/galaxy/buildGalaxyData'
import { topicColor } from '../lib/galaxy/colors'
import { groupByTopic, pct, slotPart } from '../lib/galaxy/treemap'
import { GALAXY_TOPICS } from '../lib/galaxy/topics'

export function GalaxyPage({ data }: { data: AppData }) {
  const courses = useMemo(() => buildGalaxyData(data.courses), [data.courses])
  const groups = useMemo(() => groupByTopic(courses), [courses])
  const treemapGroups = useMemo(() => groups.map((g) => ({
    id: String(g.topic), label: GALAXY_TOPICS[g.topic], color: topicColor(g.topic), count: g.courses.length, parts: g.parts,
  })), [groups])
  const [topic, setTopic] = useState<number | null>(null)
  const [part, setPart] = useState<string | null>(null)
  const listRef = useRef<HTMLElement>(null)

  const select = (t: number, d: string | null) => {
    setTopic(t)
    setPart(d)
    requestAnimationFrame(() => { listRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }) })
  }
  const clear = () => { setTopic(null); setPart(null) }

  const list = useMemo(() => {
    if (topic === null) return []
    return courses
      .filter((c) => c.topic === topic && (part === null || slotPart(c) === part))
      .sort((a, b) => b.sessions - a.sessions)
  }, [courses, topic, part])
  const topicCount = groups.find((g) => g.topic === topic)?.courses.length ?? 0

  return (
    <main className="mx-auto max-w-[1180px] px-4 pb-12 sm:px-8">
      <BackLink to="/">回首頁</BackLink>
      <h2 className="mt-3 text-[26px] font-bold">有哪些課可以上？</h2>
      <p className="mt-1 mb-4 text-muted">
        每個大方塊是一個主題，方塊越大、課越多；裡面的小方塊是上午、下午、晚上各有幾門。點方塊就能看這個主題的課。共 {courses.length} 門課。
      </p>

      <CourseTreemap groups={treemapGroups} onSelect={(id, p) => { select(Number(id), p) }}
        selectedId={topic === null ? null : String(topic)} selectedPart={part} />

      <ul className="mt-4 flex flex-wrap gap-2" aria-label="全部主題">
        {groups.map((g) => (
          <li key={g.topic}>
            <button type="button" aria-pressed={topic === g.topic} onClick={() => { select(g.topic, null) }}
              className={`inline-flex min-h-tap items-center gap-2 rounded-full border-[1.5px] border-ink px-3 ${topic === g.topic ? 'bg-primary font-bold' : 'bg-card'}`}>
              <span aria-hidden="true" className="inline-block h-3.5 w-3.5 rounded-sm" style={{ background: topicColor(g.topic) }} />
              {GALAXY_TOPICS[g.topic]}
              <span className="text-muted">{g.courses.length} 門・{pct(g.courses.length, courses.length)}</span>
            </button>
          </li>
        ))}
      </ul>

      {topic !== null && (
        <section ref={listRef} className="mt-8 scroll-mt-4" aria-live="polite">
          <div className="flex flex-wrap items-baseline gap-x-4 gap-y-2">
            <h3 className="text-[22px] font-bold">
              {GALAXY_TOPICS[topic]}{part ? `・${part}` : ''}：{list.length} 門課
            </h3>
            <span className="text-muted">
              {part ? `佔這個主題 ${pct(list.length, topicCount)}` : `佔全部 ${pct(topicCount, courses.length)}`}
            </span>
            {part && (
              <button type="button" className="min-h-tap font-bold text-link underline" onClick={() => { select(topic, null) }}>
                看這個主題全部的課
              </button>
            )}
            <button type="button" className="min-h-tap font-bold text-link underline" onClick={clear}>收起清單</button>
          </div>
          <ul className="mt-3 divide-y divide-ink/20 rounded-2xl border-[1.5px] border-ink bg-card">
            {list.map((c) => (
              <li key={c.name} className="px-4 py-3">
                <p className="text-[18px] font-bold">{c.name}</p>
                <p className="text-muted">
                  {c.districts.length ? c.districts.join('、') : '地區未標示'}
                  {c.weekdays ? `・週${c.weekdays}` : ''}
                  {c.timeSlots.length ? `・${c.timeSlots.join('、')}` : ''}
                  ・{c.sessions} 堂
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  )
}
