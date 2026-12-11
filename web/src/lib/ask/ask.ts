// 問問這堂課：找貼文（retrieve.ts）→ 交給 Gemini 根據貼文回答（Supabase 函式 ask-course）。
import { type Course, sessionsText, SLOTS } from '../courseLogic'
import { type Found, loadPosts, type Post, retrieve } from './retrieve'

export interface Answer {
  answer: string
  /** 資料裡有答案；false＝Gemini 說找不到，畫面請長輩打電話問 */
  found: boolean
  /** 回答用到的貼文（給長輩點開看原文） */
  sources: { date: string; url: string }[]
}

const URL_ = import.meta.env.VITE_SUPABASE_URL as string | undefined
const ANON = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

/** 長輩常問的，當按鈕直接點 */
export const EXAMPLES = ['要錢嗎？', '還有名額嗎？', '要帶什麼東西？', '上課在做什麼？']

/** 課程資料寫成幾行字，跟貼文一起給 Gemini（問「幾點上課」用課程資料就答得出來） */
export function facts(c: Course): string {
  const lines = [
    c.weekday.length && `星期：週${c.weekday.join('、')}`,
    c.start_time && `時間：${c.start_time}${c.end_time ? `–${c.end_time}` : ''}${c.time_slot ? `（${SLOTS[c.time_slot]}）` : ''}`,
    c.dates.length && `日期：${sessionsText(c)}，${c.dates.join('、')}`,
    c.venue && `地點：${c.venue}`,
    c.domain && `主題：${c.domain}`,
  ]
  return lines.filter(Boolean).join('\n')
}

type Fetch = typeof fetch

export async function askCourse(c: Course, question: string, opts: { posts?: Post[]; fetch?: Fetch } = {}): Promise<Answer> {
  if (!URL_ || !ANON) throw new Error('沒設定 VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY')
  const found: Found[] = retrieve(opts.posts ?? (await loadPosts()), c, question)
  const res = await (opts.fetch ?? fetch)(`${URL_}/functions/v1/ask-course`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ANON}` },
    body: JSON.stringify({
      question,
      course: { name: c.course_name ?? '', center: c.center, facts: facts(c) },
      posts: found.map((f) => ({ date: f.date, text: f.text })),
    }),
    signal: AbortSignal.timeout(15000),
  })
  if (!res.ok) throw new Error(`ask-course ${res.status}`)
  const r = (await res.json()) as { answer: string; found: boolean; used: number[] }
  return {
    answer: r.answer.trim(),
    found: r.found,
    sources: r.used.map((n) => found[n - 1]).filter(Boolean).map((f) => ({ date: f.date, url: f.url })),
  }
}
