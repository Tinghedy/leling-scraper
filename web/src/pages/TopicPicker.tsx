// 依興趣找課，第一步：選主題，或直接打關鍵字搜尋。
// 主題用樹狀圖（Treemap）顯示：面積＝目前篩選條件下看得到的課（預設不含已結束的），小方塊＝上午／下午／晚上各幾門。
// 點方塊（或下面的主題按鈕）都是進到那個主題的課程清單。沒有課的主題不放。
// 搜尋字放在網址 ?q=，有字就把主題卡片換成搜尋結果。
import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { CourseCard } from '../components/CourseCard'
import { CourseTreemap, type TreemapGroup } from '../components/CourseTreemap'
import { Icon, BackLink } from '../components/ui'
import { applyFilters, compareCourses, searchCourses, SLOTS, todayTpe } from '../lib/courseLogic'
import type { AppData } from '../lib/data'
import { pct } from '../lib/galaxy/treemap'
import { TOPIC_COLORS, TOPIC_ICONS, TOPICS, topicLabel, topicOf } from '../lib/topics'
import { useFilters } from '../lib/useFilters'

const PAGE = 20

export function TopicPicker({ data }: { data: AppData }) {
  const { filters, keep, update } = useFilters()
  const [params, setParams] = useSearchParams()
  const q = params.get('q') ?? ''
  const [shown, setShown] = useState(PAGE)
  useEffect(() => { setShown(PAGE) }, [q])

  const today = todayTpe()
  const visible = applyFilters(data.courses, filters, today)
  const counts: Record<string, number> = {}
  for (const c of visible) counts[topicOf(c)] = (counts[topicOf(c)] ?? 0) + 1
  const topics = TOPICS.filter((t) => counts[t])
  const total = visible.length
  const slotOrder = [SLOTS.morning, SLOTS.afternoon, SLOTS.evening, '時段未標示']
  const treemapGroups: TreemapGroup[] = topics.map((t) => {
    const parts = new Map<string, number>()
    for (const c of visible) {
      if (topicOf(c) !== t) continue
      const slot = c.time_slot ? SLOTS[c.time_slot] : '時段未標示'
      parts.set(slot, (parts.get(slot) ?? 0) + 1)
    }
    return {
      id: t, label: topicLabel(t), color: TOPIC_COLORS[t], count: counts[t],
      parts: slotOrder.filter((s) => parts.has(s)).map((s) => [s, parts.get(s)!]),
    }
  })
  const navigate = useNavigate()
  const found = q.trim() ? searchCourses(visible, q).sort((a, b) => compareCourses(a, b, today)) : null
  // 預設不看已結束的課；搜得到但已結束的另外提示
  const endedHits = found && !filters.ended
    ? searchCourses(applyFilters(data.courses, { ...filters, ended: true }, today), q).length - found.length : 0

  const setQ = (v: string) => {
    const next = new URLSearchParams(params)
    if (v) next.set('q', v)
    else next.delete('q')
    setParams(next, { replace: true })
  }
  // 點主題卡片時不帶搜尋字
  const keepNoQ = () => {
    const s = new URLSearchParams(keep().slice(1))
    s.delete('q')
    const str = s.toString()
    return str ? `?${str}` : ''
  }

  return (
    <main className="mx-auto max-w-[1180px] px-4 pb-12 sm:px-8">
      <div className="mt-2"><BackLink to="/">回首頁</BackLink></div>
      <h2 className="mt-6 mb-4 text-center text-[26px] font-bold">你想學什麼？</h2>

      <form role="search" onSubmit={(e) => { e.preventDefault(); (document.activeElement as HTMLElement | null)?.blur() }}
        className="mx-auto mb-6 flex max-w-[720px] items-center gap-2">
        <label className="flex min-h-[60px] min-w-0 flex-1 items-center gap-2 rounded-full border-[1.5px] border-ink bg-card px-4
          focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-ink">
          <Icon name="search" className="text-[28px]" />
          <span className="sr-only">搜尋課程</span>
          <input type="search" value={q} data-agent="search" onChange={(e) => setQ(e.target.value)} enterKeyHint="search"
            placeholder="打課名或地點，例如：手機、唱歌、東區"
            size={1}
            className="w-0 min-w-0 flex-1 bg-transparent text-[20px] outline-none placeholder:text-muted
              [&::-webkit-search-cancel-button]:hidden" />
          {q && (
            <button type="button" onClick={() => setQ('')} aria-label="清除搜尋"
              className="inline-flex min-h-tap min-w-tap items-center justify-center rounded-full hover:bg-soft">
              <Icon name="close" className="text-[26px]" />
            </button>
          )}
        </label>
      </form>

      {found ? (
        <section aria-label="搜尋結果" aria-live="polite" className="mx-auto max-w-[720px]">
          <p className="mb-3 text-[22px]">
            「{q.trim()}」找到 <b className="text-[26px]">{found.length}</b> 門課
          </p>
          {!found.length ? (
            <p className="font-bold" data-agent="no-results">沒有找到。<span className="font-normal">換個說法試試，或清除搜尋，從下面的主題找。</span></p>
          ) : (
            <div>
              {found.slice(0, shown).map((c) => <CourseCard key={c.id} c={c} />)}
              {found.length > shown && (
                <button type="button" onClick={() => setShown(shown + PAGE)}
                  className="min-h-tap rounded-full border-[1.5px] border-ink bg-card px-5 font-bold hover:bg-soft">
                  再顯示 {Math.min(PAGE, found.length - shown)} 門（還有 {found.length - shown} 門）
                </button>
              )}
            </div>
          )}
          {endedHits > 0 && (
            <button type="button" onClick={() => update({ ended: true })}
              className="mt-4 inline-flex min-h-tap items-center gap-2 rounded-full border-[1.5px] border-ink bg-card px-5 font-bold hover:bg-soft">
              另外 {endedHits} 門已經結束，也顯示出來
            </button>
          )}
          <br />
          <button type="button" onClick={() => setQ('')}
            className="mt-6 inline-flex min-h-tap items-center gap-2 rounded-full border-[1.5px] border-ink bg-soft px-5 font-bold hover:bg-primary">
            <Icon name="apps" className="text-[24px]" />改用主題找
          </button>
        </section>
      ) : (
        <section aria-label="依主題找課">
          <p className="mb-3 text-muted">方塊越大、課越多；裡面的小方塊是上午、下午、晚上各有幾門。點方塊就能看這個主題的課。</p>
          <CourseTreemap groups={treemapGroups}
            onSelect={(t) => { void navigate(`/topic/${encodeURIComponent(t)}${keepNoQ()}`) }} />
          <ul className="mt-4 flex flex-wrap gap-2" aria-label="全部主題">
            {topics.map((t) => (
              <li key={t}>
                <Link to={`/topic/${encodeURIComponent(t)}${keepNoQ()}`}
                  className="inline-flex min-h-tap items-center gap-2 rounded-full border-[1.5px] border-ink bg-card px-4
                    text-[18px] font-bold no-underline hover:bg-soft">
                  <span aria-hidden="true" className="inline-block h-3.5 w-3.5 rounded-sm" style={{ background: TOPIC_COLORS[t] }} />
                  <Icon name={TOPIC_ICONS[t]} className="text-[24px]" />
                  {topicLabel(t)}
                  <span className="font-normal text-muted">{counts[t]} 門・{pct(counts[t], total)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  )
}
