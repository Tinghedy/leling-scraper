// 課程樹狀圖（Treemap）：還沒決定上什麼課時，先看「有哪些主題、各有多少課」。
// 大方塊＝主題，面積＝課程數；裡面的小方塊＝這個主題上午／下午／晚上各有幾門。
// 用 d3-hierarchy 的 treemap 算位置，畫面全部由 React 畫 SVG。點方塊只往外丟 callback。
// 不管分類怎麼分：呼叫端先算好每個主題的課程數和小方塊（groups），這裡只負責畫。
import { hierarchy, treemap, treemapSquarify, type HierarchyRectangularNode } from 'd3-hierarchy'
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { pct } from '../lib/galaxy/treemap'

const HEADER_H = 30
const HEADER_FONT = 16
const CELL_FONT = 14
/** 主題方塊比這矮就不畫區的小方塊，只放主題名稱 */
const MIN_NEST_H = HEADER_H + 36

/** 一個大方塊：parts 是裡面的小方塊（名稱、門數），加起來要等於 count */
export interface TreemapGroup {
  id: string
  label: string
  /** #RRGGBB */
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

type Datum =
  | { kind: 'root'; children: Datum[] }
  | { kind: 'topic'; group: TreemapGroup; children: Datum[] }
  | { kind: 'part'; part: string; count: number }
type Node = HierarchyRectangularNode<Datum>

interface Tip { x: number; y: number; title: string; lines: string[] }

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

/** 中文字大約一個字一個字級寬，英數字一半 */
const textWidth = (s: string, size: number) =>
  [...s].reduce((w, ch) => w + (/[\x20-\x7e]/.test(ch) ? size * 0.55 : size), 0)

/** 把主題色往白色混 t（0–1），做出同色系的深淺 */
function tint(hex: string, t: number): string {
  const n = parseInt(hex.slice(1), 16)
  const mix = (c: number) => Math.round(c + (255 - c) * t)
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(mix)
  return `rgb(${r},${g},${b})`
}

/** 底色夠深就用白字，不然用深字 */
function textOn(rgb: string): string {
  const [r, g, b] = (rgb.match(/\d+/g) ?? ['0', '0', '0']).map((v) => {
    const c = Number(v) / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b
  return lum > 0.32 ? '#1A1A1A' : '#FFFFFF'
}
const hexToRgb = (hex: string) => tint(hex, 0)

export function CourseTreemap({ groups, onSelect, selectedId = null, selectedPart = null }: CourseTreemapProps) {
  const { ref, width } = useWidth()
  const height = Math.round(width < 600 ? width * 1.35 : width * 0.62)
  const [hover, setHover] = useState<string | null>(null)
  const [tip, setTip] = useState<Tip | null>(null)
  const total = groups.reduce((s, g) => s + g.count, 0)

  const tiles = useMemo(() => {
    if (width === 0 || groups.length === 0) return []
    const root = hierarchy<Datum>({
      kind: 'root',
      children: groups.map((g) => ({
        kind: 'topic' as const, group: g,
        children: g.parts.map(([part, count]) => ({ kind: 'part' as const, part, count })),
      })),
    }, (d) => (d.kind === 'part' ? undefined : d.children))
      .sum((d) => (d.kind === 'part' ? d.count : 0))
      .sort((a, b) => (b.value ?? 0) - (a.value ?? 0))
    const laid = treemap<Datum>()
      .tile(treemapSquarify.ratio(1.2))
      .size([width, height])
      .paddingOuter(0)
      .paddingInner((n) => (n.depth === 0 ? 3 : 1))
      .paddingTop((n) => (n.depth === 1 && n.y1 - n.y0 >= MIN_NEST_H ? HEADER_H : 0))
      .round(true)(root)
    return (laid.children ?? []) as Node[]
  }, [groups, width, height])

  const select = (id: string, part: string | null) => { onSelect?.(id, part) }
  const onKey = (e: KeyboardEvent, id: string) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); select(id, null) }
  }

