// 課程樹狀圖（資料優先）：還沒決定上什麼課時，先看「有哪些主題、各有多少課」。分兩層：
// 第一層：一個主題一塊（主類別），面積＝門數（課很少的主題至少約 120×120，才點得到、寫得下字）。
// 點一個主題 → 同一塊地方換成那個主題的子議題（子類別：舞蹈律動、健腦防失智…），上面有「← 全部主題」回去。
// 子議題放不下「名稱＋門數」（小於 64×64）的小塊，合併成「還有 N 類」（原本的「其他」也併進來），點開再列細節。
// 顏色：每個主題一個色相，同色相三階明度（淺／中／深）＝課少／中／多，每塊單一實色。
// 質感只留：每塊上緣一道亮線、群組外框淡投影、hover 微微上浮（樣式在 index.css 的 .tm-*）。
// 不管分類怎麼分：呼叫端先算好每個主題的課程數和小格（groups），這裡只負責畫。
import { hierarchy, treemap, treemapSquarify, type HierarchyRectangularNode } from 'd3-hierarchy'
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { pct } from '../lib/galaxy/treemap'
import { Icon } from './ui'

/** 一個主題：parts 是裡面的小格（名稱、門數），加起來要等於 count */
export interface TreemapGroup {
  id: string
  label: string
  /** #RRGGBB：取它的色相 */
  color: string
  count: number
  parts: [string, number][]
}

export interface CourseTreemapProps {
  groups: TreemapGroup[]
  /** part 是 null 代表點的是整個主題 */
  onSelect?: (id: string, part: string | null) => void
  /** 選中的主題：其他主題變淡 */
  selectedId?: string | null
  selectedPart?: string | null
}

const HEADER = 32
/** 第一層每個主題至少分到的面積（約 120×120，寫得下四個字的主題名和門數） */
const FLOOR_PX = 120 * 120
/** 第二層（主題裡的子類別）每一塊至少的面積 */
const PART_FLOOR_PX = 100 * 100
/** 第一層那一塊的 part 名稱（代表整個主題） */
const ALL = '\u0000all'
const MIN = 64
const MERGED = '其他'
/** 合併出來的那塊要寫的名字：裡面有幾類就寫「還有 N 類」，只有原本的「其他」就寫「其他」 */
const mergedName = (c: { part: string; merged?: [string, number][] }) =>
  c.merged && c.merged.length > 1 ? `還有 ${c.merged.length} 類` : c.part

/** 放不下就從後面截字、加「…」 */
function fitText(s: string, size: number, room: number) {
  if (textWidth(s, size) <= room) return s
  let t = s
  while (t.length > 1 && textWidth(`${t}…`, size) > room) t = t.slice(0, -1)
  return t.length > 1 ? `${t}…` : t
}

/** 一塊：merged 有值就是合併出來的「其他」，裡面是原本的小格 */
type Cell = { group: TreemapGroup; part: string; count: number; weight?: number; merged?: [string, number][] }
type Datum = { kind: 'root'; children: Datum[] } | { kind: 'topic'; group: TreemapGroup; children: Datum[] } | ({ kind: 'leaf' } & Cell)
type Node = HierarchyRectangularNode<Datum>

/** 中文字大約一個字一個字級寬，英數字一半 */
const textWidth = (s: string, size: number) =>
  [...s].reduce((w, ch) => w + (/[\x20-\x7e]/.test(ch) ? size * 0.55 : size), 0)

function hsl(hex: string) {
  const n = parseInt(hex.slice(1), 16)
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => v / 255)
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const d = max - min
  const l = (max + min) / 2
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1))
  const h = d === 0 ? 0 : max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  return { h: (h * 60 + 360) % 360, s }
}

/** 每個主題一個色相：有彩色的主題照原色的色相排順序，再平均分到色環上（9 個主題就每 40° 一個），
 *  大致保留原本的色系，又保證任兩個主題分得開；灰色系的主題維持低彩度 */
