// 同一個地點的課：左右滑動的卡片（一直往下滑容易迷失）。
// 下一張卡片露出一截、下方有「上一門／下一門」大按鈕和「第 2 門，共 5 門」，不會滑也看得出還有。只有一門就照常顯示。
import { useRef, useState } from 'react'
import type { Course } from '../lib/courseLogic'
import { CourseCard } from './CourseCard'
import { Icon } from './ui'

interface Props {
  rows: Course[]
  /** 這一排是什麼（給讀屏）：地點名稱 */
  label: string
  /** 手機上左右延伸到螢幕邊（下一張從螢幕邊露出來）；放在有內距的框裡時關掉 */
  bleed?: boolean
}

export function CourseCarousel(props: Props) {
  if (props.rows.length === 1) return <CourseCard c={props.rows[0]} />
  // 課換了（改條件）就從第一門重新開始
  return <Track key={props.rows.map((c) => c.id).join()} {...props} />
}

const arrow = `inline-flex size-tap shrink-0 items-center justify-center rounded-full border-[1.5px] border-ink bg-card
  hover:bg-soft disabled:opacity-30 disabled:hover:bg-card`

function Track({ rows, label, bleed = true }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const [cur, setCur] = useState(0)
  const n = rows.length
  const padOf = (el: HTMLElement) => parseFloat(getComputedStyle(el).scrollPaddingLeft) || 0

  // 滑動時算現在停在第幾張：卡片左緣最接近捲動位置的那張；捲到底＝最後一張
  const onScroll = () => {
    const el = ref.current
    if (!el) return
    if (el.scrollLeft >= el.scrollWidth - el.clientWidth - 2) { setCur(n - 1); return }
    const x = el.scrollLeft + padOf(el)
    const kids = [...el.children] as HTMLElement[]
    let best = 0
    for (let j = 1; j < kids.length; j++) {
      if (Math.abs(kids[j].offsetLeft - x) < Math.abs(kids[best].offsetLeft - x)) best = j
    }
    setCur(best)
  }
  const go = (j: number) => {
    const el = ref.current, card = el?.children[j] as HTMLElement | undefined
    if (!el || !card) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    el.scrollTo({ left: card.offsetLeft - padOf(el), behavior: reduce ? 'auto' : 'smooth' })
  }

  return (
    <div role="region" aria-roledescription="輪播" aria-label={`${label}，${n} 門課，可以左右滑動`}>
      <div className="relative">
      <div ref={ref} onScroll={onScroll}
        className={`no-scrollbar relative flex snap-x snap-mandatory gap-3 overflow-x-auto overscroll-x-contain
          ${bleed ? '-mx-4 scroll-px-4 px-4 sm:mx-0 sm:scroll-px-0 sm:px-0' : ''}`}>
        {rows.map((c, j) => (
          <div key={c.id} role="group" aria-roledescription="卡片" aria-label={`第 ${j + 1} 門，共 ${n} 門`}
            className="flex w-[86%] shrink-0 snap-start sm:w-[70%] lg:w-[82%]">
            <CourseCard c={c} className="w-full" />
          </div>
        ))}
      </div>
      {/* 桌機（sm 以上）：卡片排在有邊界的欄位裡，下一張會被硬切在半個字。右邊淡出，看得出「還有下一張」；到最後一張就拿掉 */}
      {cur < n - 1 && (
        <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-0 hidden w-20 bg-linear-to-l from-bg to-transparent sm:block" />
      )}
      </div>
      <div className="mt-2 flex items-center justify-between gap-3">
        <button type="button" onClick={() => go(cur - 1)} disabled={cur === 0} aria-label="上一門" className={arrow}>
          <Icon name="chevron_left" className="text-[32px]" />
        </button>
        <div className="text-center">
          <p aria-live="polite" className="font-bold">第 {cur + 1} 門，共 {n} 門</p>
          {n <= 10 && (
            <div aria-hidden="true" className="mt-1 flex justify-center gap-1.5">
              {rows.map((c, j) => (
                <span key={c.id} className={`size-2.5 rounded-full border border-ink ${j === cur ? 'bg-ink' : 'bg-card'}`} />
              ))}
            </div>
          )}
        </div>
        <button type="button" onClick={() => go(cur + 1)} disabled={cur === n - 1} aria-label="下一門" className={arrow}>
          <Icon name="chevron_right" className="text-[32px]" />
        </button>
      </div>
    </div>
  )
}
