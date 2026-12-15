// 樹狀圖用的彙整與格式化：主題 → 時段（上午／下午／晚上／不只一個時段／未標示）。
import type { GalaxyCourse } from './topics'

export const pct = (n: number, total: number) => (total ? `${Math.round((n / total) * 100)}%` : '0%')

const PART_ORDER = ['上午', '下午', '晚上', '不只一個時段', '時段未標示'] as const

/** 一門課歸在哪個時段格：只有一個時段就是那個時段，多個時段另成一格，數字才會是整數 */
export function slotPart(c: GalaxyCourse): string {
  if (c.timeSlots.length === 0) return '時段未標示'
  return c.timeSlots.length === 1 ? c.timeSlots[0] : '不只一個時段'
}

/** 依主題彙整，每個主題再依時段分格；主題照課程數由多到少 */
export function groupByTopic(data: GalaxyCourse[]) {
  const topics = new Map<number, GalaxyCourse[]>()
  for (const c of data) {
    const list = topics.get(c.topic)
    if (list) list.push(c)
    else topics.set(c.topic, [c])
  }
  return [...topics]
    .map(([topic, courses]) => {
      const parts = new Map<string, number>()
      for (const c of courses) parts.set(slotPart(c), (parts.get(slotPart(c)) ?? 0) + 1)
      return {
        topic, courses,
        parts: PART_ORDER.filter((p) => parts.has(p)).map((p) => [p, parts.get(p)!] as [string, number]),
      }
    })
    .sort((a, b) => b.courses.length - a.courses.length)
}
