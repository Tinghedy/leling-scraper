// 課程星系：還沒決定上什麼課時，先看「有哪些主題、各有多少課」。
// 外層圓＝主題星系，內層小圓＝每門課（面積對應堂數）。用 d3-hierarchy 的 pack 算位置，畫面全部由 React 畫 SVG。
// 這個元件只做總覽：點星系、點課程都只往外丟 callback，不放大也不換頁。
import { hierarchy, pack, type HierarchyCircularNode } from 'd3-hierarchy'
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { topicColor } from '../lib/galaxy/colors'
import { GALAXY_TOPICS, type GalaxyCourse } from '../lib/galaxy/topics'

/** 點擊目標至少 44px：比這小的課程小圓，點到算點它所在的星系 */
const MIN_TAP = 44
const LABEL_FONT = 15
/** 星系之間留的空隙，讓上緣的標籤有地方放 */
const GALAXY_GAP = 26

export interface CourseGalaxyProps {
  data: GalaxyCourse[]
  onTopicClick?: (topicIndex: number, coursesOfTopic: GalaxyCourse[]) => void
  onCourseClick?: (course: GalaxyCourse) => void
  /** 指定一個主題索引：其他星系變淡 */
  highlightTopic?: number | null
  /** 只顯示符合條件的課，例如只看某區 */
  filter?: (course: GalaxyCourse) => boolean
}

interface TopicDatum { topic: number; courses: GalaxyCourse[] }
type Datum = { kind: 'root'; children: TopicDatum[] } | ({ kind: 'topic' } & TopicDatum) | ({ kind: 'course' } & GalaxyCourse)
type Node = HierarchyCircularNode<Datum>

/** x＝圓心，top／bottom＝圓的上下緣：上面空間不夠就把提示框放到圓下面 */
interface Tip { course: GalaxyCourse; x: number; top: number; bottom: number }

/** 跟著父容器的寬度（ResizeObserver） */
function useWidth() {
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver((entries) => {
      setWidth(Math.floor(entries[0].contentRect.width))
    })
    ro.observe(el)
    return () => { ro.disconnect() }
  }, [])
  return { ref, width }
}

/** 中文字大約一個字一個字級寬，英數字一半 */
const textWidth = (s: string, size: number) =>
  [...s].reduce((w, ch) => w + (/[\x20-\x7e]/.test(ch) ? size * 0.55 : size), 0)

const LABEL_LINE = LABEL_FONT * 1.3
const LABEL_PAD_X = 10
const LABEL_PAD_Y = 4
/** 寬度不到這個就把標籤拆成兩行（主題／幾門），手機上才不會比星系還寬 */
const COMPACT_BELOW = 600

interface LabelBox { topic: number; lines: string[]; x: number; y: number; w: number; h: number }

const overlap = (a: LabelBox, b: LabelBox) =>
  Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) *
  Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y))

/**
 * 每個星系的標籤：桌機先試上緣，撞到別的標籤就試下緣、正中間、圓內上方；手機先放正中間，
 * 都撞到就選重疊最少的位置。大星系先放（galaxies 已經照大小排好）。
 */
function layoutLabels(galaxies: Node[], width: number, height: number): LabelBox[] {
  const compact = width < COMPACT_BELOW
  const placed: LabelBox[] = []
  for (const g of galaxies) {
    const d = g.data as TopicDatum
    const name = GALAXY_TOPICS[d.topic]
    const lines = compact ? [name, `${d.courses.length} 門`] : [`${name} ${d.courses.length}門`]
    const w = Math.max(...lines.map((t) => textWidth(t, LABEL_FONT))) + (compact ? 12 : LABEL_PAD_X * 2)
    const h = lines.length * LABEL_LINE + LABEL_PAD_Y * 2
    const clampX = (x: number) => Math.min(Math.max(x, 2), width - w - 2)
    const clampY = (y: number) => Math.min(Math.max(y, 2), height - h - 2)
    const x = clampX(g.x - w / 2)
    // 手機上星系只有 70px 左右，邊緣放不下：先放正中間
    const ys = compact ? [g.y - h / 2, g.y - g.r + 2, g.y + g.r - h - 2] : [g.y - g.r - h / 2, g.y + g.r - h / 2, g.y - h / 2, g.y - g.r + 6]
    const candidates = ys
      .map((y) => ({ topic: d.topic, lines, x, y: clampY(y), w, h }))
    const cost = (c: LabelBox) => placed.reduce((sum, p) => sum + overlap(c, p), 0)
    const best = candidates.find((c) => cost(c) === 0) ?? candidates.reduce((a, b) => (cost(b) < cost(a) ? b : a))
    placed.push(best)
  }
  return placed
}

