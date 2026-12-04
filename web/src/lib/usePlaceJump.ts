// 點真實地圖跳出的框 → 列表捲到那個地點那一組，標題亮 2.5 秒
import { useEffect, useState } from 'react'
import { placeId } from './geo'

/** idOf：組的 key → 那一組在頁面上的 id（地點用 placeId；行政區另外給） */
export function usePlaceJump(idOf: (key: string) => string = placeId) {
  // n 讓同一個地點再點一次也會再捲一次
  const [target, setTarget] = useState<{ key: string; n: number } | null>(null)
  useEffect(() => {
    if (!target) return
    const el = document.getElementById(idOf(target.key))
    if (!el) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' })
    el.focus({ preventScroll: true })
    const t = setTimeout(() => setTarget(null), 2500)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target])
  return {
    active: target?.key ?? null,
    jump: (key: string) => setTarget((t) => ({ key, n: (t?.n ?? 0) + 1 })),
  }
}
