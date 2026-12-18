import type { Course } from './courseLogic'

// 10 類主題＋分不進去的「其他」；圖示是 Material Symbols 的名稱。
// 前 7 類和 extract.py 的 DOMAINS 相同；飲食料理、旅遊走讀、心靈人際是依課名語意重新分群時加的（data/topic_semantic.json）
export const OTHER = '其他'
export const TOPICS = ['數位科技', '健康運動', '藝術手作', '音樂表演', '飲食料理', '語言文化', '旅遊走讀', '心靈人際',
  '生活財務', '社區志工', OTHER]
/** 已分類的 10 類（不含「其他」）：「依地區找課」的主題篩選用這份 */
export const DOMAINS = TOPICS.filter((t) => t !== OTHER)
export const TOPIC_ICONS: Record<string, string> = {
  數位科技: 'smartphone', 健康運動: 'directions_run', 藝術手作: 'palette', 音樂表演: 'music_note',
  語言文化: 'translate', 生活財務: 'savings', 社區志工: 'volunteer_activism', 飲食料理: 'restaurant',
  旅遊走讀: 'hiking', 心靈人際: 'diversity_3', [OTHER]: 'more_horiz',
}

/** 樹狀圖用的主題色（暫定，之後 design system 再換） */
export const TOPIC_COLORS: Record<string, string> = {
  數位科技: '#3A86C8', 健康運動: '#E07A3F', 藝術手作: '#C9A227', 音樂表演: '#D4558C',
  語言文化: '#2E9AA6', 生活財務: '#5C6F82', 社區志工: '#7E9A3A', 飲食料理: '#B5653A',
  旅遊走讀: '#3FA37A', 心靈人際: '#7B6CC4', [OTHER]: '#9A938A',
}

export const topicOf = (c: Course): string => c.domain ?? OTHER
/** 子議題；沒分到的算「其他」 */
export const subtopicOf = (c: { subtopic?: string | null }): string => c.subtopic ?? OTHER

/** 樹狀圖的小方塊：一個主題裡各子議題幾門，多的在前、「其他」放最後 */
export function subtopicParts<T extends { subtopic?: string | null }>(courses: T[]): [string, number][] {
  const n = new Map<string, number>()
  for (const c of courses) n.set(subtopicOf(c), (n.get(subtopicOf(c)) ?? 0) + 1)
  return [...n].sort((a, b) => Number(a[0] === OTHER) - Number(b[0] === OTHER) || b[1] - a[1])
}
export const topicLabel = (t: string): string => (t === OTHER ? '其他課程' : t)
