// 語音找課第一步：把長輩說的一句話（語音轉成的文字）解析成「意圖」，也就是網站看得懂的條件。
// 這裡只用規則（關鍵字＋同義詞），0 秒、離線、結果固定；規則認不出來的部分放在 rest，之後交給 LLM。
import type { Slot, StatusFilter } from '../courseLogic'

export interface Intent {
  /** 大類主題，例如「健康運動」（對應網址 topic=） */
  topic: string[]
  /** 具體活動，例如「跳舞」「書法」，拿去搜課名（對應網址 q=）。很多課沒有分類主題，搜課名比較準 */
  keyword: string[]
  weekday: string[]
  slot: Slot[]
  status: StatusFilter[]
  /** 說到的行政區，例如「東區」 */
  district: string | null
  /** 說了「附近」「我住…」：要看這區＋相鄰區，不只這一區 */
  near: boolean
}

export interface ParseResult {
  intent: Intent
  /** 認出來的詞，給畫面複誦用（「你是說：禮拜三、早上、運動，對嗎？」） */
  heard: string[]
  /** 拿掉認得的詞和贅字後還剩下的字；不是空的，代表可能有規則沒聽懂的意思 */
  rest: string
}

export const DISTRICTS = [
  '七股區', '下營區', '中西區', '仁德區', '佳里區', '六甲區', '北區', '北門區', '南化區', '南區', '善化區', '大內區',
  '學甲區', '安南區', '安定區', '安平區', '官田區', '將軍區', '山上區', '左鎮區', '後壁區', '新化區', '新市區', '新營區',
  '東區', '東山區', '柳營區', '楠西區', '歸仁區', '永康區', '玉井區', '白河區', '西港區', '關廟區', '鹽水區', '麻豆區', '龍崎區',
]

/** 講法很廣的詞 → 主題 */
const TOPIC_WORDS: Record<string, string[]> = {
  數位科技: ['數位', '科技', '手機', '電腦', '平板', '上網', '網路', '3c', 'line', 'ai', '智慧型'],
  健康運動: ['運動', '健身', '體適能', '動一動', '健康', '養生', '肌力', '伸展', '復健'],
  藝術手作: ['藝術', '手作', '手工', '美術', '做東西'],
  音樂表演: ['音樂', '樂器', '表演', '戲劇'],
  語言文化: ['語言', '文化', '外語', '歷史'],
  生活財務: ['理財', '財務', '金錢', '投資'],
  社區志工: ['志工', '社區服務', '當義工', '義工'],
}

/** 很具體的活動 → 拿去搜課名。左邊是會聽到的講法，右邊是課名裡常見的字 */
const KEYWORDS: [string[], string][] = [
  [['跳舞', '舞蹈', '土風舞', '排舞', '國標舞'], '舞'],
  [['太極拳', '太極'], '太極'],
  [['瑜珈', '瑜伽'], '瑜'],
  [['氣功'], '氣功'],
  [['唱歌', '歌唱', '卡拉ok', '合唱'], '歌'],
  [['書法', '寫毛筆'], '書法'],
  [['畫畫', '繪畫', '水彩', '彩繪'], '畫'],
  [['烏克麗麗'], '烏克麗麗'],
  [['二胡'], '二胡'],
  [['口琴'], '口琴'],
  [['料理', '煮菜', '烹飪', '做菜'], '料理'],
  [['園藝', '種花', '種菜'], '園藝'],
  [['英文', '英語'], '英'],
  [['日文', '日語'], '日語'],
  [['台語', '臺語'], '台語'],
  [['防詐', '詐騙'], '詐'],
  [['拼布'], '拼布'],
  [['編織'], '編織'],
]

const DAY = '[一二三四五六日天]'
const PREFIX = '(?:星期|禮拜|拜|週|周)'
const dayOf = (ch: string) => (ch === '天' ? '日' : ch)
const ORDER = ['一', '二', '三', '四', '五', '六', '日']

const SLOT_WORDS: [string[], Slot[]][] = [
  [['白天'], ['morning', 'afternoon']],
  [['早上', '上午', '早餐後'], ['morning']],
  [['下午', '午後'], ['afternoon']],
  [['晚上', '晚間', '夜間', '傍晚'], ['evening']],
]

const STATUS_WORDS: [string[], StatusFilter][] = [
  [['這禮拜', '這星期', '這週', '這周', '本週'], 'week'],
  [['快開始', '還沒開始', '新開', '即將開', '要開'], 'upcoming'],
  [['正在上', '現在有上', '進行中'], 'ongoing'],
]

const NEAR_WORDS = ['附近', '離我近', '近一點', '不要太遠', '我家', '我住']

