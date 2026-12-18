// 依興趣找課，第二步（方案 A：地圖為主、清單收合）：
// 地圖佔大半個畫面，每區一顆數字泡泡（課越多顏色越深）；清單在下面，只露出「24 門課・在 13 個區」，往上滑就是清單。
// 清單照區分組、每區一排左右滑動的卡片；點泡泡捲到那一區。篩選在右上角。
import { useEffect, useMemo, useState } from 'react'
import { Navigate, useLocation, useParams, useSearchParams } from 'react-router-dom'
import { type Bubble, BubbleMap } from '../components/BubbleMap'
import { CourseCarousel } from '../components/CourseCarousel'
import { DistrictMap } from '../components/DistrictMap'
import { FilterDrawer } from '../components/FilterDrawer'
import { ListSheet } from '../components/ListSheet'
import { MyLocationBar } from '../components/MyLocation'
import { PlaceHeader } from '../components/PlaceHeader'
import { BackLink, FilterButton, Pill } from '../components/ui'
import { applyFilters, compareCourses, todayTpe } from '../lib/courseLogic'
import type { AppData } from '../lib/data'
import { groupByDistrict } from '../lib/geo'
import { useMyLocation } from '../lib/location'
import { subtopicOf, subtopicParts, TOPICS, topicLabel, topicOf } from '../lib/topics'
import { TopicArt } from '../components/TopicArt'
import { useFilters } from '../lib/useFilters'
import { usePlaceJump } from '../lib/usePlaceJump'

const PAGE = 10 // 一次顯示幾區（每區一排左右滑動的卡片）
// 行政區圖先隱藏、只用真實地圖；要拿回來改成 true
const SHOW_DISTRICT_MAP = false
// 區名按鈕（東區 4 門、龍崎區 4 門…）先隱藏：地圖上的泡泡已經寫了每區幾門；要拿回來改成 true
const SHOW_DISTRICT_PILLS = false
const areaId = (d: string) => `area-${d}`