function topicHues(groups: TreemapGroup[]) {
  const out = new Map<string, { h: number; s: number }>()
  const chroma = groups.map((g) => ({ id: g.id, ...hsl(g.color) })).filter((x) => {
    if (x.s < 0.25) { out.set(x.id, { h: x.h, s: 10 }); return false }
    return true
  }).sort((a, b) => a.h - b.h)
  const step = 360 / Math.max(chroma.length, 1)
  const start = chroma[0]?.h ?? 0
  chroma.forEach((x, i) => { out.set(x.id, { h: (start + i * step) % 360, s: 62 }) })
  return out
}
/** 深字 #1F2A44 放在 hsl(h,s,l) 上的對比 */
function contrastOnInk(h: number, s: number, l: number) {
  const sat = Math.min(s, 100) / 100
  const lig = l / 100
  const k = (n: number) => (n + h / 30) % 12
  const a = sat * Math.min(lig, 1 - lig)
  const ch = (n: number) => lig - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1))
  const lin = (v: number) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
  const L = 0.2126 * lin(ch(0)) + 0.7152 * lin(ch(8)) + 0.0722 * lin(ch(4))
  return (L + 0.05) / (0.0237 + 0.05)
}
/** 果凍中心會比 --l 深 4%、彩度多 12%：藍紫色系天生暗，往上調到中心也有 AA 4.5 */
const safeL = (h: number, s: number, l: number) => {
  let x = l
  while (x < 92 && contrastOnInk(h, s + 12, x - 4) < 4.6) x++
  return x
}
/** 三階明度：淺／中／深（深字 #1F2A44，safeL 會再往亮調到 AA）*/
const LIGHTNESS = [90, 81, 72] as const

function layout(groups: TreemapGroup[], cellsOf: Map<string, Cell[]>, width: number, height: number) {
  const root = hierarchy<Datum>({
    kind: 'root',
    children: groups.map((g) => ({
      kind: 'topic' as const, group: g,
      children: (cellsOf.get(g.id) ?? []).map((c) => ({ kind: 'leaf' as const, ...c })),
    })),
  }, (d) => (d.kind === 'leaf' ? undefined : d.children))
    .sum((d) => (d.kind === 'leaf' ? d.weight ?? d.count : 0))
    .sort((a, b) => (b.value ?? 0) - (a.value ?? 0))
  return treemap<Datum>().tile(treemapSquarify).size([width, height]).round(true)
    .paddingInner((n) => (n.depth === 0 ? 6 : 2))
    .paddingOuter((n) => (n.depth === 0 ? 0 : 2))
    // 只有一塊的主題不另放標題列，主題名直接寫在那一塊裡
    .paddingTop((n) => (n.depth === 1 ? ((n.children?.length ?? 0) > 1 ? HEADER : 2) : 0))(root)
}

/** 夠大：至少 64×64，而且名稱寫得下（最多截成 2 個字＋…），不會只剩一個字 */
const fits = (n: Node) => {
  const w = n.x1 - n.x0
  const part = n.data.kind === 'leaf' ? mergedName(n.data) : ''
  return w >= MIN && n.y1 - n.y0 >= MIN && w >= Math.min(textWidth(part, 18), 18 * 3) + 22
}

/** 第二層：一個主題的子議題。先照原樣排，有放不下的小塊就一次處理一塊再排，直到每塊都夠大（或只剩一塊） */
function placeParts(g: TreemapGroup, width: number, height: number) {
  // 每一類保底一塊面積（約 100×100px，且至少「短邊 × 110px」：只有兩類時小的那類會排成一整條（手機橫的、桌機直的），太窄就放不下字），門數很少的類別也放得下字、點得到，不會一開始就被併掉
  const floor = (cells: Cell[]): Cell[] => cells.map((c) => ({ ...c, weight: Math.max(c.count, g.count * Math.max(PART_FLOOR_PX, 110 * Math.min(width, height)) / Math.max(1, width * height)) }))
  const cellsOf = new Map([[g.id, floor(g.parts.map(([part, count]) => ({ group: g, part, count }) as Cell))]])
  let laid = layout([g], cellsOf, width, height)
  for (let round = 0; round < 80; round++) {
    const t = laid.children?.[0]
    const kids = (t?.children ?? []) as Node[]
    if (kids.length < 2) break
    const cells = kids.map((k) => k.data as Cell)
    const nonfit = kids.filter((k) => !fits(k)).map((k) => k.data as Cell)
    // 先處理：太小又不多的「其他」→ 不畫（標題的門數還是算它）；再來是最小的子議題 → 併進「其他」；
    // 最後才是「其他」本身真的太小（不到 64px）→ 把下一小的子議題併進來；只是字寫不下就截字，不再併
    const tinyOther = nonfit.find((c) => c.part === MERGED && c.count <= g.count * 0.15)
    const cramped = kids.find((k) => (k.data as Cell).part === MERGED && (k.x1 - k.x0 < MIN || k.y1 - k.y0 < MIN))
    const target = tinyOther ?? nonfit.filter((c) => c.part !== MERGED).sort((a, b) => a.count - b.count)[0]
      ?? (cramped?.data as Cell | undefined)
    if (!target) break
    if (target === tinyOther) {
      cellsOf.set(g.id, cells.filter((c) => c !== target))
    } else {
      const other = cells.find((c) => c.part === MERGED && c !== target)
      const next = cells.filter((c) => c !== target && c !== other).sort((a, b) => a.count - b.count)[0]
      const take = [target, other ?? next]
      // 併完只剩一格（全部變成「還有 N 類」）就不併：寧可字擠一點，也要看得到有哪些類
      if (cells.length - take.length + 1 < 2) break
      const parts = take.flatMap((c) => c.merged ?? [[c.part, c.count] as [string, number]])
      cellsOf.set(g.id, floor([...cells.filter((c) => !take.includes(c)),
        { group: g, part: MERGED, count: parts.reduce((n, [, k]) => n + k, 0), merged: parts }]))
    }
    laid = layout([g], cellsOf, width, height)
  }
  return laid
}

