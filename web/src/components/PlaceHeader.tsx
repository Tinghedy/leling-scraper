// 課程列表照地點分組時，每一組的標題（一組＝真實地圖上一個圖釘）
import type { ReactNode } from 'react'
import { distanceText, type PlaceGroup } from '../lib/geo'

/** 地點名稱，同一列右邊「X樂齡中心 · 離你約 2.1 公里 · 2 門課」；從地圖跳過來時亮一下。
 *  distLabel：距離前面寫什麼；null＝不顯示距離（一組是一整區時） */
export const PlaceHeader = ({ g, active, distLabel = '離你' }: { g: PlaceGroup; active: boolean; distLabel?: string | null }) => {
  const sub = [g.title.startsWith(g.center) || g.key === 'none' ? '' : g.center,
    g.dist !== null && distLabel ? `${distLabel}${distanceText(g.dist)}` : ''].filter(Boolean)
  return (
    // 分組標題：區名（大、粗）＋幾門（同一行、灰）；中心、距離放下一行小字
    <div className={`-mx-2 mb-3 rounded-xl px-2 py-1 transition-colors duration-500 ${active ? 'bg-soft' : ''}`}>
      <h3 className="flex items-baseline gap-2 text-[26px] leading-snug font-bold">
        {g.title}<span className="text-[19px] font-normal text-muted">{g.rows.length} 門</span>
      </h3>
      {sub.length > 0 && (
        <p className={`text-[17px] ${active ? 'text-text' : 'text-muted'}`}>
          {sub.map((t, i) => <span key={t} className="whitespace-nowrap">{t}{i < sub.length - 1 && ' · '}</span>)
            .reduce<ReactNode[]>((a, x) => [...a, x, ' '], [])}
        </p>
      )}
    </div>
  )
}
