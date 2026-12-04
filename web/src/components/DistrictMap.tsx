// 行政區地圖（SVG），從 Streamlit 版 app.py 的 map_svg 翻過來。
// 分三層：深黃＝住的區（home）、淡黃＝相鄰的區（near）、灰＝其他區；符合 0 門的區不論遠近都用灰底（住的區保留深黃）。
// 區名下標課數；點一區（或 Enter）選取，再點一次取消。focus＝放大到這幾區，null＝全台南。
import type { TainanMap } from '../lib/data'

function viewBox(map: TainanMap, focus: Set<string> | null): string {
  const boxes = map.districts.filter((d) => focus?.has(d.name)).map((d) => d.bbox)
  if (!boxes.length) return `0 0 ${map.width} ${map.height}`
  const x0 = Math.min(...boxes.map((b) => b[0])), y0 = Math.min(...boxes.map((b) => b[1]))
  const x1 = Math.max(...boxes.map((b) => b[0] + b[2])), y1 = Math.max(...boxes.map((b) => b[1] + b[3]))
  const pad = 0.08 * Math.max(x1 - x0, y1 - y0)
  return `${x0 - pad} ${y0 - pad} ${x1 - x0 + 2 * pad} ${y1 - y0 + 2 * pad}`
}

export function DistrictMap({ map, counts, picked, onPick, home = null, near, focus, className = '' }: {
  map: TainanMap; counts: Record<string, number>; picked: string | null; onPick: (d: string | null) => void
  home?: string | null; near: Set<string>; focus: Set<string> | null; className?: string
}) {
  const vb = viewBox(map, focus)
  // 字級用 viewBox 單位：放大時字跟著縮，螢幕上看起來差不多大
  const fs = Math.min(11, 0.032 * Number(vb.split(' ')[2]))
  const fill = (name: string, n: number) =>
    name === home ? 'var(--color-primary)' : n && near.has(name) ? 'var(--color-soft)' : 'var(--color-gray-bg)'
  // 選到的區最後畫，粗框才不會被鄰區蓋住
  const ordered = [...map.districts].sort((a, b) => Number(a.name === picked) - Number(b.name === picked))
  return (
    <svg viewBox={vb} className={`block h-auto w-full ${className}`} role="group" aria-label="臺南市行政區地圖">
      {ordered.map((d) => {
        const n = counts[d.name] ?? 0
        const pick = () => onPick(d.name === picked ? null : d.name)
        const tier = d.name === home ? '，你住的區' : near.has(d.name) && home ? '，相鄰的區' : ''
        return (
          <g key={d.name} role="button" tabIndex={0} aria-pressed={d.name === picked}
            aria-label={`${d.name}${tier}，${n} 門`} className="cursor-pointer outline-none hover:brightness-95 focus-visible:brightness-90"
            onClick={pick} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick() } }}>
            <title>{`${d.name}：${n} 門`}</title>
            {d.areas.map((p, i) => (
              <path key={i} d={p} fill={fill(d.name, n)} stroke="var(--color-ink)"
                strokeWidth={d.name === picked ? 4 : 1} vectorEffect="non-scaling-stroke" />
            ))}
            {d.lines.map((p, i) => (
              <path key={`l${i}`} d={p} fill="none" stroke="var(--color-ink)" strokeWidth={1} vectorEffect="non-scaling-stroke" />
            ))}
          </g>
        )
      })}
      {map.districts.map((d) => {
        const [x, y] = d.label
        const n = counts[d.name] ?? 0
        return (
          <text key={`t${d.name}`} x={x} y={y} textAnchor="middle" pointerEvents="none"
            style={{ font: `700 ${fs}px var(--font-sans)`, paintOrder: 'stroke', stroke: 'var(--color-card)', strokeWidth: fs * 0.27 }}
            fill={n ? 'var(--color-text)' : 'var(--color-muted)'}>
            <tspan x={x} dy="-0.15em">{d.name}</tspan>
            <tspan x={x} dy="1.15em">{n}</tspan>
          </text>
        )
      })}
    </svg>
  )
}