  return (
    <div ref={ref} className="relative w-full" style={{ height: height || undefined }}
      onMouseLeave={() => { setTip(null); setHover(null) }}>
      {width > 0 && (
        <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="group"
          aria-label={`課程樹狀圖：${groups.length} 個主題，共 ${total} 門課`} className="block select-none">
          {tiles.map((t) => {
            const d = (t.data as Extract<Datum, { kind: 'topic' }>).group
            const name = d.label
            const base = d.color
            const w = t.x1 - t.x0
            const h = t.y1 - t.y0
            const nested = h >= MIN_NEST_H && (t.children?.length ?? 0) > 0
            const dimmed = selectedId !== null && selectedId !== d.id
            const active = hover === d.id || selectedId === d.id
            const header = `${name} ${d.count} 門（${pct(d.count, total)}）`
            const headerFits = textWidth(header, HEADER_FONT) + 16 <= w
            const shortFits = textWidth(name, HEADER_FONT) + 16 <= w
            const parts = d.parts
            const topicTip: Tip = {
              x: t.x0 + w / 2, y: t.y0, title: name,
              lines: [`${d.count} 門課，佔全部 ${pct(d.count, total)}`,
                parts.map(([n, c]) => `${n} ${c} 門`).join('、')],
            }
            return (
              <g key={d.id} role="button" tabIndex={0} aria-label={`${name}，${d.count} 門課，佔 ${pct(d.count, total)}`}
                aria-pressed={onSelect && selectedId !== null ? selectedId === d.id : undefined}
                className="cursor-pointer outline-none" opacity={dimmed ? 0.3 : 1} style={{ transition: 'opacity 200ms' }}
                onMouseEnter={() => { setHover(d.id) }}
                onFocus={() => { setHover(d.id); setTip(topicTip) }}
                onBlur={() => { setHover(null); setTip(null) }}
                onKeyDown={(e) => { onKey(e, d.id) }}
                onClick={() => { select(d.id, null) }}>
                <rect x={t.x0} y={t.y0} width={w} height={h} fill={hexToRgb(base)}
                  onMouseMove={() => { setTip(topicTip) }} />
                {nested && (t.children ?? []).map((c, i) => {
                  const cd = c.data as Extract<Datum, { kind: 'part' }>
                  const cw = c.x1 - c.x0
                  const ch = c.y1 - c.y0
                  const fill = tint(base, Math.min(0.1 + i * 0.12, 0.65))
                  const label = `${cd.part} ${String(cd.count)}`
                  const fits = textWidth(label, CELL_FONT) + 8 <= cw && ch >= CELL_FONT + 8
                  const sel = selectedId === d.id && selectedPart === cd.part
                  return (
                    <g key={cd.part}
                      onMouseMove={() => {
                        setTip({ x: c.x0 + cw / 2, y: c.y0, title: `${name}・${cd.part}`,
                          lines: [`${String(cd.count)} 門課，佔這個主題 ${pct(cd.count, d.count)}`] })
                      }}
                      onClick={(e) => { e.stopPropagation(); select(d.id, cd.part) }}>
                      <rect x={c.x0} y={c.y0} width={cw} height={ch} fill={fill}
                        stroke={sel ? 'var(--color-ink)' : 'none'} strokeWidth={sel ? 3 : 0} />
                      {fits && (
                        <text x={c.x0 + cw / 2} y={c.y0 + ch / 2} textAnchor="middle" dominantBaseline="central"
                          fontSize={CELL_FONT} fontWeight={700} fill={textOn(fill)} pointerEvents="none">
                          {label}
                        </text>
                      )}
                    </g>
                  )
                })}
                {(headerFits || shortFits) && (
                  <text x={t.x0 + 8} y={t.y0 + HEADER_H / 2} dominantBaseline="central" fontSize={HEADER_FONT}
                    fontWeight={700} fill={textOn(hexToRgb(base))} pointerEvents="none">
                    {headerFits ? header : name}
                  </text>
                )}
                {active && (
                  <rect x={t.x0 + 1.5} y={t.y0 + 1.5} width={Math.max(w - 3, 0)} height={Math.max(h - 3, 0)}
                    fill="none" stroke="var(--color-ink)" strokeWidth={3} pointerEvents="none" />
                )}
              </g>
            )
          })}
        </svg>
      )}
      {tip && <TreemapTooltip tip={tip} width={width} />}
    </div>
  )
}

function TreemapTooltip({ tip, width }: { tip: Tip; width: number }) {
  const boxW = 240
  const above = tip.y > 110
  const left = Math.min(Math.max(tip.x - boxW / 2, 4), Math.max(width - boxW - 4, 4))
  return (
    <div role="tooltip" className="pointer-events-none absolute z-10 rounded-2xl border-[1.5px] border-ink bg-card px-3 py-2 shadow-lg"
      style={{ left, top: above ? tip.y : tip.y + 8, width: boxW, fontSize: 16, lineHeight: 1.5,
        transform: above ? 'translateY(calc(-100% - 6px))' : undefined }}>
      <p className="font-bold">{tip.title}</p>
      {tip.lines.map((l) => <p key={l}>{l}</p>)}
    </div>
  )
}
