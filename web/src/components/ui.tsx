// 共用的小元件：圖示、膠囊標籤、返回按鈕、頁首
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'

export const Icon = ({ name, className = '' }: { name: string; className?: string }) => (
  <span className={`ms ${className}`} aria-hidden="true">{name}</span>
)

/** 膠囊標籤：未選＝白底淡框；選中＝墨色底白字＋勾（不只靠顏色區分） */
export function Pill({ pressed, onClick, children, role, agent }: {
  pressed: boolean; onClick: () => void; children: ReactNode; role?: 'radio'
  /** 語音找課的執行器用這個找到要點的按鈕 */
  agent?: string
}) {
  const a11y = role === 'radio' ? { role, 'aria-checked': pressed } : { 'aria-pressed': pressed }
  return (
    <button type="button" onClick={onClick} {...a11y} data-agent={agent}
      className={`inline-flex min-h-tap items-center gap-1.5 rounded-full border px-[18px]
        ${pressed ? 'border-ink bg-ink font-medium text-on-ink' : 'border-line bg-card text-text hover:bg-hover'}`}>
      {pressed && <span aria-hidden="true">✓</span>}
      {children}
    </button>
  )
}

export function PillGroup({ label, children }: { label: string; children: ReactNode }) {
  return (
    <fieldset className="mb-4">
      <legend className="mb-1.5">{label}</legend>
      <div className="flex flex-wrap gap-2">{children}</div>
    </fieldset>
  )
}

/** 返回類按鈕（回首頁、換主題）：白色圓鈕＋旁邊的字（整個都可以按） */
export const BackLink = ({ to, children }: { to: string; children: ReactNode }) => (
  <Link to={to} className="group inline-flex min-h-tap shrink-0 items-center gap-3 whitespace-nowrap rounded-full pr-3 text-[18px]
    text-muted no-underline">
    <span className="inline-flex size-tap items-center justify-center rounded-full border border-line bg-card text-text shadow-card
      group-hover:bg-hover">
      <Icon name="arrow_back" className="text-[24px]" />
    </span>
    {children}
  </Link>
)

/** 篩選按鈕：右上角的圓形圖示（收起來省空間），有選條件時角落顯示數字 */
export const FilterButton = ({ count, onClick }: { count: number; onClick: () => void }) => (
  <button type="button" onClick={onClick} data-agent="filter-open" aria-label={count ? `篩選條件，已選 ${count} 項` : '篩選條件'} title="篩選條件"
    className="relative inline-flex size-tap shrink-0 items-center justify-center rounded-full border border-line bg-card shadow-card
      hover:bg-hover">
    <Icon name="tune" className="text-[26px]" />
    {count > 0 && (
      <span aria-hidden="true" className="absolute -top-1.5 -right-1.5 min-w-6 rounded-full border-2 border-card bg-ink
        px-1 text-center text-[15px] leading-5 font-bold text-on-ink">{count}</span>
    )}
  </button>
)

export const Header = () => (
  <header className="mx-auto max-w-[1180px] px-4 pt-4 pb-2 sm:px-8 sm:pt-6">
    <Link to="/" className="text-[18px] font-medium text-muted no-underline sm:text-[22px]">台南樂齡課程搜尋</Link>
  </header>
)