/** 聽懂與否都無所謂的字，從 rest 拿掉 */
const FILLERS = [
  '我想要', '我想', '我要', '想要', '想找', '幫我', '請問', '請', '有沒有', '有什麼', '有哪些', '哪裡有', '找', '一下',
  '課程', '的課', '上課', '課', '學', '去', '在', '有', '的', '嗎', '呢', '啊', '喔', '啦', '耶', '那個', '可以', '台南', '臺南',
  '和', '跟', '或', '還有', '我', '你好', '好',
]

const uniq = <T,>(xs: T[]) => [...new Set(xs)]
/** 不同講法同一區：「永康」「永康區」都算；但「東」「北」單字太短，必須說「東區」 */
const districtNames = DISTRICTS.flatMap((d) => {
  const bare = d.slice(0, -1)
  return bare.length >= 2 ? [[d, d], [bare, d]] : [[d, d]]
}).sort((a, b) => b[0].length - a[0].length) // 先比長的，避免「北區」吃掉「北門區」

export function parseIntent(raw: string): ParseResult {
  // 統一寫法：小寫、臺→台、全形空白和標點拿掉
  let text = raw.toLowerCase().replaceAll('臺', '台').replace(/[\s，。、？！,.?!~～]/g, '')
  const intent: Intent = { topic: [], keyword: [], weekday: [], slot: [], status: [], district: null, near: false }
  const heard: string[] = []
  const take = (word: string) => { text = text.replace(word, ' ') } // 認過的詞換成空白，避免重複認、也算出 rest

  // 狀態要先認：「這禮拜」裡有「禮拜」，留到星期再認會被當成星期
  for (const [words, s] of STATUS_WORDS) for (const w of words) {
    if (text.includes(w)) { intent.status.push(s); heard.push(w); take(w) }
  }

  // 星期：範圍（禮拜一到禮拜五）、連寫（禮拜一三五）、週末、平日
  const range = new RegExp(`${PREFIX}(${DAY})(?:到|至|-)${PREFIX}?(${DAY})`)
  const r = text.match(range)
  if (r) {
    const a = ORDER.indexOf(dayOf(r[1])), b = ORDER.indexOf(dayOf(r[2]))
    if (a <= b) intent.weekday.push(...ORDER.slice(a, b + 1))
    heard.push(r[0]); take(r[0])
  }
  for (const m of text.matchAll(new RegExp(`${PREFIX}(${DAY}+)`, 'g'))) {
    intent.weekday.push(...[...m[1]].map(dayOf)); heard.push(m[0])
  }
  text = text.replace(new RegExp(`${PREFIX}${DAY}+`, 'g'), ' ')
  for (const [w, days] of [['週末', ['六', '日']], ['周末', ['六', '日']], ['假日', ['六', '日']], ['平日', ORDER.slice(0, 5)]] as const) {
    if (text.includes(w)) { intent.weekday.push(...days); heard.push(w); take(w) }
  }

  for (const [words, slots] of SLOT_WORDS) for (const w of words) {
    if (text.includes(w)) { intent.slot.push(...slots); heard.push(w); take(w) }
  }

  for (const w of NEAR_WORDS) if (text.includes(w)) { intent.near = true; heard.push(w); take(w) }

  for (const [name, d] of districtNames) {
    if (text.includes(name)) { intent.district ??= d; heard.push(name); take(name) }
  }

  // 具體活動先認（「跳舞」不要被當成別的），再認大類主題
  for (const [words, kw] of KEYWORDS) for (const w of words) {
    if (text.includes(w)) { intent.keyword.push(kw); heard.push(w); take(w) }
  }
  for (const [topic, words] of Object.entries(TOPIC_WORDS)) for (const w of words) {
    if (text.includes(w)) { intent.topic.push(topic); heard.push(w); take(w) }
  }

  for (const f of [...FILLERS].sort((a, b) => b.length - a.length)) text = text.replaceAll(f, ' ')

  intent.topic = uniq(intent.topic)
  intent.keyword = uniq(intent.keyword)
  intent.weekday = ORDER.filter((d) => intent.weekday.includes(d))
  intent.slot = uniq(intent.slot)
  intent.status = uniq(intent.status)
  return { intent, heard: uniq(heard), rest: text.replace(/\s+/g, ' ').trim() }
}

/** 還缺什麼、該反問什麼。什麼都沒認出來時先問想學什麼；說了「附近」卻沒說哪區，問住哪 */
export function missing(i: Intent): 'what' | 'where' | null {
  if (!i.topic.length && !i.keyword.length && !i.district) return 'what'
  if (i.near && !i.district) return 'where'
  return null
}
