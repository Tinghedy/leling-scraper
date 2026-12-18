// 依地區找課：先選住的區 → 地圖為主（方案 A：住的區和隔壁區各一顆數字泡泡，課越多顏色越深）＋下面收合的清單（照區分組、每區一排左右滑動的卡片）；
// 篩選（含主題）在右上角。判斷都在 lib/area.ts（從 app.py 的路徑 B 翻過來）。
import { useEffect, useMemo, useState } from 'react'
import { type Bubble, BubbleMap } from '../components/BubbleMap'
import { CourseCard } from '../components/CourseCard'
import { CourseCarousel } from '../components/CourseCarousel'
import { DistrictMap } from '../components/DistrictMap'
import { FilterDrawer } from '../components/FilterDrawer'
import { ListSheet } from '../components/ListSheet'
import { MyLocationBar } from '../components/MyLocation'
import { PickDistrictMap } from '../components/PickDistrictMap'
import { PlaceHeader } from '../components/PlaceHeader'
import { RealMap } from '../components/RealMap'
import { BackLink, FilterButton, Icon, Pill } from '../components/ui'
import { areaView, relaxOptions, type Section } from '../lib/area'
import { type Course, todayTpe } from '../lib/courseLogic'
import type { AppData } from '../lib/data'
import { byDistance, groupByDistrict, groupByPlace, placeId } from '../lib/geo'
import { useMyLocation } from '../lib/location'
import { usePlaceJump } from '../lib/usePlaceJump'
import { useFilters } from '../lib/useFilters'

const PAGE = 20 // 行政區圖那種分段列表：一次顯示幾門
const PAGE_GROUPS = 10 // 真實地圖：一次顯示幾區（每區一排左右滑動的卡片）
// 行政區圖先隱藏、只用真實地圖；要拿回來把這個改成 true（會出現「行政區圖／真實地圖」切換，預設行政區圖）
const SHOW_DISTRICT_MAP = false
// 舊的真實地圖（一個上課地點一個黃圈、點了跳出框，列表照地點分組）先收起來，改用每區一顆數字泡泡；要拿回來改成 true
const PLACE_PINS = false
// 「看全台南的課」和定位那排按鈕（由近到遠排、重新定位、不用位置）先隱藏，畫面只留住的區＋地圖；
// 隱藏時進頁面自動定位、有位置就由近到遠排。要拿回來改成 true
const SHOW_EXTRA_CONTROLS = false
const btn = 'inline-flex min-h-tap items-center gap-2 rounded-full border border-line px-5 font-bold'
const areaId = (d: string) => `area-${d}`

