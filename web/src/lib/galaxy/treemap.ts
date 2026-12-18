// 樹狀圖用的彙整與格式化：主題（網站的 10 類）→ 子議題（舞蹈律動、健腦防失智…）。
import { subtopicParts } from '../topics'
import type { GalaxyCourse } from './topics'

export const pct = (n: number, total: number) => (total ? `${Math.round((n / total) * 100)}%` : '0%')

/** 依主題彙整，每個主題再依子議題分格；主題照課程數由多到少 */
export function groupByTopic(data: GalaxyCourse[]) {
  const topics = new Map<string, GalaxyCourse[]>()
  for (const c of data) {
    const list = topics.get(c.domain)
    if (list) list.push(c)
    else topics.set(c.domain, [c])
  }
  return [...topics]
    .map(([topic, courses]) => ({ topic, courses, parts: subtopicParts(courses) }))
    .sort((a, b) => b.courses.length - a.courses.length)
}
