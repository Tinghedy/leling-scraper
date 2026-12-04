// 依地區找課：先選住的區 → 地圖（住的區深黃、相鄰區淡黃、其他灰）＋分段的課程列表；篩選（含主題）在左邊抽屜。
// 判斷都在 lib/area.ts（從 app.py 的路徑 B 翻過來）。
import { useEffect, useMemo, useState } from 'react'
import { CourseCard } from '../components/CourseCard'
import { DistrictMap } from '../components/DistrictMap'
import { FilterDrawer } from '../components/FilterDrawer'
import { BackLink, Icon } from '../components/ui'
import { areaView, relaxOptions, type Section } from '../lib/area'
import { type Course, todayTpe } from '../lib/courseLogic'
import type { AppData } from '../lib/data'
import { useFilters } from '../lib/useFilters'

const PAGE = 20
const btn = 'inline-flex min-h-tap items-center gap-2 rounded-full border-[1.5px] border-ink px-5 font-bold'

/** 第一步：選住的區。37 區按鈕；也可以先不選，直接看全台南 */
function HomePicker({ districts, onPick, onSkip }: { districts: string[]; onPick: (d: string) => void; onSkip: () => void }) {
  return (
    <main className="mx-auto max-w-[1180px] px-4 pb-12 sm:px-8">
      <div className="mt-2"><BackLink to="/">回首頁</BackLink></div>
      <h2 className="mt-6 text-center text-[26px] font-bold">你住在哪一區？</h2>
      <p className="mt-1 mb-4 text-center">選了以後，先列出你住的區和隔壁幾區的課。</p>
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-[repeat(auto-fill,minmax(130px,1fr))] sm:gap-3">
        {districts.map((d) => (
          <button key={d} type="button" onClick={() => onPick(d)}
            className="min-h-[56px] rounded-xl border-[1.5px] border-ink bg-card text-[22px] font-bold hover:bg-soft">
            {d}
          </button>
        ))}
      </div>
      <button type="button" onClick={onSkip} className="mt-6 inline-flex min-h-tap items-center gap-1 rounded-full px-3 underline hover:bg-soft">
        先不選，看全台南的課<Icon name="arrow_forward" className="text-[22px]" />
      </button>
    </main>
  )
}

const SectionTitle = ({ s, first }: { s: Section; first: boolean }) => (
  <h3 className={`${first ? '' : 'mt-6'} mb-3 text-[22px] font-bold`}>{s.title} · {s.rows.length} 門</h3>
)

