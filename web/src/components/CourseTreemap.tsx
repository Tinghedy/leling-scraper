// 課程樹狀圖（資料優先）：還沒決定上什麼課時，先看「有哪些主題、各有多少課」。
// 外層一個主題一個群組（上方放主題名），群組內才是上午／下午／晚上…，面積＝門數。
// 放不下「時段＋門數」（小於 64×64）的小塊，同主題合併成「其他時段 N 門」，點開再列細節。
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
const MIN = 64
const MERGED = '其他時段'
const SHORT: Record<string, string> = { 上午: '上', 下午: '下', 晚上: '晚', 不只一個時段: '多時段', 時段未標示: '未標示', [MERGED]: '其他' }

/** 一塊：merged 有值就是合併出來的「其他時段」，裡面是原本的小格 */
type Cell = { group: TreemapGroup; part: string; count: number; merged?: [string, number][] }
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
    .sum((d) => (d.kind === 'leaf' ? d.count : 0))
    .sort((a, b) => (b.value ?? 0) - (a.value ?? 0))
  return treemap<Datum>().tile(treemapSquarify).size([width, height]).round(true)
    .paddingInner((n) => (n.depth === 0 ? 6 : 2))
    .paddingOuter((n) => (n.depth === 0 ? 0 : 2))
    // 只剩一塊的主題不另放標題列，主題名直接寫在那一塊裡（小主題才放得下 64×64）
    .paddingTop((n) => (n.depth === 1 ? ((n.children?.length ?? 0) > 1 ? HEADER : 2) : 0))(root)
}

