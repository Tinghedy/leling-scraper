// 常駐按鈕（像 iPhone 的「輔助觸控」）：白色圓鈕裡是草頭娃娃、下面貼「問我」，可以拖、放開貼齊左右邊；點一下打開選單。
// 選單兩個選項：問草頭娃娃（用AI問）、往上滑（回到頁面最上面）。位置存在 localStorage。
import { useEffect, useRef, useState } from 'react'
import { Icon } from './ui'
import { Mascot } from './Mascot'

const SIZE = 72
const EDGE = 8 // 貼邊時離螢幕邊緣的距離
const KEY = 'leling.assistive'
type Pos = { side: 'left' | 'right'; y: number }

const clampY = (y: number) => Math.min(Math.max(y, 72), window.innerHeight - SIZE - 96) // 避開上方釘住的列、Safari 下方網址列

function load(): Pos {
  try {
    const p = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Pos | null
    if (p && (p.side === 'left' || p.side === 'right') && typeof p.y === 'number') return { ...p, y: clampY(p.y) }
  } catch { /* 用預設 */ }
  return { side: 'right', y: clampY(window.innerHeight * 0.62) }
}

export function AssistiveButton({ onAsk }: { onAsk: () => void }) {
  const [pos, setPos] = useState<Pos>(load)
  const [drag, setDrag] = useState<{ x: number; y: number } | null>(null)
  const [open, setOpen] = useState(false)
  const start = useRef<{ px: number; py: number; x: number; y: number; moved: boolean } | null>(null)
  const btn = useRef<HTMLButtonElement>(null)

  useEffect(() => { localStorage.setItem(KEY, JSON.stringify(pos)) }, [pos])
  useEffect(() => {
    const onResize = () => setPos((p) => ({ ...p, y: clampY(p.y) }))
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); btn.current?.focus() } }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  const left = drag ? drag.x : pos.side === 'left' ? EDGE : window.innerWidth - SIZE - EDGE
  const top = drag ? drag.y : pos.y

  const onDown = (e: React.PointerEvent) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    start.current = { px: e.clientX, py: e.clientY, x: left, y: top, moved: false }
  }
  const onMove = (e: React.PointerEvent) => {
    const s = start.current
    if (!s) return
    const dx = e.clientX - s.px, dy = e.clientY - s.py
    if (!s.moved && Math.hypot(dx, dy) < 6) return // 手指抖一下不算拖
    s.moved = true
    setDrag({ x: s.x + dx, y: s.y + dy })
  }
  const onUp = (e: React.PointerEvent) => {
    const s = start.current
    start.current = null
    if (!s) return
    if (!s.moved) { setOpen(true); return }
    const x = s.x + (e.clientX - s.px), y = s.y + (e.clientY - s.py)
    setPos({ side: x + SIZE / 2 < window.innerWidth / 2 ? 'left' : 'right', y: clampY(y) })
    setDrag(null)
  }

  const toTop = () => {
    setOpen(false)
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' })
  }
  const option = 'flex min-h-[76px] w-full items-center gap-4 rounded-[22px] px-5 text-left shadow-card text-[22px] font-bold'

  return (
    <>
      <button ref={btn} type="button" aria-label="打開選單：問草頭娃娃、往上滑" aria-haspopup="dialog" aria-expanded={open}
        onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp}
        onPointerCancel={() => { start.current = null; setDrag(null) }}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setOpen(true) } }}
        style={{ left, top, width: SIZE, height: SIZE, touchAction: 'none' }}
        className={`fixed z-40 flex items-center justify-center rounded-full border border-line bg-card shadow-float
          ${drag ? '' : 'transition-[left,top] duration-200'} ${open ? 'invisible' : ''}`}>
        <Mascot size={58} />
        {/* 「問我」貼在圓鈕下緣，讓人知道這是可以問問題的小幫手 */}
        <span aria-hidden="true" className="absolute -bottom-2.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-ink px-3
          text-[15px] leading-6 font-medium text-on-ink">問我</span>
      </button>

      {open && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-ink/40 p-6"
          onClick={() => { setOpen(false); btn.current?.focus() }}>
          <div role="dialog" aria-modal="true" aria-label="選單" onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[360px] rounded-[28px] bg-bg p-4 shadow-xl">
            <div className="flex flex-col gap-3">
              <button type="button" autoFocus onClick={() => { setOpen(false); onAsk() }} className={`${option} bg-primary text-on-ink hover:bg-ink/85`}>
                <span className="grid size-[44px] shrink-0 place-items-center rounded-full bg-card"><Mascot size={36} /></span>
                <span>問草頭娃娃<span className="block text-[17px] font-normal opacity-85">用講的、用打字都可以</span></span>
              </button>
              <button type="button" onClick={toTop} className={`${option} bg-card hover:bg-hover`}>
                <Icon name="arrow_upward" className="text-[32px]" />
                <span>往上滑<span className="block text-[17px] font-normal text-muted">回到這一頁最上面</span></span>
              </button>
            </div>
            <button type="button" onClick={() => { setOpen(false); btn.current?.focus() }}
              className="mt-3 min-h-tap w-full rounded-full text-[20px] underline hover:bg-hover">關閉</button>
          </div>
        </div>
      )}
    </>
  )
}
