// 課程星系的 13 個主題。順序就是主題索引（galaxyData 的 topic 欄位 0–12），不要改順序。
// 和 ../topics.ts 的 7 類 domain 是不同的分法：星系用這份更細的。
export const GALAXY_TOPICS = [
  '認知健腦', '運動舞蹈', '音樂歌唱', '美術手作', '數位科技', '醫療保健', '飲食料理',
  '法律安全', '心靈人際', '文化旅遊', '退休志工', '性別平等', '其他',
] as const

export type GalaxyTopicName = (typeof GALAXY_TOPICS)[number]
export const OTHER_TOPIC = GALAXY_TOPICS.length - 1

/** 星系裡的一門課（同課名合併後的一筆） */
export interface GalaxyCourse {
  name: string
  /** 主題索引 0–12，對應 GALAXY_TOPICS（星系圖用的關鍵字分法） */
  topic: number
  /** 網站的 10 類主題（courses.json 的 domain，沒分到是「其他」）：/galaxy 的樹狀圖用這個，跟「依興趣找課」一致 */
  domain: string
  /** 子議題（舞蹈律動…），沒分到是「其他」 */
  subtopic: string
  /** 堂數 */
  sessions: number
  districts: string[]
  /** 上課星期，例如 "一三五" */
  weekdays: string
  /** 例如 ["上午"] */
  timeSlots: string[]
  /** 一堂幾分鐘；不知道是 null */
  minutes: number | null
}