function useWidth() {
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver((entries) => { setWidth(Math.floor(entries[0].contentRect.width)) })
    ro.observe(el)
    return () => { ro.disconnect() }
  }, [])
  return { ref, width }
}

export function CourseTreemap({ groups, onSelect, selectedId = null }: CourseTreemapProps) {
  const { ref, width } = useWidth()
  const total = groups.reduce((s, g) => s + g.count, 0)
  const narrow = width < 600
  // 點進去的主題（第二層）；篩選一改、這個主題沒課了，就回第一層
  const [focusId, setFocusId] = useState<string | null>(null)
  const focus = groups.find((g) => g.id === focusId && g.parts.length > 1) ?? null
  const height = Math.round(focus ? width * (narrow ? 1.15 : 0.5) : width * (narrow ? 1.6 : 0.62))
  const [open, setOpen] = useState<string | null>(null)
  const hues = useMemo(() => topicHues(groups), [groups])
  const zoom = (id: string | null) => { setFocusId(id); setOpen(null) }

  const nodes = useMemo(() => {
    if (width === 0 || groups.length === 0) return { topics: [] as Node[], leaves: [] as Node[] }
    const laid = focus ? placeParts(focus, width, height)
      : layout(groups, new Map(groups.map((g) => [g.id,
        [{ group: g, part: ALL, count: g.count, weight: Math.max(g.count, total * FLOOR_PX / Math.max(1, width * height)) } as Cell]])), width, height)
    return { topics: (laid.children ?? []) as Node[], leaves: laid.leaves() as Node[] }
  }, [groups, focus, width, height, total])

  /** 三階的分界：畫面上這幾塊門數的三分位 */
  const steps = useMemo(() => {
    const all = nodes.leaves.map((n) => (n.data as Cell).count).sort((a, b) => a - b)
    const q = (p: number) => all[Math.min(all.length - 1, Math.floor(all.length * p))] ?? 0
    return [q(1 / 3), q(2 / 3)] as const
  }, [nodes])
  const level = (n: number) => (n > steps[1] ? 2 : n > steps[0] ? 1 : 0)

  const openLeaf = nodes.leaves.find((n) => { const c = n.data as Cell; return `${c.group.id}|${c.part}` === open })

  return (
    <div ref={ref} className="w-full" data-treemap>
      {focus && (
        // 麵包屑：「全部主題 › 生活財務」。和頁面左上的「回首頁」（白色圓鈕）長得不一樣，
        // 看得出這是頁面裡的一層，不是另一個返回鍵
        <nav aria-label="目前位置" className="mb-3 flex flex-wrap items-center gap-x-1 text-[22px]">
          <button type="button" onClick={() => { zoom(null) }}
            className="-ml-1 min-h-tap rounded-lg px-1 text-link underline underline-offset-4 hover:bg-hover">全部主題</button>
          <Icon name="chevron_right" className="text-[26px] text-muted" />
          <span aria-current="page" className="font-bold">{focus.label}</span>
        </nav>
      )}
      <div className="relative w-full" style={{ height: height || undefined }}
        role="group" aria-label={focus ? `${focus.label}的子類別，共 ${focus.count} 門課` : `課程樹狀圖：${groups.length} 個主題，共 ${total} 門課`}>
        {nodes.topics.map((t) => {
          const g = (t.data as Extract<Datum, { kind: 'topic' }>).group
          const { h, s } = hues.get(g.id) ?? { h: 0, s: 10 }
          const w = t.x1 - t.x0
          const ht = t.y1 - t.y0
          const title = `看${g.label}全部 ${g.count} 門 ›`
          const solo = (t.children?.length ?? 0) < 2
          return (
            <div key={g.id} className="tm-group absolute"
              style={{ left: t.x0, top: t.y0, width: w, height: ht, borderRadius: Math.min(12, w / 4, ht / 4),
                background: `hsl(${h} ${s}% 96% / .7)`, opacity: selectedId !== null && selectedId !== g.id ? 0.35 : 1 }}>
              {!solo && <button type="button" onClick={() => { onSelect?.(g.id, null) }}
                aria-label={`看${g.label}全部 ${g.count} 門課`}
                className="block w-full truncate px-2 text-left text-[18px] leading-[32px] font-medium" style={{ height: HEADER, color: '#1F2A44' }}>
                {textWidth(title, 18) + 16 <= w ? title : g.label}
              </button>}
            </div>
          )
        })}

        {nodes.leaves.map((n) => {
          const c = n.data as Cell
          const key = `${c.group.id}|${c.part}`
          const w = n.x1 - n.x0
          const ht = n.y1 - n.y0
          const { h, s } = hues.get(c.group.id) ?? { h: 0, s: 10 }
          const radius = Math.min(Math.min(w, ht) >= 120 ? 12 : 6, Math.min(w, ht) / 4)
          const topic = c.part === ALL // 第一層：一塊＝一個主題
          const canZoom = topic && c.group.parts.length > 1
          const name = topic ? c.group.label : mergedName(c)
          // 寫不下：主題名換行（飲食／料理），併出來的那塊改寫「更多」，子議題截字
          const half = Math.ceil(name.length / 2)
          const nameText = topic
            ? (textWidth(name, 20) + 22 <= w ? name : <>{name.slice(0, half)}<br />{name.slice(half)}</>)
            : textWidth(name, 18) + 22 <= w || !c.merged ? fitText(name, 18, w - 22) : '更多'
          const detail = c.merged ? c.merged.map(([p, k]) => `${p} ${k} 門`).join('、') : ''
          const label = topic
            ? `${c.group.label}，${c.count} 門，佔全部 ${pct(c.count, total)}${canZoom ? '，點了看裡面的分類' : ''}`
            : c.merged
              ? `${c.group.label}・${name}，${c.count} 門（${detail}），點了看細節`
              : `${c.group.label}・${c.part}，${c.count} 門，佔這個主題 ${pct(c.count, c.group.count)}`
          return (
            <button key={key} type="button" aria-label={label} aria-expanded={c.merged ? open === key : undefined}
              className="tm-cell absolute flex flex-col justify-start gap-1.5 overflow-hidden p-2 text-left"
              style={{ left: n.x0, top: n.y0, width: w, height: ht, borderRadius: radius,
                // 磨砂果凍：顏色交給 .tm-cell 用 --h/--s/--l 算（中間飽和、邊緣亮、內發光）
                '--h': h, '--s': `${s}%`, '--l': `${safeL(h, s, LIGHTNESS[level(c.count)])}%`,
                opacity: selectedId !== null && selectedId !== c.group.id ? 0.35 : 1 } as CSSProperties}
              onClick={() => {
                if (canZoom) zoom(c.group.id)
                else if (topic) onSelect?.(c.group.id, null)
                else if (c.merged) setOpen(open === key ? null : key)
                else onSelect?.(c.group.id, c.part)
              }}>
              {/* 名稱、門數都靠上，不用捲到方塊底下才看到數字 */}
              <span className={`leading-tight ${topic ? 'text-[20px] font-medium' : 'text-[18px]'}`}>{nameText}</span>
              <span className="leading-none whitespace-nowrap">
                <span className="text-[24px] font-bold">{c.count}</span><span className="ml-0.5 text-[18px]">門</span>
              </span>
            </button>
          )
        })}

        {openLeaf && (() => {
          const c = openLeaf.data as Cell
          const boxW = Math.min(300, width - 16)
          const cx = (openLeaf.x0 + openLeaf.x1) / 2
          const left = Math.min(Math.max(cx - boxW / 2, 8), width - boxW - 8)
          const popH = 120 + (c.merged?.length ?? 0) * 52
          const below = openLeaf.y1 + 8 + popH < height
          return (
            <div role="dialog" aria-label={`${c.group.label}・${mergedName(c)}`} className="tm-pop absolute z-10 p-4"
              style={{ left, width: boxW, top: below ? openLeaf.y1 + 8 : undefined, bottom: below ? undefined : height - openLeaf.y0 + 8 }}>
              <button type="button" aria-label="關閉" onClick={() => { setOpen(null) }}
                className="absolute top-2 right-2 grid size-11 place-items-center rounded-full hover:bg-hover">
                <Icon name="close" className="text-[24px]" />
              </button>
              <p className="pr-10 text-[18px] font-medium">{c.group.label}・{mergedName(c)} {c.count} 門</p>
              <ul className="mt-2 grid gap-2">
                {(c.merged ?? []).map(([p, k]) => (
                  <li key={p}>
                    <button type="button" onClick={() => { setOpen(null); onSelect?.(c.group.id, p) }}
                      className="flex min-h-tap w-full items-center justify-between rounded-xl bg-gray-bg px-3 text-[18px] hover:bg-hover">
                      <span>{p}</span><span><b className="text-[22px]">{k}</b> 門 ›</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )
        })()}
      </div>
    </div>
  )
}
