// 依興趣找課，第一步：選主題，或直接打關鍵字搜尋。
// 主題用樹狀圖（Treemap）顯示：面積＝目前篩選條件下看得到的課（預設不含已結束的），小方塊＝上午／下午／晚上各幾門。
// 點方塊（或下面的主題按鈕）都是進到那個主題的課程清單。沒有課的主題不放。
// 搜尋字放在網址 ?q=，有字就把主題卡片換成搜尋結果。
import { useEffect, useState, type CSSProperties } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { CourseCard } from '../components/CourseCard'
import { CourseTreemap, type TreemapGroup } from '../components/CourseTreemap'
import { TopicArt } from '../components/TopicArt'
import { Icon, BackLink } from '../components/ui'
import { applyFilters, compareCourses, searchCourses, todayTpe } from '../lib/courseLogic'
import type { AppData } from '../lib/data'
import { pct } from '../lib/galaxy/treemap'
import { subtopicParts, TOPIC_COLORS, TOPICS, topicLabel, topicOf } from '../lib/topics'
import { useFilters } from '../lib/useFilters'

const PAGE = 20

/** 果凍卡的底色：跟 Figma 圖示的主色同色系（不是樹狀圖的主題色） */
const JELLY_TINT: Record<string, string> = {
  數位科技: '#8FBCEB', 健康運動: '#F4A099', 藝術手作: '#F5CB6E', 音樂表演: '#F29BC2', 飲食料理: '#EE9E87',
  語言文化: '#8EDDA6', 旅遊走讀: '#B5E37A', 心靈人際: '#BE9CEB', 生活財務: '#F2C66A', 社區志工: '#7FDCC4', 其他: '#C9C0B6',
}

