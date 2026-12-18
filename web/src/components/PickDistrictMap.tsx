// 選住的區用的地圖：37 區直接點，地圖上只寫區名（不寫課數，這一步只是選區）。
// 可以放大：右上「＋／－」按鈕（不會雙指縮放的長輩也能用）、雙指縮放、拖曳移動、滑鼠滾輪。
// 字用 viewBox 單位算，放大時字跟著縮，螢幕上看起來一樣大；市區那幾區太小，放大到 2.5 倍以上才寫字。
import { type PointerEvent as RPointerEvent, useRef, useState } from 'react'
import type { TainanMap } from '../lib/data'
import { Icon } from './ui'

const TINY = new Set(['中西區', '北區', '南區', '東區', '安平區'])
// 地圖上的字：「安平區」寫「安平」比較省位置；兩個字的（東區、北區）留著，不然只剩一個字
const short = (name: string) => (name.length > 2 ? name.replace(/區$/, '') : name)
const MAX_ZOOM = 6
const TAP_SLOP = 8 // 手指移動超過幾 px 算拖曳，不算點

interface View { x: number; y: number; w: number; h: number }

export function PickDistrictMap({ map, onPick }: { map: TainanMap; onPick: (d: string) => void }) {
  const full: View = { x: 0, y: 0, w: map.width, h: map.height }
  const [v, setV] = useState<View>(full)
  const svg = useRef<SVGSVGElement>(null)
  const pts = useRef(new Map<number, { x: number; y: number }>())
  const moved = useRef(0)
  const zoom = map.width / v.w

  // 不讓地圖被拖出畫面
  const clamp = (n: View): View => {
    const w = Math.min(map.width, Math.max(map.width / MAX_ZOOM, n.w)), h = w * map.height / map.width
    return { w, h, x: Math.min(map.width - w, Math.max(0, n.x)), y: Math.min(map.height - h, Math.max(0, n.y)) }
  }
  // 以螢幕上的 (cx, cy) 為中心縮放 k 倍（k > 1 放大）
  const zoomAt = (k: number, cx?: number, cy?: number) => setV((o) => {
    const r = svg.current?.getBoundingClientRect()
    const fx = r && cx !== undefined ? (cx - r.left) / r.width : 0.5
    const fy = r && cy !== undefined ? (cy - r.top) / r.height : 0.5
    const w = o.w / k, h = o.h / k
    return clamp({ x: o.x + (o.w - w) * fx, y: o.y + (o.h - h) * fy, w, h })
  })

  const onDown = (e: RPointerEvent) => {
    pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (pts.current.size === 1) moved.current = 0
  }
  const onMove = (e: RPointerEvent) => {
    const prev = pts.current.get(e.pointerId)
    if (!prev || !svg.current) return
    const r = svg.current.getBoundingClientRect()
    const now = { x: e.clientX, y: e.clientY }
    if (pts.current.size === 1) {
      const dx = now.x - prev.x, dy = now.y - prev.y
      moved.current += Math.abs(dx) + Math.abs(dy)
      if (moved.current > TAP_SLOP) {
        if (!svg.current.hasPointerCapture(e.pointerId)) svg.current.setPointerCapture(e.pointerId)
        setV((o) => clamp({ ...o, x: o.x - dx * o.w / r.width, y: o.y - dy * o.h / r.height }))
      }
    } else if (pts.current.size === 2) {
      // 雙指：兩指距離變化＝縮放倍數，以兩指中點為中心
      const [a, b] = [...pts.current.entries()].map(([id, p]) => (id === e.pointerId ? now : p))
      const [pa, pb] = [...pts.current.values()]
      const d0 = Math.hypot(pa.x - pb.x, pa.y - pb.y), d1 = Math.hypot(a.x - b.x, a.y - b.y)
      moved.current = TAP_SLOP + 1
      if (d0 > 0) zoomAt(d1 / d0, (a.x + b.x) / 2, (a.y + b.y) / 2)
    }
    pts.current.set(e.pointerId, now)
  }
  const onUp = (e: RPointerEvent) => { pts.current.delete(e.pointerId) }
  // 拖曳、縮放之後放開手指，不算點到區
  const pick = (name: string) => { if (moved.current <= TAP_SLOP) onPick(name) }

  const fs = 0.038 * v.w
  const btn = 'grid size-tap place-items-center rounded-full border border-line bg-card text-text shadow-card hover:bg-hover disabled:opacity-40'
  return (
    <div className="relative">
      <svg ref={svg} viewBox={`${v.x} ${v.y} ${v.w} ${v.h}`} className="block h-auto w-full touch-none select-none"
        role="group" aria-label="臺南市地圖，點你住的區；可以放大"
        onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
        onWheel={(e) => zoomAt(e.deltaY < 0 ? 1.2 : 1 / 1.2, e.clientX, e.clientY)}>
        {map.districts.map((d) => (
          <g key={d.name} role="button" tabIndex={0} aria-label={d.name} data-agent={`district-${d.name}`}
            className="group cursor-pointer outline-none"
            onClick={() => pick(d.name)}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(d.name) } }}>
            {d.areas.map((p, i) => (
              <path key={i} d={p} stroke="#B9B2A6" strokeWidth={1} vectorEffect="non-scaling-stroke"
                className="fill-card transition-colors group-hover:fill-soft group-focus-visible:fill-soft group-active:fill-soft" />
            ))}
          </g>
        ))}
        {map.districts.filter((d) => zoom >= 2.5 || !TINY.has(d.name)).map((d) => (
          <text key={`t${d.name}`} x={d.label[0]} y={d.label[1]} textAnchor="middle" dominantBaseline="middle" pointerEvents="none"
            style={{ font: `600 ${fs}px var(--font-sans)`, paintOrder: 'stroke', stroke: 'var(--color-card)', strokeWidth: fs * 0.2 }}
            fill="var(--color-text)">{short(d.name)}</text>
        ))}
      </svg>
      <div className="absolute top-2 right-2 flex flex-col gap-2">
        <button type="button" onClick={() => zoomAt(1.6)} disabled={zoom >= MAX_ZOOM - 0.01} aria-label="放大地圖" className={btn}>
          <Icon name="add" className="text-[26px]" />
        </button>
        <button type="button" onClick={() => zoomAt(1 / 1.6)} disabled={zoom <= 1.01} aria-label="縮小地圖" className={btn}>
          <Icon name="remove" className="text-[26px]" />
        </button>
        {zoom > 1.01 && (
          <button type="button" onClick={() => setV(full)} aria-label="看整張地圖" className={btn}>
            <Icon name="zoom_out_map" className="text-[24px]" />
          </button>
        )}
      </div>
    </div>
  )
}
