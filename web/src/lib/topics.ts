import type { Course } from './courseLogic'

// 7 類主題（和 extract.py 的 DOMAINS 相同）＋還沒分類的「其他」；圖示是 Material Symbols 的名稱
export const OTHER = '其他'
export const TOPICS = ['數位科技', '健康運動', '藝術手作', '音樂表演', '語言文化', '生活財務', '社區志工', OTHER]
/** 已分類的 7 類（不含「其他」）：「依地區找課」的主題篩選用這份，和 app.py 的 DOMAINS 一樣 */
export const DOMAINS = TOPICS.filter((t) => t !== OTHER)
export const TOPIC_ICONS: Record<string, string> = {
  數位科技: 'smartphone', 健康運動: 'directions_run', 藝術手作: 'palette', 音樂表演: 'music_note',
  語言文化: 'translate', 生活財務: 'savings', 社區志工: 'volunteer_activism', [OTHER]: 'more_horiz',
}

export const topicOf = (c: Course): string => c.domain ?? OTHER
export const topicLabel = (t: string): string => (t === OTHER ? '其他課程' : t)