/** 手機沒有 hover：卡片滑進畫面時，圖示零件動一次（同一列左到右錯開一點） */
function playOnScroll(ul: HTMLUListElement | null) {
  if (!ul || typeof IntersectionObserver === 'undefined' || matchMedia('(hover: hover)').matches) return
  const io = new IntersectionObserver((entries) => {
    let n = 0
    for (const e of entries) {
      if (!e.isIntersecting) continue
      const art = e.target.querySelector<HTMLElement>('.jelly-art')
      if (art) { art.style.setProperty('--d', `${n++ * 140}ms`); art.classList.add('is-seen') }
      io.unobserve(e.target)
    }
  }, { threshold: 0.6 })
  ul.querySelectorAll('li').forEach((li) => io.observe(li))
  return () => io.disconnect()
}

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
  // 樹狀圖：一個主題一個群組，裡面的小方塊是子議題（舞蹈律動、健腦防失智…），面積＝門數
  const treemapGroups: TreemapGroup[] = topics.map((t) => ({
    id: t, label: topicLabel(t), color: TOPIC_COLORS[t], count: counts[t],
    parts: subtopicParts(visible.filter((c) => topicOf(c) === t)),
  }))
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
      {/* 標題「你想學什麼？」拿掉（首頁已經問過）；留給讀屏的人知道這頁在做什麼 */}
      <h2 className="sr-only">你想學什麼？</h2>

      <form role="search" onSubmit={(e) => { e.preventDefault(); (document.activeElement as HTMLElement | null)?.blur() }}
        className="mt-5 mb-6 flex max-w-[720px] items-center gap-2">
        <label className="flex min-h-[60px] min-w-0 flex-1 items-center gap-3 rounded-full border border-field bg-card pr-2 pl-5 shadow-card
          focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-ink">
          <Icon name="search" className="text-[26px] text-muted" />
          <span className="sr-only">搜尋課程</span>
          <input type="search" value={q} data-agent="search" onChange={(e) => setQ(e.target.value)} enterKeyHint="search"
            placeholder="打課名或地點，例如：手機、唱歌、東區"
            size={1}
            className="w-0 min-w-0 flex-1 bg-transparent text-[20px] outline-none placeholder:text-muted
              [&::-webkit-search-cancel-button]:hidden" />
          {q && (
            <button type="button" onClick={() => setQ('')} aria-label="清除搜尋"
              className="inline-flex min-h-tap min-w-tap items-center justify-center rounded-full hover:bg-hover">
              <Icon name="close" className="text-[26px]" />
            </button>
          )}
        </label>
      </form>

      {found ? (
        <section aria-label="搜尋結果" aria-live="polite" className="max-w-[720px]">
          <p className="mb-3 text-[22px]">
            「{q.trim()}」找到 <b className="text-[26px]">{found.length}</b> 門課
          </p>
          {!found.length ? (
            // 有找到、只是都結束了：要講清楚，不然長輩以為打錯字、搜尋壞了
            endedHits > 0
              ? <p className="font-bold" data-agent="no-results">有找到 {endedHits} 門，但都已經結束了。<span className="font-normal">
                  可以看看已經結束的課（下一期可能還會開），或換個說法試試。</span></p>
              : <p className="font-bold" data-agent="no-results">沒有找到。<span className="font-normal">換個說法試試，或清除搜尋，從下面的主題找。</span></p>
          ) : (
            <div>
              {found.slice(0, shown).map((c) => <CourseCard key={c.id} c={c} />)}
              {found.length > shown && (
                <button type="button" onClick={() => setShown(shown + PAGE)}
                  className="min-h-tap rounded-full border border-line bg-card px-5 font-bold hover:bg-hover">
                  再顯示 {Math.min(PAGE, found.length - shown)} 門（還有 {found.length - shown} 門）
                </button>
              )}
            </div>
          )}
          {endedHits > 0 && (
            <button type="button" onClick={() => update({ ended: true })}
              className="mt-4 inline-flex min-h-tap items-center gap-2 rounded-full border border-line bg-card px-5 font-bold hover:bg-hover">
              另外 {endedHits} 門已經結束，也顯示出來
            </button>
          )}
          <br />
          <button type="button" onClick={() => setQ('')}
            className="mt-6 inline-flex min-h-tap items-center gap-2 rounded-full border border-line bg-soft px-5 font-bold hover:bg-hover">
            <Icon name="apps" className="text-[24px]" />改用主題找
          </button>
        </section>
      ) : (
        <section aria-label="依主題找課">
          <CourseTreemap groups={treemapGroups}
            onSelect={(t, part) => {
              // 點子議題：主題頁直接只看那個子議題（?sub=）
              const s = new URLSearchParams(keepNoQ().slice(1))
              if (part) s.set('sub', part)
              const str = s.toString()
              void navigate(`/topic/${encodeURIComponent(t)}${str ? `?${str}` : ''}`)
            }} />
          {/* 主題卡片（兩欄）：左上圖示圈（主題色淡淡一層＋色點，對得上樹狀圖的顏色）、右上大數字、下面主題名 */}
          <h3 className="mt-7 mb-3 text-[22px] font-medium">或從主題挑</h3>
          <ul ref={playOnScroll} className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5" aria-label="全部主題">
            {topics.map((t) => (
              <li key={t} className="flex">
                {/* 果凍卡：整張用圖示同色系的柔霧漸層，右下角放 3D 黏土圖示（TopicArt），樣式在 index.css 的 .jelly-* */}
                <Link to={`/topic/${encodeURIComponent(t)}${keepNoQ()}`}
                  aria-label={`${topicLabel(t)}，${counts[t]} 門，佔 ${pct(counts[t], total)}`}
                  className="jelly-card flex min-h-[150px] w-full flex-col rounded-[28px] px-4 pt-4 pb-3.5 no-underline"
                  style={{ '--c': JELLY_TINT[t] ?? TOPIC_COLORS[t] } as CSSProperties}>
                  <span aria-hidden="true" className="relative z-[1] text-[21px] leading-tight font-medium">{topicLabel(t)}</span>
                  <span aria-hidden="true" className="relative z-[1] mt-1 flex items-baseline gap-1">
                    <span className="text-[32px] leading-none font-normal">{counts[t]}</span>
                    <span className="text-[16px] text-muted">門</span>
                  </span>
                  <TopicArt topic={t} size={132} className="jelly-art" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  )
}