const fits = (n: Node) => n.x1 - n.x0 >= MIN && n.y1 - n.y0 >= MIN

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
  // 手機很窄：拉高到最小的主題也分得到約 140×140 的面積（最多 4 倍寬）
  const minCount = Math.max(1, Math.min(...groups.map((g) => g.count)))
  const height = Math.round(width < 600
    ? Math.min(width * 4, Math.max(width * 1.7, (total / minCount) * 19000 / Math.max(width, 1)))
    : width * 0.62)
  const [open, setOpen] = useState<string | null>(null)
  const hues = useMemo(() => topicHues(groups), [groups])

  /** 三階的分界：所有小格門數的三分位 */
  const steps = useMemo(() => {
    const all = groups.flatMap((g) => g.parts.map(([, n]) => n)).sort((a, b) => a - b)
    const q = (p: number) => all[Math.min(all.length - 1, Math.floor(all.length * p))] ?? 0
    return [q(1 / 3), q(2 / 3)] as const
  }, [groups])
  const level = (n: number) => (n > steps[1] ? 2 : n > steps[0] ? 1 : 0)

  // 先照原樣排，有放不下的小塊就併成「其他時段」再排，直到每塊都夠大（或那個主題只剩一塊）
  const nodes = useMemo(() => {
    if (width === 0 || groups.length === 0) return { topics: [] as Node[], leaves: [] as Node[] }
    const cellsOf = new Map(groups.map((g) => [g.id, g.parts.map(([part, count]) => ({ group: g, part, count }) as Cell)]))
    let laid = layout(groups, cellsOf, width, height)
    for (let round = 0; round < 30; round++) {
      let changed = false
      for (const t of laid.children ?? []) {
        const g = (t.data as Extract<Datum, { kind: 'topic' }>).group
        const kids = (t.children ?? []) as Node[]
        if (kids.length < 2) continue
        const small = kids.filter((k) => !fits(k)).map((k) => k.data as Cell)
        if (small.length === 0) continue
        const keep = kids.map((k) => k.data as Cell).filter((c) => !small.includes(c)).sort((a, b) => a.count - b.count)
        // 只有一塊太小時，拉最小的另一塊一起併，合併才有用
        if (small.length === 1 && keep.length > 0) small.push(keep.shift()!)
        const parts = small.flatMap((c) => c.merged ?? [[c.part, c.count] as [string, number]])
        cellsOf.set(g.id, [...keep, { group: g, part: MERGED, count: parts.reduce((s, [, n]) => s + n, 0), merged: parts }])
        changed = true
      }
      if (!changed) break
      laid = layout(groups, cellsOf, width, height)
    }
    return { topics: (laid.children ?? []) as Node[], leaves: laid.leaves() as Node[] }
  }, [groups, width, height])

  const openLeaf = nodes.leaves.find((n) => { const c = n.data as Cell; return `${c.group.id}|${c.part}` === open })

  return (
    <div ref={ref} className="relative w-full" style={{ height: height || undefined }}
      role="group" aria-label={`課程樹狀圖：${groups.length} 個主題，共 ${total} 門課`}>
      {nodes.topics.map((t) => {
        const g = (t.data as Extract<Datum, { kind: 'topic' }>).group
        const { h, s } = hues.get(g.id) ?? { h: 0, s: 10 }
        const w = t.x1 - t.x0
        const ht = t.y1 - t.y0
        const title = `${g.label} ${g.count} 門`
        const solo = (t.children?.length ?? 0) < 2
        return (
          <div key={g.id} className="tm-group absolute"
            style={{ left: t.x0, top: t.y0, width: w, height: ht, borderRadius: Math.min(12, w / 4, ht / 4),
              background: `hsl(${h} ${s}% 96% / .7)`, opacity: selectedId !== null && selectedId !== g.id ? 0.35 : 1 }}>
            {!solo && <button type="button" onClick={() => { onSelect?.(g.id, null) }}
              aria-label={`${g.label}，${g.count} 門課，佔全部 ${pct(g.count, total)}`}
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
        const solo = (n.parent?.children?.length ?? 0) < 2
        const partName = c.merged && c.count === c.group.count ? '多個時段' : c.part
        const partText = textWidth(partName, 18) + 22 <= w ? partName
          : partName === '多個時段' ? (textWidth('多時段', 18) + 22 <= w ? '多時段' : '多') : (SHORT[c.part] ?? c.part.slice(0, 1))
        // 只剩一塊的主題：時段和門數擠同一行，放不下就換短字（上／多時段），再放不下只留門數
        const countW = textWidth(String(c.count), 24) + 22
        const soloPrefix = [partName, partName === '多個時段' ? '多時段' : (SHORT[c.part] ?? ''), partName === '多個時段' ? '多' : '', '']
          .find((t) => t === '' || textWidth(t, 18) + 6 + countW + 16 <= w) ?? ''
        const detail = c.merged ? c.merged.map(([p, k]) => `${p} ${k} 門`).join('、') : ''
        const label = c.merged
          ? `${c.group.label}・${partName}，${c.count} 門（${detail}），點了看細節`
          : `${c.group.label}・${c.part}，${c.count} 門，佔這個主題 ${pct(c.count, c.group.count)}`
        return (
          <button key={key} type="button" aria-label={label} aria-expanded={c.merged ? open === key : undefined}
            className="tm-cell absolute flex flex-col justify-between overflow-hidden p-2 text-left"
            style={{ left: n.x0, top: n.y0, width: w, height: ht, borderRadius: radius,
              // 磨砂果凍：顏色交給 .tm-cell 用 --h/--s/--l 算（中間飽和、邊緣亮、內發光）
              '--h': h, '--s': `${s}%`, '--l': `${safeL(h, s, LIGHTNESS[level(c.count)])}%`,
              opacity: selectedId !== null && selectedId !== c.group.id ? 0.35 : 1 } as CSSProperties}
            onClick={() => {
              if (c.merged) setOpen(open === key ? null : key)
              else onSelect?.(c.group.id, c.part)
            }}>
            {solo && ht >= 100 ? (
              // 夠高：主題名、時段、門數分三行
              <>
                <span className="text-[18px] leading-tight">
                  <span className="block font-medium">{c.group.label}</span>
                  <span className="block">{partText}</span>
                </span>
                <span className="leading-none whitespace-nowrap">
                  <span className="text-[24px] font-bold">{c.count}</span><span className="ml-0.5 text-[18px]">門</span>
                </span>
              </>
            ) : solo ? (
              <>
                <span className="text-[18px] leading-tight font-medium">{c.group.label}</span>
                <span className="leading-none whitespace-nowrap">
                  {soloPrefix && <span className="text-[18px]">{soloPrefix} </span>}
                  <span className="text-[24px] font-bold">{c.count}</span><span className="ml-0.5 text-[18px]">門</span>
                </span>
              </>
            ) : (
              <>
                <span className="text-[18px] leading-tight">{partText}</span>
                <span className="leading-none whitespace-nowrap">
                  <span className="text-[24px] font-bold">{c.count}</span><span className="ml-0.5 text-[18px]">門</span>
                </span>
              </>
            )}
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
          <div role="dialog" aria-label={`${c.group.label}・${c.count === c.group.count ? '多個時段' : '其他時段'}`} className="tm-pop absolute z-10 p-4"
            style={{ left, width: boxW, top: below ? openLeaf.y1 + 8 : undefined, bottom: below ? undefined : height - openLeaf.y0 + 8 }}>
            <button type="button" aria-label="關閉" onClick={() => { setOpen(null) }}
              className="absolute top-2 right-2 grid size-11 place-items-center rounded-full hover:bg-hover">
              <Icon name="close" className="text-[24px]" />
            </button>
            <p className="pr-10 text-[18px] font-medium">{c.group.label}・{c.count === c.group.count ? '多個時段' : '其他時段'} {c.count} 門</p>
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
  )
}
