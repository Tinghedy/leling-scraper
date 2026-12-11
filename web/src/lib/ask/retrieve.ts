// 問問這堂課：RAG 的「找」。從同一間中心的貼文裡，挑出跟這門課最有關的幾篇。
// 不用向量、不用模型，在手機上直接算（0 秒、不花額度）：
//   1. 這門課本身就是從某篇貼文抓的 → 那篇一定放第一
//   2. 課名的字（兩字一組）在貼文裡出現越多越相關
//   3. 問題裡的字也有出現（例如問「費用」，貼文寫「費用」）加一點分
//   4. 發文日期接近開課日期的加一點分（同名的課每期都開，找這一期的）
import type { Course } from '../courseLogic'

export interface Post {
  /** 中心 */ c: string
  /** 發文日期 YYYY-MM-DD */ d: string
  /** 內文（已去識別化） */ t: string
  /** 貼文網址 */ u: string
}

export interface Found { date: string; text: string; url: string; score: number }

const TOP = 3
const SNIPPET = 700 // 每篇最多給 Gemini 幾個字；長的課表貼文切課名附近那段
const MIN_NAME = 0.5 // 課名的字組至少一半出現在貼文裡，才算在講這門課（給錯貼文 Gemini 會答錯課）

/** 只留中文、英文、數字，拿掉符號（『』～ 等課名常見裝飾） */
const clean = (s: string) => s.replace(/[^\p{Script=Han}\p{L}\p{N}]/gu, '')

/** 兩字一組：「太極拳班」→ 太極、極拳、拳班 */
export function bigrams(s: string): string[] {
  const t = clean(s)
  if (t.length < 2) return t ? [t] : []
  const out = new Set<string>()
  for (let i = 0; i < t.length - 1; i++) out.add(t.slice(i, i + 2))
  return [...out]
}

// 問句裡常見、但對找貼文沒幫助的字組
const Q_STOP = new Set(bigrams('這堂課這門課請問要不要可以嗎什麼怎麼有沒有還有多少是不是我想').concat(['課程', '上課']))

const days = (d: string) => Date.parse(d) / 86_400_000

/** 相關分數；0＝不是在講這門課 */
export function score(p: Post, c: Course, nameGrams: string[], qGrams: string[]): number {
  const body = clean(p.t)
  const ratio = nameGrams.length ? nameGrams.filter((g) => body.includes(g)).length / nameGrams.length : 0
  const source = c.source_urls.includes(p.u)
  if (!source && ratio < MIN_NAME) return 0
  let s = (source ? 100 : 0) + ratio * 10 // 課名全中＝10 分
  s += Math.min(qGrams.filter((g) => body.includes(g)).length, 3)
  if (c.dates.length) {
    // 開課前 4 個月到最後一堂之間發的文：這一期的公告、花絮
    const d = days(p.d)
    if (d >= days(c.dates[0]) - 120 && d <= days(c.dates[c.dates.length - 1]) + 7) s += 2
  }
  return s
}

/** 長貼文（整個月的課表）切出課名附近那段；找不到課名就取開頭 */
export function snippet(text: string, name: string): string {
  if (text.length <= SNIPPET) return text
  const key = bigrams(name).find((g) => text.includes(g))
  const at = key ? text.indexOf(key) : 0
  const start = Math.max(0, Math.min(at - 200, text.length - SNIPPET))
  return (start > 0 ? '…' : '') + text.slice(start, start + SNIPPET) + (start + SNIPPET < text.length ? '…' : '')
}

/** 找出跟這門課最有關的貼文（最多 3 篇，分數高的在前） */
export function retrieve(posts: Post[], c: Course, question: string): Found[] {
  const name = c.course_name ?? ''
  const nameGrams = bigrams(name)
  const qGrams = bigrams(question).filter((g) => !Q_STOP.has(g) && !nameGrams.includes(g))
  return posts
    .filter((p) => p.c === c.center)
    .map((p) => ({ p, s: score(p, c, nameGrams, qGrams) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s || b.p.d.localeCompare(a.p.d))
    .slice(0, TOP)
    .map(({ p, s }) => ({ date: p.d, text: snippet(p.t, name), url: p.u, score: s }))
}

let cache: Promise<Post[]> | null = null
/** 貼文第一次有人問的時候才下載（約 700 KB），不拖慢首頁 */
export function loadPosts(): Promise<Post[]> {
  cache ??= fetch('/data/posts.json').then((r) => {
    if (!r.ok) throw new Error(`posts.json ${r.status}`)
    return r.json() as Promise<Post[]>
  })
  cache.catch(() => { cache = null }) // 失敗了下次再試
  return cache
}
