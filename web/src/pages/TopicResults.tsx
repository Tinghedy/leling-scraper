// 依興趣找課，第二步：這個主題的課在哪裡上——區名按鈕＋地圖（點一區只看那區）＋課程列表；篩選在左邊抽屜
import { useEffect, useMemo, useState } from 'react'
import { Navigate, useParams } from 'react-router-dom'
import { CourseCard } from '../components/CourseCard'
import { DistrictMap } from '../components/DistrictMap'
import { FilterDrawer } from '../components/FilterDrawer'
import { BackLink, Icon, Pill } from '../components/ui'
import { applyFilters, compareCourses, todayTpe } from '../lib/courseLogic'
import type { AppData } from '../lib/data'
import { TOPIC_ICONS, TOPICS, topicLabel, topicOf } from '../lib/topics'
import { useFilters } from '../lib/useFilters'

const PAGE = 20

export function TopicResults({ data }: { data: AppData }) {
  const topic = decodeURIComponent(useParams().topic ?? '')
  const { filters, district, update, count, keep } = useFilters()
  const [drawer, setDrawer] = useState(false)
  const [shown, setShown] = useState(PAGE)
  const today = todayTpe()

  const { hits, unsure, counts } = useMemo(() => {
    const inTopic = data.courses.filter((c) => topicOf(c) === topic)
    const hits = applyFilters(inTopic, filters, today)
    const counts: Record<string, number> = {}
    for (const c of hits) counts[c.district] = (counts[c.district] ?? 0) + 1
    return { hits, unsure: applyFilters(inTopic, filters, today, 'maybe'), counts }
  }, [data.courses, topic, filters, today])

  const picked = district && counts[district] ? district : null // 條件改了、那區沒課了：當作沒選
  const inArea = (rows: typeof hits) =>
    rows.filter((c) => !picked || c.district === picked).sort((a, b) => compareCourses(a, b, today))
  const list = inArea(hits)
  const unsureList = inArea(unsure)
  const has = new Set(Object.keys(counts))
  const byCount = Object.keys(counts).sort((a, b) => counts[b] - counts[a] || (a < b ? -1 : 1))
  const sig = JSON.stringify([topic, picked, filters])
  useEffect(() => { setShown(PAGE) }, [sig]) // 條件一變就回到前 20 門

  if (!TOPICS.includes(topic)) return <Navigate to="/topic" replace />

  return (
    <main className="mx-auto max-w-[1180px] px-4 pb-12 sm:px-8">
      {/* 手機上這列釘在上方，篩選隨時按得到 */}
      <div className="sticky top-0 z-30 -mx-4 flex items-center justify-between gap-3 bg-bg px-4 py-2
        shadow-[0_6px_8px_-6px_rgba(36,34,35,0.25)] sm:static sm:mx-0 sm:px-0 sm:shadow-none">
        <BackLink to={`/topic${keep()}`}>換主題</BackLink>
        <button type="button" onClick={() => setDrawer(true)}
          className="inline-flex min-h-tap items-center gap-2 whitespace-nowrap rounded-full border-[1.5px] border-ink bg-card px-4 font-bold hover:bg-primary">
          <Icon name="tune" className="text-[24px]" />篩選條件
          {count > 0 && <span className="rounded-full border-[1.5px] border-ink bg-primary px-2.5 text-[18px]">{count}</span>}
        </button>
      </div>

      <h2 className="mt-5 flex items-center gap-2 text-[26px] font-bold">
        <Icon name={TOPIC_ICONS[topic]} className="text-[30px]" />{topicLabel(topic)}
      </h2>
      <p className="mt-3 text-[22px]">
        <b className="text-[26px]">{hits.length}</b> 門課，在 <b className="text-[26px]">{byCount.length}</b> 個區上課
        {picked && <span className="text-muted"> · 目前只看{picked}</span>}
      </p>

      {byCount.length > 0 && (
        <div role="radiogroup" aria-label="在哪裡上課" className="mt-2">
          <p className="mb-1.5">在哪裡上課（點一區只看那區）</p>
          <div className="flex flex-wrap gap-2">
            {byCount.map((d) => (
              <Pill key={d} role="radio" pressed={d === picked} onClick={() => update({ district: d === picked ? null : d })}>
                {d} {counts[d]} 門
              </Pill>
            ))}
          </div>
        </div>
      )}

      <div className="mt-5 grid gap-8 lg:grid-cols-[11fr_9fr]">
        <section aria-label="課程列表">
          {!list.length ? (
            <p className="font-bold">這個條件下沒有課。<span className="font-normal">可以打開「篩選條件」放寬一點，或換一個主題。</span></p>
          ) : (
            <>
              {list.slice(0, shown).map((c) => <CourseCard key={c.id} c={c} today={today} />)}
              {list.length > shown && (
                <button type="button" onClick={() => setShown(shown + PAGE)}
                  className="min-h-tap rounded-full border-[1.5px] border-ink bg-card px-5 font-bold hover:bg-soft">
                  再顯示 {Math.min(PAGE, list.length - shown)} 門（還有 {list.length - shown} 門）
                </button>
              )}
            </>
          )}
          {unsureList.length > 0 && (
            <details className="mt-4 rounded-2xl border-[1.5px] border-ink bg-card">
              <summary className="flex min-h-tap cursor-pointer items-center px-4 font-bold">
                另外 {unsureList.length} 門時間沒寫，請打電話確認
              </summary>
              <div className="px-3 pt-1">{unsureList.map((c) => <CourseCard key={c.id} c={c} today={today} />)}</div>
            </details>
          )}
        </section>

        <aside aria-label="地圖" className="lg:sticky lg:top-4 lg:self-start">
          {picked && (
            <button type="button" onClick={() => update({ district: null })}
              className="mb-3 min-h-tap w-full rounded-full border-[1.5px] border-ink bg-primary font-bold">看全部地區</button>
          )}
          <DistrictMap map={data.map} counts={counts} picked={picked} near={has} focus={has.size ? has : null}
            onPick={(d) => update({ district: d })} />
          <p className="mt-2 text-[18px] text-muted">
            淡黃＝有這個主題的課，灰色＝沒有；區名下的數字是課數。點一區只看那區的課，再點一次取消。
          </p>
        </aside>
      </div>

      <FilterDrawer open={drawer} onClose={() => setDrawer(false)} filters={filters} onChange={update} resultCount={hits.length} />
      <p className="mt-10 text-[18px] text-muted">資料更新於 {data.meta.updated.replaceAll('-', '/')}</p>
    </main>
  )
}
