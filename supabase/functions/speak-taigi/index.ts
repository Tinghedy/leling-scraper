// 唸給長輩聽（台語）：把一段文字送去 Gemini 語音合成，回傳 WAV。用和 parse-intent 同一把金鑰（secret GEMINI_API_KEY）。
// 輸入：POST { text: "這堂課在星期三早上九點", voice?: "Sulafat", style?: "…" }
// 輸出：audio/wav（24kHz 單聲道）；失敗時回 JSON { error }，前端就退回瀏覽器內建的國語朗讀
//
// 注意：Gemini 語音的語言表只有國語（Chinese Hant）和粵語，沒有台語；這裡用 style 請它用台語念，
// 唸出來是不是真的台語要實際聽。要調整不用改程式，在 Supabase secret 設：
//   TTS_MODELS（逗號分開，依序試）、TTS_VOICE（聲音名）、TTS_STYLE（唸法說明）
// 文件：https://aistudio.google.com/docs/speech-generation（Interactions API，不是 generateContent）

const MODELS = (Deno.env.get('TTS_MODELS') ?? 'gemini-3.8-flash-lite-tts,gemini-3.8-flash-tts')
  .split(',').map((m) => m.trim()).filter(Boolean)
const VOICE = Deno.env.get('TTS_VOICE') ?? 'Sulafat' // Warm：溫暖、不尖
const STYLE = Deno.env.get('TTS_STYLE')
  ?? '用台灣台語（閩南語、河洛話）唸，像台南在地的阿姨跟長輩講話，親切溫和、慢慢講、咬字清楚'
const MAX_LEN = 300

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

  let body: { text?: unknown; voice?: unknown; style?: unknown }
  try { body = await req.json() } catch { return json({ error: 'bad json' }, 400) }
  const text = typeof body.text === 'string' ? body.text.trim() : ''
  if (!text) return json({ error: 'text required' }, 400)
  if (text.length > MAX_LEN) return json({ error: 'too long' }, 413)
  // 試聲音、試唸法用（scripts/test_taigi_tts.mjs）；只接受簡單的字，不讓人塞奇怪的東西
  const voice = typeof body.voice === 'string' && /^[A-Za-z]{2,20}$/.test(body.voice) ? body.voice : VOICE
  const style = typeof body.style === 'string' && body.style.trim() ? body.style.slice(0, 200) : STYLE

  const key = Deno.env.get('GEMINI_API_KEY')
  if (!key) return json({ error: 'server not configured' }, 500)

  const deadline = Date.now() + 15000 // 長輩等不了太久
  let last = ''
  for (const model of MODELS) {
    const left = deadline - Date.now()
    if (left < 1000) break
    let res: Response
    try {
      res = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({
          model,
          input: [{
            type: 'user_input',
            content: [{ type: 'text', text, annotations: [{ type: 'speech_metadata', style }] }],
          }],
          response_format: { type: 'audio' },
          generation_config: { speech_config: [{ voice }] },
        }),
        signal: AbortSignal.timeout(left),
      })
    } catch {
      return json({ error: 'timeout' }, 504)
    }
    if (!res.ok) {
      last = `${model} ${res.status} ${(await res.text()).slice(0, 300)}`
      console.error('gemini tts', last)
      if (res.status === 429 || res.status === 404) continue // 額度用完或模型不存在：換下一個
      return json({ error: 'upstream', status: res.status }, 502)
    }
    const data = await res.json()
    const audio = findAudio(data)
    if (!audio) {
      console.error('gemini tts no audio', JSON.stringify(data).slice(0, 500))
      return json({ error: 'bad upstream output' }, 502)
    }
    let bytes = Uint8Array.from(atob(audio.data), (c) => c.charCodeAt(0))
    // 預設回 WAV（有 RIFF 檔頭）；如果是沒檔頭的 PCM（audio/l16），自己補檔頭
    if (!isWav(bytes)) bytes = wav(bytes, rateOf(audio.mime) ?? 24000)
    return new Response(bytes, {
      headers: { ...CORS, 'Content-Type': 'audio/wav', 'Cache-Control': 'public, max-age=86400' },
    })
  }
  return json({ error: 'upstream', detail: last.slice(0, 120) }, 502)
})

type Audio = { data: string; mime?: string }

/** 回應裡找音檔：steps[] 裡 type=model_output 的 content[] 裡 type=audio 的 data（取最後一段） */
function findAudio(data: unknown): Audio | null {
  const steps = (data as { steps?: unknown[] })?.steps ?? []
  let found: Audio | null = null
  for (const s of steps as { type?: string; content?: { type?: string; data?: string; mime_type?: string }[] }[]) {
    if (s?.type !== 'model_output') continue
    for (const c of s.content ?? []) if (c?.type === 'audio' && c.data) found = { data: c.data, mime: c.mime_type }
  }
  return found
}

const isWav = (b: Uint8Array) => b.length > 12 && String.fromCharCode(...b.slice(0, 4)) === 'RIFF'
const rateOf = (mime?: string) => Number(mime?.match(/rate=(\d+)/)?.[1]) || null

/** 16-bit 單聲道 PCM 補上 WAV 檔頭 */
function wav(pcm: Uint8Array, rate: number): Uint8Array {
  const out = new Uint8Array(44 + pcm.length)
  const v = new DataView(out.buffer)
  const str = (o: number, s: string) => [...s].forEach((ch, i) => v.setUint8(o + i, ch.charCodeAt(0)))
  str(0, 'RIFF'); v.setUint32(4, 36 + pcm.length, true); str(8, 'WAVE')
  str(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true)
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true)
  str(36, 'data'); v.setUint32(40, pcm.length, true)
  out.set(pcm, 44)
  return out
}
