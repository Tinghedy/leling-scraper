// 台語朗讀：把要唸的話送到 Supabase 的 speak-taigi（後面是雅婷 TTS），拿回 WAV 播放。
// 在 .env.local 設 VITE_TAIGI_TTS=1 才會用；沒設、或任何一步失敗，就回 false，讓呼叫的人退回瀏覽器內建的國語朗讀。

const URL_ = import.meta.env.VITE_SUPABASE_URL as string | undefined
const ANON = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined
export const TAIGI_ON = import.meta.env.VITE_TAIGI_TTS === '1' && !!URL_ && !!ANON

const TIMEOUT = 6000 // 合成通常 1–2 秒；太久就改國語，不讓長輩乾等
// 同一句話（反問、確認）常重複唸，合成過的留著，省錢也省時間
const cache = new Map<string, string>()

async function fetchAudio(text: string, signal: AbortSignal): Promise<string> {
  const hit = cache.get(text)
  if (hit) return hit
  const res = await fetch(`${URL_}/functions/v1/speak-taigi`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ANON}` },
    body: JSON.stringify({ text }),
    signal: AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT)]),
  })
  if (!res.ok || !res.headers.get('Content-Type')?.startsWith('audio/')) throw new Error(`speak-taigi ${res.status}`)
  const url = URL.createObjectURL(await res.blob())
  cache.set(text, url)
  return url
}

/** 用台語唸出來，唸完才 resolve(true)；沒開、失敗、或瀏覽器擋播放就 resolve(false)。被中止也算唸完（true） */
export async function speakTaigi(text: string, signal: AbortSignal): Promise<boolean> {
  if (!TAIGI_ON) return false
  let src: string
  try { src = await fetchAudio(text, signal) } catch { return signal.aborted }
  if (signal.aborted) return true
  const audio = new Audio(src)
  return new Promise((resolve) => {
    let done = false
    const finish = (ok: boolean) => { if (!done) { done = true; resolve(ok) } }
    audio.onended = () => finish(true)
    audio.onerror = () => finish(false)
    signal.addEventListener('abort', () => { audio.pause(); finish(true) }, { once: true })
    // iPhone 的 Safari 有時不讓「等網路回來之後」才播放 → 退回國語
    audio.play().catch(() => finish(false))
  })
}