/** 第一步：選住的區。點地圖上的區（可以放大）；下面 37 區的小按鈕輔助（地圖上太小點不到時用）；也可以先不選，直接看全台南 */
function HomePicker({ map, districts, onPick, onSkip }: {
  map: AppData['map']; districts: string[]; onPick: (d: string) => void; onSkip: () => void
}) {
  return (
    <main className="mx-auto max-w-[760px] px-4 pb-12 sm:px-8">
      <div className="mt-2"><BackLink to="/">回首頁</BackLink></div>
      <h2 className="mt-5 text-[32px] leading-snug font-normal">你住在哪一區？</h2>
      <p className="mb-4 text-[18px] text-muted">在地圖上點你住的區，可以放大</p>
      <div className="-mx-2 rounded-[24px] bg-soft/40 p-1 sm:mx-0 sm:p-5">
        <PickDistrictMap map={map} onPick={onPick} />
      </div>
      <h3 className="mt-6 mb-3 text-[20px] font-bold">或從這裡選</h3>
      {/* 輔助用：小一點的膠囊、排緊一點，不搶地圖的位置 */}
      <div className="grid grid-cols-4 gap-1.5 sm:flex sm:flex-wrap sm:gap-2">
        {districts.map((d) => (
          <button key={d} type="button" onClick={() => onPick(d)}
            className="min-h-11 rounded-full border border-line bg-card px-1 text-[17px] whitespace-nowrap sm:px-3 hover:bg-hover">
            {d}
          </button>
        ))}
      </div>
      <button type="button" onClick={onSkip} data-agent="district-all" className="mt-6 inline-flex min-h-tap items-center gap-1 rounded-full px-3 underline hover:bg-hover">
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
  const [mapKind, setMapKind] = useState<'district' | 'real'>(SHOW_DISTRICT_MAP ? 'district' : 'real')
  const [sortNear, setSortNear] = useState(!SHOW_EXTRA_CONTROLS)
  const { me, status, locate } = useMyLocation()
  const { active, jump } = usePlaceJump(PLACE_PINS ? placeId : areaId)
  useEffect(() => {
    if (!SHOW_EXTRA_CONTROLS && !me && status === 'idle') locate()
  }, [me, status, locate])
  const today = todayTpe()
  const neighbors = data.meta.neighbors
  const districts = useMemo(() => Object.keys(neighbors).sort((a, b) => a.localeCompare(b, 'zh-Hant-TW-u-co-stroke')), [neighbors]) // 照筆畫排，長輩查字典的習慣
  const home = homeParam && homeParam in neighbors ? homeParam : null
  const picked = district && district in neighbors ? district : null
  const place = { home, all, picked }

  const v = useMemo(() => areaView(data.courses, filters, { home, all, picked }, neighbors, today),
    [data.courses, filters, home, all, picked, neighbors, today])
  const sig = JSON.stringify([filters, home, picked, v.area === null, sortNear && !!me, mapKind])
  const listed = v.sections.flatMap((s) => s.rows)
  // 由近到遠：不分「住的區／相鄰區」，整份一起照距離排
  const sections = me && sortNear ? [{ title: '由近到遠', rows: byDistance(listed, me) }] : v.sections
  // 真實地圖：列表照區分組（一區＝地圖上一顆泡泡），有位置照最近一門由近到遠，沒有就住的區在前、其他課多的在前；
  // 行政區圖：照住的區／相鄰區分段
  const byGroup = mapKind === 'real'
  const near = me && sortNear ? me : null
  const groups = !byGroup ? [] : PLACE_PINS ? groupByPlace(listed, me, sortNear) : (() => {
    const g = groupByDistrict(listed, data.meta.anchors, near)
    return near ? g : [...g.filter((x) => x.key === home), ...g.filter((x) => x.key !== home)]
  })()
  // 時間沒寫的課：真實地圖也照區名分組（和上面的清單一樣），不用舊行政區圖的「住的區／鄰近區」
  const unsureSections = byGroup
    ? groupByDistrict(v.shownUnsure, data.meta.anchors, near).map((g) => ({ title: g.title, rows: g.rows }))
    : v.unsureSections
  const bubbles: Bubble[] = groups.filter((g) => g.lat !== null && g.lng !== null)
    .map((g) => ({ key: g.key, title: g.title, lat: g.lat!, lng: g.lng!, count: g.rows.length }))
  // 條件一變就回到第一頁（真實地圖：前 10 區；分段列表：前 20 門）
  const budget = paging.sig === sig ? paging.n : byGroup ? PAGE_GROUPS : PAGE

  // 點地圖上的泡泡（或舊版跳出的框）：要顯示到那一組（還沒顯示就多顯示幾組），再捲過去
  const pickGroup = (key: string) => {
    const i = groups.findIndex((g) => g.key === key)
    if (i < 0) return
    if (i >= budget) setPaging({ sig, n: i + 1 })
    jump(key)
  }
  // 選了住的區、或回到選區那一步：網址路徑沒變（App 的 ScrollTop 不會動），自己捲回頂端
  const stage = home ?? (all || picked ? '*' : '')
  useEffect(() => { window.scrollTo(0, 0) }, [stage])

  if (!home && !all && !picked) {
    return <HomePicker map={data.map} districts={districts} onPick={(d) => update({ home: d })} onSkip={() => update({ all: true })} />
  }

  const relax = v.shown.length ? [] : relaxOptions(data.courses, filters, place, neighbors, today)
  // 分段顯示，一次 PAGE 門（跨段累計）
  let left = budget
  const take = (rows: Course[]) => { const r = rows.slice(0, Math.max(left, 0)); left -= rows.length; return r }
  const backLabel = home ? `回到我住的區和鄰近區（${home}）` : '回到全台南的課'
  const unit = PLACE_PINS ? '個地點' : '個區'

  return (
    <main className="mx-auto max-w-[1180px] px-4 pb-12 sm:px-8">
      {/* 手機上這列釘在上方，篩選隨時按得到 */}
      <div className="sticky top-0 z-30 -mx-4 flex items-center justify-between gap-3 bg-bg px-4 py-2
        shadow-[0_6px_8px_-6px_rgba(36,34,35,0.25)] sm:static sm:mx-0 sm:px-0 sm:shadow-none">
        {/* 左上：回到選區那一步（不放「回首頁」；住的區在下面每一區的標題看得到） */}
        <button type="button" onClick={() => update({ home: null, all: false, district: null })} data-agent="change-home"
          className="group inline-flex min-h-tap shrink-0 items-center gap-3 rounded-full pr-3 text-[18px] text-muted">
          <span className="inline-flex size-tap items-center justify-center rounded-full border border-line bg-card text-text shadow-card
            group-hover:bg-hover">
            <Icon name="arrow_back" className="text-[24px]" />
          </span>
          找其他區
        </button>
        <FilterButton count={count} onClick={() => setDrawer(true)} />
      </div>

      {home && SHOW_EXTRA_CONTROLS && (
        <label className="mt-3 flex min-h-tap cursor-pointer items-center gap-3">
          <input type="checkbox" checked={all} onChange={(e) => update({ all: e.target.checked, district: null })}
            className="size-6 accent-ink" />
          看全台南的課
        </label>
      )}

      <MyLocationBar sortNear={sortNear} onSortNear={setSortNear} minimal={!SHOW_EXTRA_CONTROLS} />

      {/* 查無結果：放寬建議放在地圖上面，手機上一眼就看得到 */}
      {!v.shown.length && (
        <div className="mt-4" data-agent="no-results">
          <p className="font-bold">這個條件下沒有課。<span className="font-normal">
            {relax.length ? '可以試試放寬一個條件：' : '請放寬條件。'}</span></p>
          <div className="mt-3 flex flex-col items-start gap-2">
            {relax.map((o) => (
              <button key={o.label} type="button" onClick={() => update(o.change)} className={`${btn} bg-card hover:bg-hover`}>
                {o.label}有 {o.n} 門<Icon name="arrow_forward" className="text-[22px]" />
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="mt-3 grid grid-cols-1 lg:mt-5 lg:grid-cols-[minmax(0,11fr)_minmax(0,9fr)] lg:gap-8">
        {/* 手機：地圖佔滿寬、在清單上面；桌機：地圖在右邊、捲動時釘住 */}
        <aside aria-label="地圖" className="-mx-4 lg:sticky lg:top-4 lg:order-2 lg:mx-0 lg:self-start">
          <div className="px-4 lg:px-0">
            {picked && (
              <button type="button" onClick={() => update(home ? { district: null, all: false } : { district: null, all: true })}
                className="mb-3 min-h-tap w-full rounded-full border border-ink bg-primary text-on-ink px-3 font-bold">{backLabel}</button>
            )}
            {SHOW_DISTRICT_MAP && <div role="radiogroup" aria-label="地圖種類" className="mb-3 flex gap-2">
              <Pill role="radio" pressed={mapKind === 'district'} onClick={() => setMapKind('district')}>行政區圖</Pill>
              <Pill role="radio" pressed={mapKind === 'real'} onClick={() => setMapKind('real')}>真實地圖</Pill>
            </div>}
          </div>
          {mapKind === 'real' ? (
            PLACE_PINS ? <div className="px-4 pb-8 lg:px-0"><RealMap rows={listed} me={me} onPick={pickGroup} /></div>
              : <BubbleMap items={bubbles} onPick={pickGroup} startNear={false} focus={home} />
          ) : (
            <div className="px-4 pb-8 lg:px-0">
              <DistrictMap map={data.map} counts={v.counts} picked={picked} home={home} near={v.near} focus={v.focus}
                onPick={(d) => update({ district: d })} className="max-h-[55vh] lg:max-h-[calc(100vh-7rem)]" />
            </div>
          )}
        </aside>

        <ListSheet title={<>
          <span className="mr-1 text-[30px] leading-none font-medium text-text">{v.shown.length}</span> 門課{byGroup && groups.length > 0 && `・在 ${groups.length} ${unit}`}
          {near && v.shown.length > 0 && <span>，近的排前面</span>}
        </>}>
          {v.shown.length > 0 && (
            <>
              {byGroup ? (
                <>
                  {groups.slice(0, budget).map((g, i) => (
                    <div key={g.key} id={PLACE_PINS ? placeId(g.key) : areaId(g.key)} tabIndex={-1}
                      className={`scroll-mt-20 outline-none ${i ? 'mt-8 border-t border-line pt-6' : ''}`}>
                      <PlaceHeader g={g} active={active === g.key} distLabel={PLACE_PINS ? '離你' : null} />
                      <CourseCarousel rows={g.rows} label={g.title} />
                    </div>
                  ))}
                  {groups.length > budget && (
                    <button type="button" onClick={() => setPaging({ sig, n: budget + PAGE_GROUPS })}
                      className={`${btn} mt-8 bg-card hover:bg-hover`}>
                      再顯示 {Math.min(PAGE_GROUPS, groups.length - budget)} {unit}（還有 {groups.length - budget} {unit}）
                    </button>
                  )}
                </>
              ) : sections.map((s, i) => (
                <div key={s.title}>
                  <SectionTitle s={s} first={i === 0} />
                  {take(s.rows).map((c) => <CourseCard key={c.id} c={c} />)}
                </div>
              ))}
              {left < 0 && (
                <button type="button" onClick={() => setPaging({ sig, n: budget + PAGE })} className={`${btn} bg-card hover:bg-hover`}>
                  再顯示 {Math.min(PAGE, -left)} 門（還有 {-left} 門）
                </button>
              )}
            </>
          )}
          {/* 選了星期或時段時，沒寫星期／時間的課無法確定是否符合：另外收起來 */}
          {v.shownUnsure.length > 0 && (
            <details className="mt-4 rounded-2xl bg-card shadow-card">
              <summary className="flex min-h-tap cursor-pointer items-center px-4 font-bold">
                另外 {v.shownUnsure.length} 門時間沒寫，請打電話確認
              </summary>
              <div className="px-3 pt-3 pb-3">
                {unsureSections.filter((s) => s.rows.length).map((s, i) => (
                  <div key={s.title}>
                    <SectionTitle s={s} first={i === 0} />
                    <CourseCarousel rows={s.rows} label={s.title} bleed={false} />
                  </div>
                ))}
              </div>
            </details>
          )}
        </ListSheet>
      </div>

      <FilterDrawer open={drawer} onClose={() => setDrawer(false)} filters={filters} onChange={update}
        resultCount={v.shown.length} showTopic />
      <p className="mt-10 text-[18px] text-muted">資料更新於 {data.meta.updated.replaceAll('-', '/')}</p>
    </main>
  )
}
