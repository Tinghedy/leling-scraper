// 課程星系 13 個主題的顏色，索引對應 GALAXY_TOPICS。之後換成 Figma 的配色只改這個檔。
// 星系上一定有文字標籤，顏色只是輔助，不靠顏色區分主題。
export const TOPIC_COLORS: string[] = [
  '#7B6CC4', // 認知健腦
  '#E07A3F', // 運動舞蹈
  '#D4558C', // 音樂歌唱
  '#C9A227', // 美術手作
  '#3A86C8', // 數位科技
  '#3FA37A', // 醫療保健
  '#B5653A', // 飲食料理
  '#5C6F82', // 法律安全
  '#E2879E', // 心靈人際
  '#2E9AA6', // 文化旅遊
  '#7E9A3A', // 退休志工
  '#A45EB0', // 性別平等
  '#9A938A', // 其他
]

export const topicColor = (topic: number): string => TOPIC_COLORS[topic] ?? TOPIC_COLORS[TOPIC_COLORS.length - 1]