export function AreaResults({ data }: { data: AppData }) {
  const { filters, district, home: homeParam, all, update, count } = useFilters()
  const [drawer, setDrawer] = useState(false)
  const [paging, setPaging] = useState({ sig: '', n: PAGE })
  const today = todayTpe()
  const neighbors = data.meta.neighbors
  const districts = useMemo(() => Object.keys(neighbors).sort(), [neighbors])
  const home = homeParam && homeParam in neighbors ? homeParam : null
  const picked = district && district in neighbors ? district : null
  const place = { home, all, picked }

  const v = useMemo(() => areaView(data.courses, filters, { home, all, picked }, neighbors, today),
    [data.courses, filters, home, all, picked, neighbors, today])
  const sig = JSON.stringify([filters, home, picked, v.area === null])
  const budget = paging.sig === sig ? paging.n : PAGE // 條件一變就回到前 20 門
  // 選了住的區、或回到選區那一步：網址路徑沒變（App 的 ScrollTop 不會動），自己捲回頂端
  const stage = home ?? (all || picked ? '*' : '')
  useEffect(() => { window.scrollTo(0, 0) }, [stage])

  if (!home && !all && !picked) {
    return <HomePicker districts={districts} onPick={(d) => update({ home: d })} onSkip={() => update({ all: true })} />
  }

  const relax = v.shown.length ? [] : relaxOptions(data.courses, filters, place, neighbors, today)
  // 分段顯示，一次 PAGE 門（跨段累計）
  let left = budget
  const take = (rows: Course[]) => { const r = rows.slice(0, Math.max(left, 0)); left -= rows.length; return r }
  const backLabel = home ? `回到我住的區和鄰近區（${home}）` : '回到全台南的課'

  return (
    <main className="mx-auto max-w-[1180px] px-4 pb-12 sm:px-8">
      {/* 手機上這列釘在上方，篩選隨時按得到 */}
      <div className="sticky top-0 z-30 -mx-4 flex items-center justify-between gap-3 bg-bg px-4 py-2
        shadow-[0_6px_8px_-6px_rgba(36,34,35,0.25)] sm:static sm:mx-0 sm:px-0 sm:shadow-none">
        <BackLink to="/">回首頁</BackLink>
        <button type="button" onClick={() => setDrawer(true)}
          className="inline-flex min-h-tap items-center gap-2 whitespace-nowrap rounded-full border-[1.5px] border-ink bg-card px-4 font-bold hover:bg-primary">
          <Icon name="tune" className="text-[24px]" />篩選條件
          {count > 0 && <span className="rounded-full border-[1.5px] border-ink bg-primary px-2.5 text-[18px]">{count}</span>}
        </button>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2">
        {home ? (
          <button type="button" onClick={() => update({ home: null, all: false, district: null })} aria-label={`我住在${home}，點一下可以改`}
            className={`${btn} bg-primary hover:brightness-95`}>
            <Icon name="home" className="text-[24px]" />{home}
            <span className="font-normal underline">改</span>
          </button>
        ) : (
          <button type="button" onClick={() => update({ all: false, district: null })} className={`${btn} bg-soft hover:bg-primary`}>
            <Icon name="home" className="text-[24px]" />選你住的區，先看離家近的課
          </button>
        )}
        {home && (
          <label className="flex min-h-tap cursor-pointer items-center gap-3">
            <input type="checkbox" checked={all} onChange={(e) => update({ all: e.target.checked, district: null })}
              className="size-6 accent-ink" />
            看全台南的課
          </label>
        )}
      </div>

      {/* 查無結果：放寬建議放在地圖上面，手機上一眼就看得到 */}
      {!v.shown.length && (
        <div className="mt-4">
          <p className="font-bold">這個條件下沒有課。<span className="font-normal">
            {relax.length ? '可以試試放寬一個條件：' : '請放寬條件。'}</span></p>
          <div className="mt-3 flex flex-col items-start gap-2">
            {relax.map((o) => (
              <button key={o.label} type="button" onClick={() => update(o.change)} className={`${btn} bg-card hover:bg-soft`}>
                {o.label}有 {o.n} 門<Icon name="arrow_forward" className="text-[22px]" />
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="mt-6 grid gap-8 lg:grid-cols-[11fr_9fr]">
        {/* 手機：地圖在列表上面（先看到哪幾區有課）；桌機：地圖在右邊、捲動時釘住 */}
        <aside aria-label="地圖" className="lg:sticky lg:top-4 lg:order-2 lg:self-start">
          {picked && (
            <button type="button" onClick={() => update(home ? { district: null, all: false } : { district: null, all: true })}
              className="mb-3 min-h-tap w-full rounded-full border-[1.5px] border-ink bg-primary px-3 font-bold">{backLabel}</button>
          )}
          <DistrictMap map={data.map} counts={v.counts} picked={picked} home={home} near={v.near} focus={v.focus}
            onPick={(d) => update({ district: d })} className="max-h-[55vh] lg:max-h-[calc(100vh-7rem)]" />
          <p className="mt-2 text-[18px] text-muted">
            {home && `深黃＝你住的${home}，淡黃＝相鄰的區，`}灰色＝其他區，灰字 0＝沒有符合的課；區名下的數字是符合目前所有條件的課數。點一區只看那區的課，再點一次取消。
          </p>
        </aside>

        <section aria-label="課程列表" className="lg:order-1">
          {v.shown.length > 0 && (
            <>
              {v.sections.map((s, i) => (
                <div key={s.title}>
                  <SectionTitle s={s} first={i === 0} />
                  {take(s.rows).map((c) => <CourseCard key={c.id} c={c} today={today} />)}
                </div>
              ))}
              {left < 0 && (
                <button type="button" onClick={() => setPaging({ sig, n: budget + PAGE })} className={`${btn} bg-card hover:bg-soft`}>
                  再顯示 {Math.min(PAGE, -left)} 門（還有 {-left} 門）
                </button>
              )}
            </>
          )}
          {/* 選了星期或時段時，沒寫星期／時間的課無法確定是否符合：另外收起來 */}
          {v.shownUnsure.length > 0 && (
            <details className="mt-4 rounded-2xl border-[1.5px] border-ink bg-card">
              <summary className="flex min-h-tap cursor-pointer items-center px-4 font-bold">
                另外 {v.shownUnsure.length} 門時間沒寫，請打電話確認
              </summary>
              <div className="px-3 pt-3">
                {v.unsureSections.filter((s) => s.rows.length).map((s, i) => (
                  <div key={s.title}>
                    <SectionTitle s={s} first={i === 0} />
                    {s.rows.map((c) => <CourseCard key={c.id} c={c} today={today} />)}
                  </div>
                ))}
              </div>
            </details>
          )}
        </section>
      </div>

      <FilterDrawer open={drawer} onClose={() => setDrawer(false)} filters={filters} onChange={update}
        resultCount={v.shown.length} showTopic />
      <p className="mt-10 text-[18px] text-muted">資料更新於 {data.meta.updated.replaceAll('-', '/')}</p>
    </main>
  )
}
