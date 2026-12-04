// 方案 A 的清單：手機上像一張從下面拉上來的卡片（圓角白底、蓋住地圖下緣一點），平常只露出
// 「24 門課・在 13 個區」和「上拉看清單」；往上滑（就是捲動頁面）整張拉上來。桌機上就是普通的列表欄。
import { type ReactNode, useRef } from 'react'
import { Icon } from './ui'

export function ListSheet({ title, children }: { title: ReactNode; children: ReactNode }) {
  const ref = useRef<HTMLElement>(null)
  const open = () => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ref.current?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' })
  }
  return (
    <section ref={ref} aria-label="課程清單"
      className="relative z-10 -mx-4 -mt-6 min-w-0 scroll-mt-[68px] rounded-t-3xl border-t-[1.5px] border-ink bg-card px-4 pt-2 pb-4
        shadow-[0_-6px_16px_rgba(36,34,35,0.15)]
        lg:order-1 lg:mx-0 lg:mt-0 lg:rounded-none lg:border-0 lg:bg-transparent lg:px-0 lg:pt-0 lg:shadow-none">
      <div aria-hidden="true" className="mx-auto mb-2 h-1.5 w-12 rounded-full bg-ink/25 lg:hidden" />
      <p className="text-[24px] font-bold">{title}</p>
      <button type="button" onClick={open}
        className="-ml-2 inline-flex min-h-tap items-center gap-1 rounded-full px-2 text-muted hover:bg-soft lg:hidden">
        上拉看清單<Icon name="keyboard_arrow_up" className="text-[26px]" />
      </button>
      <p className="mb-4 text-[18px] text-muted">地圖上圈裡的數字＝那區有幾門課，越紅越多；點圈看那區的課。</p>
      {children}
    </section>
  )
}

