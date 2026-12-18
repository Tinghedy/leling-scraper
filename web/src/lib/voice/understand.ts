// 語音找課第二步：把一句話「聽懂」。
// 順序：規則先試（0 秒）→ 規則聽不懂才問 Gemini（約 2 秒）→ Gemini 失敗就退回規則的結果，不讓長輩卡住。
import type { Course } from '../courseLogic'
import { type Intent, missing, parseIntent } from './intent'

export interface Understood {
  intent: Intent
  /** 要反問的話；null＝可以直接找課 */
  ask: string | null
  /** 誰聽懂的：rules（規則）、llm（Gemini）、fallback（Gemini 失敗，用規則的結果） */
  source: 'rules' | 'llm' | 'fallback'
}

/** 規則反問的固定說法（Gemini 失敗時用） */
const ASK: Record<'what' | 'where', string> = {
  what: '您想學哪一類的課呢？運動、唱歌、手作，還是學手機？',
  where: '您住在哪一區呢？',
}

const URL_ = import.meta.env.VITE_SUPABASE_URL as string | undefined
const ANON = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined
const TIMEOUT = 9000 // 文字通常 2 秒內回來；超過就退回規則，不讓長輩久等

type Fetch = typeof fetch

type LlmReply = { intent: Intent; ask: string | null; heard: string }

/** 呼叫 parse-intent；任何錯誤都丟出，讓呼叫的人退回規則或請長輩再說一次 */
async function callFn(body: object, f: Fetch, timeout: number): Promise<LlmReply> {
  if (!URL_ || !ANON) throw new Error('沒設定 VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY')
  const res = await f(`${URL_}/functions/v1/parse-intent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ANON}` },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeout),
  })
  if (!res.ok) throw new Error(`parse-intent ${res.status}`)
  const { ask, heard, ...intent } = (await res.json()) as Intent & { ask: string; heard?: string }
  return { intent, ask: ask?.trim() || null, heard: heard?.trim() ?? '' }
}

/** 問 Gemini（文字） */
export const askLlm = (text: string, f: Fetch = fetch) => callFn({ text }, f, TIMEOUT)

/** 聽錄音：Gemini 一次做完「轉成文字」和「聽懂」。prev＝回答反問時，之前說過的話。
 *  聽不清楚（heard 是空的）或失敗都丟出，畫面請長輩再說一次或改打字 */
export async function understandAudio(wavBase64: string, prev = '', f: Fetch = fetch): Promise<Understood & { heard: string }> {
  const r = await callFn({ audio: wavBase64, context: prev }, f, 15000) // 錄音比文字慢（約 3 秒），多等一點
  if (!r.heard) throw new Error('聽不清楚')
  return { intent: r.intent, ask: r.ask, source: 'llm', heard: r.heard }
}

export async function understand(text: string, f: Fetch = fetch): Promise<Understood> {
  const r = parseIntent(text)
  const need = missing(r.intent)
  // 整句都聽懂、也不缺資訊 → 不用問 Gemini
  if (!r.rest && !need) return { intent: r.intent, ask: null, source: 'rules' }
  try {
    const { intent, ask } = await askLlm(text, f)
    return { intent, ask, source: 'llm' }
  } catch {
    return { intent: r.intent, ask: need ? ASK[need] : null, source: 'fallback' }
  }
}

/** 多個搜尋字是「或」：課名有任何一個字就算（「太極、瑜、伸展」任一門都可以） */
export function matchesAnyKeyword(c: Course, keywords: string[]): boolean {
  if (!keywords.length) return true
  const name = (c.course_name ?? '').replaceAll('臺', '台')
  return keywords.some((k) => name.includes(k))
}
