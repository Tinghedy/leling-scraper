// 課程列表照地點分組時，每一組的標題（一組＝真實地圖上一個圖釘）
import type { ReactNode } from 'react'
import { distanceText, type PlaceGroup } from '../lib/geo'

/** 地點名稱，下一行「X樂齡中心 · 離你約 2.1 公里 · 2 門課」；從地圖跳過來時亮一下。
 *  distLabel：距離前面寫什麼（一組是一整區、裡面有很多地點時寫「最近一門離你」） */
export const PlaceHeader = ({ g, active, distLabel = '離你' }: { g: PlaceGroup; active: boolean; distLabel?: string }) => (
  <div className={`mb-3 rounded-xl px-2 py-1 -mx-2 transition-colors duration-500 ${active ? 'bg-primary' : ''}`}>
    <h3 className="text-[22px] leading-snug font-bold">{g.title}</h3>
    <p className={active ? 'text-text' : 'text-muted'}>
      {/* 每一段不拆行（不要「2 門」換行「課」），段和段之間可以換行 */}
      {[g.title.startsWith(g.center) || g.key === 'none' ? '' : g.center,
        g.dist !== null ? `${distLabel}${distanceText(g.dist)}` : '', `${g.rows.length} 門課`].filter(Boolean)
        .map((t, i, all) => <span key={t} className="whitespace-nowrap">{t}{i < all.length - 1 && ' ·'}</span>)
        .reduce<ReactNode[]>((a, x) => [...a, x, ' '], [])}
    </p>
  </div>
)