export function TopicResults({ data }: { data: AppData }) {
  const topic = decodeURIComponent(useParams().topic ?? '')
  const { filters, district, update, count, keep } = useFilters()
  const [drawer, setDrawer] = useState(false)
  const [shown, setShown] = useState(PAGE)
  const { me } = useMyLocation()
  const { active, jump } = usePlaceJump(areaId)
  const today = todayTpe()
  // 從卡片的主題標籤點進來的（例如在地區搜尋點「健康運動」）：左上角改成回原本那頁
  const from = (useLocation().state as { from?: string } | null)?.from

  // 子議題（?sub=舞蹈律動）：從樹狀圖點小方塊進來，或在上面的按鈕切換
  const [params, setParams] = useSearchParams()
  const subParam = params.get('sub')
  const setSub = (s: string | null) => {
    const next = new URLSearchParams(params)
    if (s) next.set('sub', s)
    else next.delete('sub')
    setParams(next, { replace: true })
  }

  const { hits, unsure, counts, subs, sub } = useMemo(() => {
    const inTopic = data.courses.filter((c) => topicOf(c) === topic)
    const all = applyFilters(inTopic, filters, today)
    const subs = subtopicParts(all)
    const sub = subParam && subs.some(([p]) => p === subParam) ? subParam : null // 條件改了、這個子議題沒課了：當作沒選
    const bySub = <T extends { subtopic?: string | null }>(rows: T[]) => (sub ? rows.filter((c) => subtopicOf(c) === sub) : rows)
    const hits = bySub(all)
    const counts: Record<string, number> = {}
    for (const c of hits) counts[c.district] = (counts[c.district] ?? 0) + 1
    return { hits, unsure: bySub(applyFilters(inTopic, filters, today, 'maybe')), counts, subs, sub }
  }, [data.courses, topic, filters, today, subParam])

  const picked = district && counts[district] ? district : null // 條件改了、那區沒課了：當作沒選
  const inArea = (rows: typeof hits) =>
    rows.filter((c) => !picked || c.district === picked).sort((a, b) => compareCourses(a, b, today))
  const list = inArea(hits)
  const unsureList = inArea(unsure)
  const has = new Set(Object.keys(counts))
  const byCount = Object.keys(counts).sort((a, b) => counts[b] - counts[a] || (a < b ? -1 : 1))
  // 照區分組（一區＝地圖上一顆泡泡）；有位置照最近一門由近到遠，沒有就課多的區在前
  const groups = groupByDistrict(list, data.meta.anchors, me)
  const bubbles: Bubble[] = groups.filter((g) => g.lat !== null && g.lng !== null)
    .map((g) => ({ key: g.key, title: g.title, lat: g.lat!, lng: g.lng!, count: g.rows.length }))
  const sig = JSON.stringify([topic, sub, picked, filters, !!me])
  useEffect(() => { setShown(PAGE) }, [sig]) // 條件一變就回到前 10 區

  // 點地圖上的泡泡：要顯示到那一區（還沒顯示就多顯示幾區），再捲過去
  const pickArea = (key: string) => {
    const i = groups.findIndex((g) => g.key === key)
    if (i < 0) return
    if (i >= shown) setShown(i + 1)
    jump(key)
  }

  if (!TOPICS.includes(topic)) return <Navigate to="/topic" replace />
  const more = groups.length - shown

  return (
    <main className="mx-auto max-w-[1180px] px-4 pb-12 sm:px-8">
      {/* 手機上這列釘在上方，篩選隨時按得到 */}
      <div className="sticky top-0 z-30 -mx-4 flex items-center justify-between gap-3 bg-bg px-4 py-2
        shadow-[0_6px_8px_-6px_rgba(36,34,35,0.25)] sm:static sm:mx-0 sm:px-0 sm:shadow-none">
        {from ? <BackLink to={from}>{from.startsWith('/area') ? '回地區搜尋' : '返回'}</BackLink>
          : <BackLink to={`/topic${keep()}`}>換主題</BackLink>}
        <FilterButton count={count} onClick={() => setDrawer(true)} />
      </div>

      <h2 className="mt-3 flex items-center gap-3 text-[28px] font-medium">
        {/* 跟主題卡片同一套 3D 圖示，裁掉畫框留白 */}
        <TopicArt topic={topic} size={96} tight className="shrink-0" />{topicLabel(topic)}
        {picked && <span className="text-[20px] font-normal text-muted">· 只看{picked}</span>}
      </h2>

      {subs.length > 1 && (
        // 只排一行、左右滑（不換行，手機上才不會疊成好幾排把地圖擠下去）；不寫門數，字少一點。右邊淡出，看得出還有
        <div role="radiogroup" aria-label="想學什麼"
          className="no-scrollbar -mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1 [mask-image:linear-gradient(to_right,#000_85%,transparent)]
            sm:mx-0 sm:px-0 [&>button]:shrink-0 [&>button]:whitespace-nowrap">
          <Pill role="radio" pressed={sub === null} onClick={() => setSub(null)}>全部</Pill>
          {subs.map(([p]) => (
            <Pill key={p} role="radio" pressed={p === sub} onClick={() => setSub(p === sub ? null : p)}>{p}</Pill>
          ))}
          <span aria-hidden="true" className="w-6 shrink-0" />
        </div>
      )}

      {SHOW_DISTRICT_PILLS && byCount.length > 0 && (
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

      <MyLocationBar sortNear onSortNear={() => {}} minimal />

      <div className="mt-3 grid grid-cols-1 lg:mt-5 lg:grid-cols-[minmax(0,11fr)_minmax(0,9fr)] lg:gap-8">
        {/* 手機：地圖佔滿寬、高度留出下面清單露出的一截；桌機：地圖在右邊、捲動時釘住 */}
        <aside aria-label="地圖" className="-mx-4 lg:sticky lg:top-4 lg:order-2 lg:mx-0 lg:self-start">
          {picked && (
            <div className="px-4 lg:px-0">
              <button type="button" onClick={() => update({ district: null })}
                className="mb-3 min-h-tap w-full rounded-full border border-ink bg-primary text-on-ink font-bold">看全部地區</button>
            </div>
          )}
          {SHOW_DISTRICT_MAP ? (
            <div className="px-4 lg:px-0">
              <DistrictMap map={data.map} counts={counts} picked={picked} near={has} focus={has.size ? has : null}
                onPick={(d) => update({ district: d })} />
            </div>
          ) : (
            <BubbleMap items={bubbles} onPick={pickArea} />
          )}
        </aside>

        <ListSheet title={<>
          <span className="mr-1 text-[30px] leading-none font-medium text-text">{list.length}</span> 門課・在 {groups.length} 個區
          {me && list.length > 0 && <span>，近的排前面</span>}
        </>}>
          {!list.length ? (
            <p className="font-bold">這個條件下沒有課。<span className="font-normal">可以按右上角的篩選按鈕放寬一點，或換一個主題。</span></p>
          ) : (
            <>
              {groups.slice(0, shown).map((g, i) => (
                <div key={g.key} id={areaId(g.key)} tabIndex={-1} className={`scroll-mt-20 outline-none ${i ? 'mt-8 border-t border-line pt-6' : ''}`}>
                  <PlaceHeader g={g} active={active === g.key} distLabel={null} />
                  <CourseCarousel rows={g.rows} label={g.title} />
                </div>
              ))}
              {more > 0 && (
                <button type="button" onClick={() => setShown(shown + PAGE)}
                  className="mt-8 min-h-tap rounded-full border border-line bg-card px-5 font-bold hover:bg-hover">
                  再顯示 {Math.min(PAGE, more)} 區（還有 {more} 區）
                </button>
              )}
            </>
          )}
          {unsureList.length > 0 && (
            <details className="mt-4 rounded-2xl bg-card shadow-card">
              <summary className="flex min-h-tap cursor-pointer items-center px-4 font-bold">
                另外 {unsureList.length} 門時間沒寫，請打電話確認
              </summary>
              <div className="px-3 pt-1 pb-3">
                <CourseCarousel rows={unsureList} label="時間沒寫的課" bleed={false} />
              </div>
            </details>
          )}
        </ListSheet>
      </div>

      <FilterDrawer open={drawer} onClose={() => setDrawer(false)} filters={filters} onChange={update} resultCount={hits.length} />
      <p className="mt-10 text-[18px] text-muted">資料更新於 {data.meta.updated.replaceAll('-', '/')}</p>
    </main>
  )
}
