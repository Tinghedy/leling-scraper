// 語音找課：規則聽不懂的句子送來這裡，請 Gemini 解析成意圖。
// 金鑰放在 Supabase secret（GEMINI_API_KEY），不會出現在前端。
// 輸入：POST { text: "我膝蓋不好想找不用跑跳的" }
//   或 POST { audio: "<base64 的 WAV>", context: "之前說過的話（回答反問時）" }：直接聽錄音，iPhone 內建語音辨識不穩時用
// 輸出：{ heard, topic, keyword, weekday, slot, status, district, near, ask }
//   格式和 web/src/lib/voice/intent.ts 的 Intent 一樣，多 ask（要反問的話）和 heard（聽到的那句話，轉成文字）

// 依序試：前一個額度用完（429）或不存在（404）就換下一個。免費方案每個模型每天有上限，兩個加起來約 1000 次。
// 要換模型：在 Supabase secret 設 GEMINI_MODELS（逗號分開），不用改程式、不用重新部署
const MODELS = (Deno.env.get('GEMINI_MODELS') ?? 'gemini-3.5-flash-lite,gemini-3.1-flash-lite')
  .split(',').map((m) => m.trim()).filter(Boolean)
const MAX_LEN = 200
const MAX_AUDIO = 1_200_000 // base64 字數上限，16kHz 單聲道 WAV 大約 25 秒

const TOPICS = ['數位科技', '健康運動', '藝術手作', '音樂表演', '語言文化', '生活財務', '社區志工']
const DISTRICTS = [
  '七股區', '下營區', '中西區', '仁德區', '佳里區', '六甲區', '北區', '北門區', '南化區', '南區', '善化區', '大內區',
  '學甲區', '安南區', '安定區', '安平區', '官田區', '將軍區', '山上區', '左鎮區', '後壁區', '新化區', '新市區', '新營區',
  '東區', '東山區', '柳營區', '楠西區', '歸仁區', '永康區', '玉井區', '白河區', '西港區', '關廟區', '鹽水區', '麻豆區', '龍崎區',
]

// 用 enum 限制答案：主題、區、星期只能從清單裡選，LLM 編不出不存在的選項
const SCHEMA = {
  type: 'object',
  properties: {
    heard: { type: 'string' },
    topic: { type: 'array', items: { type: 'string', enum: TOPICS } },
    keyword: { type: 'array', items: { type: 'string' } },
    weekday: { type: 'array', items: { type: 'string', enum: ['一', '二', '三', '四', '五', '六', '日'] } },
    slot: { type: 'array', items: { type: 'string', enum: ['morning', 'afternoon', 'evening'] } },
    status: { type: 'array', items: { type: 'string', enum: ['ongoing', 'week', 'upcoming'] } },
    district: { type: 'string', enum: ['無', ...DISTRICTS] },
    near: { type: 'boolean' },
    ask: { type: 'string' },
  },
  required: ['heard', 'topic', 'keyword', 'weekday', 'slot', 'status', 'district', 'near', 'ask'],
}

const PROMPT = `你在幫台南的長輩找樂齡學習中心的課。把長輩說的一句話（語音轉文字，可能有錯字、台灣國語、口語）轉成搜尋條件。

欄位：
- heard：長輩這次說的話，照實寫成繁體中文文字（有台語就寫成國語的意思）。輸入是文字時照抄。聽不清楚就給空字串。
- topic：大類主題，只在長輩講得很廣時用（例如「想動一動」→ 健康運動）。
- keyword：課名裡會出現的短字，1 到 3 個字，用在長輩講到具體活動時（跳舞→舞、太極拳→太極、唱歌→歌、書法→書法、畫畫→畫、瑜珈→瑜、料理→料理、英文→英、防詐騙→詐）。有 keyword 時通常不用 topic。
- weekday：星期幾。「週末」＝六、日；「平日」＝一到五。
- slot：morning 上午、afternoon 下午、evening 晚上。
- status：week＝這禮拜有課、upcoming＝快開始的、ongoing＝正在上的。沒提就留空。
- district：台南的行政區，沒提就給「無」。
- near：說了「附近」「我家」「我住」「不要太遠」就是 true。
- ask：資訊不夠、無法找課時，用一句親切、簡短、口語的話反問（例如「您想學哪一類的呢？運動、唱歌、還是手機？」）。夠找課了就給空字串。

原則：
- 間接講法要推想需求，例如「膝蓋不好、不要跑跳」→ 溫和的運動（keyword 可用 太極、瑜、伸展 其中合適的，或 topic 健康運動）；「孫子叫我學手機」→ 數位科技。
- 不確定的欄位寧可留空，不要亂猜。
- 反問時稱呼一律用「您」，不要猜性別或年紀（不要叫大姐、阿姨、叔叔）。
- 只輸出 JSON。`

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return json({ error: 'method' }, 405)

  let body: { text?: unknown; audio?: unknown; context?: unknown }
  try { body = await req.json() } catch { return json({ error: 'bad json' }, 400) }
  const { text, audio, context } = body
  // 這次要給 Gemini 的內容：文字，或錄音（＋之前說過的話）
  const parts: unknown[] = []
  if (typeof audio === 'string' && audio) {
    if (audio.length > MAX_AUDIO) return json({ error: 'too long' }, 413)
    if (typeof context === 'string' && context.trim()) {
      parts.push({ text: `長輩之前說過：「${context.slice(0, MAX_LEN)}」。下面的錄音是長輩回答你反問的話，請把兩段合起來理解。` })
    }
    parts.push({ inlineData: { mimeType: 'audio/wav', data: audio } })
  } else {
    if (typeof text !== 'string' || !text.trim()) return json({ error: 'text required' }, 400)
    if (text.length > MAX_LEN) return json({ error: 'too long' }, 413)
    parts.push({ text })
  }

  const key = Deno.env.get('GEMINI_API_KEY')
  if (!key) return json({ error: 'server not configured' }, 500)

  const deadline = Date.now() + 12000 // 長輩等不了太久；所有模型加起來最多等 12 秒
  let res: Response | null = null
  for (const model of MODELS) {
    const left = deadline - Date.now()
    if (left < 1000) break
    try {
      res = await callGemini(model, key, parts, left)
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
  const out = data?.candidates?.[0]?.content?.parts?.[0]?.text
  try {
    const intent = JSON.parse(out)
    return json({ ...intent, district: DISTRICTS.includes(intent.district) ? intent.district : null })
  } catch {
    return json({ error: 'bad model output' }, 502)
  }
})

function callGemini(model: string, key: string, parts: unknown[], timeout: number): Promise<Response> {
  return fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: PROMPT }] },
      contents: [{ role: 'user', parts }],
      generationConfig: {
        responseMimeType: 'application/json', responseSchema: SCHEMA, temperature: 0,
        thinkingConfig: { thinkingLevel: 'MINIMAL' }, // 只是把一句話轉成條件，不用多想；預設會想很久（2–6 秒）
      },
    }),
    signal: AbortSignal.timeout(timeout),
  })
}