export function CourseGalaxy({ data, onTopicClick, onCourseClick, highlightTopic = null, filter }: CourseGalaxyProps) {
  const { ref, width } = useWidth()
  const height = Math.round(width * 1.1)
  const [hoverTopic, setHoverTopic] = useState<number | null>(null)
  const [tip, setTip] = useState<Tip | null>(null)

  const topics = useMemo(() => {
    const byTopic = new Map<number, GalaxyCourse[]>()
    for (const c of filter ? data.filter(filter) : data) {
      const list = byTopic.get(c.topic)
      if (list) list.push(c)
      else byTopic.set(c.topic, [c])
    }
    return [...byTopic].map(([topic, courses]) => ({ topic, courses }))
  }, [data, filter])

  const galaxies = useMemo(() => {
    if (width === 0 || topics.length === 0) return []
    const root = hierarchy<Datum>({ kind: 'root', children: topics }, (d) =>
      d.kind === 'root' ? d.children.map((t) => ({ kind: 'topic' as const, ...t }))
        : d.kind === 'topic' ? d.courses.map((c) => ({ kind: 'course' as const, ...c })) : undefined)
      .sum((d) => (d.kind === 'course' ? d.sessions : 0))
      .sort((a, b) => (b.value ?? 0) - (a.value ?? 0))
    const laidOut = pack<Datum>().size([width, height]).padding((n) => (n.depth === 0 ? GALAXY_GAP : 2))(root)
    return (laidOut.children ?? []) as Node[]
  }, [topics, width, height])

  const emitTopic = (g: Node) => {
    const d = g.data as TopicDatum
    onTopicClick?.(d.topic, d.courses)
  }
  const onKey = (e: KeyboardEvent, g: Node) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      emitTopic(g)
    }
  }

  return (
    <div ref={ref} className="relative w-full" style={{ height: height || undefined }}>
      {width > 0 && (
        <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="group"
          aria-label={`課程星系：${topics.length} 個主題`} className="block select-none">
          {galaxies.map((g) => {
            const d = g.data as TopicDatum
            const active = hoverTopic === d.topic
            const dimmed = highlightTopic !== null && highlightTopic !== d.topic
            const color = topicColor(d.topic)
            return (
              <g key={d.topic} role="button" tabIndex={0}
                aria-label={`${GALAXY_TOPICS[d.topic]}，${d.courses.length} 門課`}
                className="cursor-pointer outline-none" opacity={dimmed ? 0.2 : 1}
                style={{ transition: 'opacity 200ms' }}
                onMouseEnter={() => { setHoverTopic(d.topic) }}
                onMouseLeave={() => { setHoverTopic(null); setTip(null) }}
                onFocus={() => { setHoverTopic(d.topic) }}
                onBlur={() => { setHoverTopic(null) }}
                onKeyDown={(e) => { onKey(e, g) }}
                onClick={() => { emitTopic(g) }}>
                <circle cx={g.x} cy={g.y} r={g.r} fill={color} fillOpacity={0.12}
                  stroke="var(--color-ink)" strokeWidth={active ? 3.5 : 1.25} />
                {(g.children ?? []).map((c, i) => {
                  const course = c.data as GalaxyCourse
                  const big = c.r * 2 >= MIN_TAP
                  return (
                    <circle key={i} cx={c.x} cy={c.y} r={c.r} fill={color} stroke="#fff" strokeWidth={1}
                      onMouseEnter={() => { setTip({ course, x: c.x, top: c.y - c.r, bottom: c.y + c.r }) }}
                      onMouseLeave={() => { setTip(null) }}
                      onClick={(e) => {
                        // 太小的圓點不到準，交給外層星系處理
                        if (!big) return
                        e.stopPropagation()
                        onCourseClick?.(course)
                      }} />
                  )
                })}
              </g>
            )
          })}
          {/* 標籤最後畫，才不會被別的星系蓋住；不吃滑鼠，點到等於點底下的星系 */}
          {layoutLabels(galaxies, width, height).map((l) => {
            const dimmed = highlightTopic !== null && highlightTopic !== l.topic
            return (
              <g key={`label-${l.topic}`} pointerEvents="none" aria-hidden="true" opacity={dimmed ? 0.35 : 1}>
                <rect x={l.x} y={l.y} width={l.w} height={l.h} rx={Math.min(l.h / 2, 14)} fill="var(--color-card)"
                  stroke="var(--color-ink)" strokeWidth={hoverTopic === l.topic ? 2.5 : 1} />
                {l.lines.map((line, i) => (
                  <text key={i} x={l.x + l.w / 2} y={l.y + LABEL_PAD_Y + LABEL_LINE * (i + 0.5)} textAnchor="middle"
                    dominantBaseline="central" fontSize={LABEL_FONT} fontWeight={i === 0 ? 700 : 400} fill="var(--color-text)">
                    {line}
                  </text>
                ))}
              </g>
            )
          })}
        </svg>
      )}
      {tip && <GalaxyTooltip tip={tip} width={width} />}
    </div>
  )
}

function GalaxyTooltip({ tip, width }: { tip: Tip; width: number }) {
  const { course } = tip
  const area = course.districts.length > 1 ? `${course.districts[0]} 等 ${course.districts.length} 區` : course.districts[0] ?? '未標示'
  const boxW = 240
  const above = tip.top > 180
  const left = Math.min(Math.max(tip.x - boxW / 2, 4), Math.max(width - boxW - 4, 4))
  return (
    <div role="tooltip" className="pointer-events-none absolute z-10 rounded-2xl border-[1.5px] border-ink bg-card px-3 py-2 shadow-lg"
      style={{ left, top: above ? tip.top : tip.bottom, width: boxW, fontSize: 16, lineHeight: 1.5,
        transform: above ? 'translateY(calc(-100% - 8px))' : 'translateY(8px)' }}>
      <p className="font-bold">{course.name}</p>
      <p>地區：{area}</p>
      <p>星期：{course.weekdays ? `週${course.weekdays}` : '未標示'}</p>
      <p>時段：{course.timeSlots.length ? course.timeSlots.join('、') : '未標示'}</p>
      <p>堂數：{course.sessions} 堂</p>
    </div>
  )
}
