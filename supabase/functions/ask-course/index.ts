// 問問這堂課：RAG 的「答」。前端已經找好最相關的幾篇貼文（web/src/lib/ask/retrieve.ts），
// 這裡請 Gemini 只根據「課程資料＋這幾篇貼文」回答長輩的問題；資料裡沒有就老實說，不准編。
// 金鑰放在 Supabase secret（GEMINI_API_KEY），不會出現在前端。
// 輸入：POST { question, course: { name, center, facts }, posts: [{ date, text }] }
// 輸出：{ answer, found, used }  found＝資料裡有答案；used＝用到第幾篇貼文（從 1 開始）

const MODELS = (Deno.env.get('GEMINI_MODELS') ?? 'gemini-3.5-flash-lite,gemini-3.1-flash-lite')
  .split(',').map((m) => m.trim()).filter(Boolean)
const MAX_Q = 120
const MAX_FACTS = 400
const MAX_POST = 900
const MAX_POSTS = 3

const SCHEMA = {
  type: 'object',
  properties: {
    answer: { type: 'string' },
    found: { type: 'boolean' },
    used: { type: 'array', items: { type: 'integer' } },
  },
  required: ['answer', 'found', 'used'],
}

const PROMPT = `你在幫台南的長輩回答「某一門樂齡課程」的問題。根據下面給的【課程資料】和【貼文】回答。

怎麼回答：
- 先仔細讀每一篇貼文。貼文裡有相關的描述就要用，可以用自己的話整理（例如貼文寫「在練習場體驗滾球」，問「上課在做什麼」就答「會打法式滾球」）。這種情況 found 是 true。
- 貼文是以前某一期或活動花絮時，照樣可以用，但要說「之前的貼文說…」，讓長輩知道可能有變。
- 資料裡完全沒提到的，不要猜、不要用一般常識補（例如沒寫費用，不能說「通常免費」）。這時 found 給 false，answer 說「貼文和課表裡沒有寫到這個，建議直接打電話問{中心}。」
- 問題是時間、日期、地點，就看【課程資料】回答。

例子：
- 問「要錢嗎」，貼文寫「免費開課」→ found true，「貼文寫這門課是免費的。」
- 問「要錢嗎」，貼文只有上課照片描述 → found false。
- 問「上課在做什麼」，貼文寫「第一堂帶大家認識文字之美」→ found true，「之前的貼文說，第一堂會帶大家認識文字之美。」

格式：
- 口語、簡短（最多三句、80 字內），稱呼用「您」，不要猜性別或年紀。
- 不要提到講師或任何人的名字。
- used：回答時用到第幾篇貼文（從 1 開始）；只用課程資料就給空陣列。
- 只輸出 JSON。`

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max).trim() : '')

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return json({ error: 'method' }, 405)

  let body: { question?: unknown; course?: { name?: unknown; center?: unknown; facts?: unknown }; posts?: unknown }
  try { body = await req.json() } catch { return json({ error: 'bad json' }, 400) }

  const question = str(body.question, MAX_Q)
  if (!question) return json({ error: 'question required' }, 400)
  const name = str(body.course?.name, 80)
  const center = str(body.course?.center, 40) || '開課的樂齡中心'
  const facts = str(body.course?.facts, MAX_FACTS)
  const posts = (Array.isArray(body.posts) ? body.posts : []).slice(0, MAX_POSTS)
    .map((p: { date?: unknown; text?: unknown }) => ({ date: str(p?.date, 10), text: str(p?.text, MAX_POST) }))
    .filter((p) => p.text)

  const material = [
    `【課程資料】\n課名：${name}\n中心：${center}\n${facts}`,
    posts.length
      ? posts.map((p, i) => `【貼文 ${i + 1}】（${p.date} 發的）\n${p.text}`).join('\n\n')
      : '【貼文】沒有找到這門課的貼文。',
    `【長輩的問題】${question}`,
  ].join('\n\n')

  const key = Deno.env.get('GEMINI_API_KEY')
  if (!key) return json({ error: 'server not configured' }, 500)

  const deadline = Date.now() + 12000
  let res: Response | null = null
  for (const model of MODELS) {
    const left = deadline - Date.now()
    if (left < 1000) break
    try {
      res = await callGemini(model, key, PROMPT.replaceAll('{中心}', center), material, left)
    } catch {
      return json({ error: 'timeout' }, 504)
    }
    if (res.status !== 429 && res.status !== 404) break
    console.error('gemini', model, res.status, '換下一個模型')
  }
  if (!res) return json({ error: 'timeout' }, 504)
  if (!res.ok) {
    console.error('gemini', res.status, await res.text())
    return json({ error: 'upstream', status: res.status }, 502)
  }
  const data = await res.json()
  try {
    const out = JSON.parse(data?.candidates?.[0]?.content?.parts?.[0]?.text)
    const used = (Array.isArray(out.used) ? out.used : [])
      .filter((n: unknown) => Number.isInteger(n) && (n as number) >= 1 && (n as number) <= posts.length)
    return json({ answer: String(out.answer ?? ''), found: !!out.found, used })
  } catch {
    console.error('bad model output', JSON.stringify(data).slice(0, 2000))
    return json({ error: 'bad model output' }, 502)
  }
})

function callGemini(model: string, key: string, system: string, text: string, timeout: number): Promise<Response> {
  return fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: 'user', parts: [{ text }] }],
      generationConfig: {
        responseMimeType: 'application/json', responseSchema: SCHEMA, temperature: 0,
        thinkingConfig: { thinkingLevel: 'MINIMAL' },
      },
    }),
    signal: AbortSignal.timeout(timeout),
  })
}
