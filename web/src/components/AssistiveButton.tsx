// 常駐按鈕（像 iPhone 的「輔助觸控」）：半透明圓角方塊，可以拖、放開貼齊左右邊；點一下打開選單。
// 選單兩個選項：用AI問、往上滑（回到頁面最上面）。位置存在 localStorage。
import { useEffect, useRef, useState } from 'react'
import { Icon } from './ui'

const SIZE = 60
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
  const option = 'flex min-h-[72px] w-full items-center gap-4 rounded-2xl border-[1.5px] border-ink px-5 text-left text-[22px] font-bold'

  return (
    <>
      <button ref={btn} type="button" aria-label="打開選單：用AI問、往上滑" aria-haspopup="dialog" aria-expanded={open}
        onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp}
        onPointerCancel={() => { start.current = null; setDrag(null) }}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setOpen(true) } }}
        style={{ left, top, width: SIZE, height: SIZE, touchAction: 'none' }}
        className={`fixed z-40 flex items-center justify-center rounded-[18px] bg-[#242223]/70 shadow-lg backdrop-blur-sm
          ${drag ? '' : 'transition-[left,top] duration-200'} ${open ? 'invisible' : ''}`}>
        {/* 輔助觸控的樣子：三圈白色同心圓 */}
        <span aria-hidden="true" className="flex size-[42px] items-center justify-center rounded-full bg-white/30">
          <span className="flex size-[32px] items-center justify-center rounded-full bg-white/50">
            <span className="size-[22px] rounded-full bg-white" />
          </span>
        </span>
      </button>

      {open && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#242223]/40 p-6"
          onClick={() => { setOpen(false); btn.current?.focus() }}>
          <div role="dialog" aria-modal="true" aria-label="選單" onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[360px] rounded-3xl border-[1.5px] border-ink bg-bg p-4 shadow-xl">
            <div className="flex flex-col gap-3">
              <button type="button" autoFocus onClick={() => { setOpen(false); onAsk() }} className={`${option} bg-primary hover:brightness-95`}>
                <Icon name="forum" className="text-[32px]" />用AI問
              </button>
              <button type="button" onClick={toTop} className={`${option} bg-card hover:bg-soft`}>
                <Icon name="arrow_upward" className="text-[32px]" />
                <span>往上滑<span className="block text-[17px] font-normal text-muted">回到這一頁最上面</span></span>
              </button>
            </div>
            <button type="button" onClick={() => { setOpen(false); btn.current?.focus() }}
              className="mt-3 min-h-tap w-full rounded-full text-[20px] underline hover:bg-soft">關閉</button>
          </div>
        </div>
      )}
    </>
  )
}
