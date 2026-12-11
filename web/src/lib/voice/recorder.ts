// 自己錄音（不靠瀏覽器的語音辨識）：iPhone 的語音辨識常被系統擋（service-not-allowed），改成錄音交給 Gemini 聽。
// 錄成 16kHz 單聲道 WAV（Gemini 一定收的格式；各瀏覽器 MediaRecorder 錄出來的格式不一，不一定收）。
// 講完安靜一下就自動停；也可以按一下提早結束。

export const canRecord = () => typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia

const RATE = 16000
const SILENCE_MS = 1500 // 講過話之後安靜這麼久就停
const NO_SPEECH_MS = 6000 // 一直都沒講話就停
const MAX_MS = 15000
const LOUD = 0.02 // 音量超過這個算「有在講話」（RMS）

export interface Recording { stop: () => void; cancel: () => void; done: Promise<string | null> }

/** 開始錄音。onLevel：0–1 的音量，給畫面畫「有在聽」的條。done：base64 的 WAV；沒講話或取消是 null */
export async function record(onLevel: (v: number) => void): Promise<Recording> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
  const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
  const ctx = new Ctx()
  await ctx.resume() // iPhone：要在按鈕事件裡 resume 才會有聲音
  const src = ctx.createMediaStreamSource(stream)
  // ScriptProcessor 雖然舊，但每個瀏覽器都能用；AudioWorklet 要另外載一個檔
  const proc = ctx.createScriptProcessor(4096, 1, 1)
  const chunks: Float32Array[] = []
  const t0 = performance.now()
  let spoke = false, lastLoud = t0, finished = false
  let resolve!: (v: string | null) => void
  const done = new Promise<string | null>((r) => { resolve = r })

  const finish = (keep: boolean) => {
    if (finished) return
    finished = true
    proc.disconnect(); src.disconnect()
    stream.getTracks().forEach((t) => t.stop())
    ctx.close()
    onLevel(0)
    resolve(keep && spoke ? toWavBase64(downsample(concat(chunks), ctx.sampleRate)) : null)
  }

  proc.onaudioprocess = (e) => {
    const data = new Float32Array(e.inputBuffer.getChannelData(0))
    chunks.push(data)
    let sum = 0
    for (const x of data) sum += x * x
    const rms = Math.sqrt(sum / data.length)
    onLevel(Math.min(1, rms * 4)) // 一般講話約 0.05–0.2，放大到 0.2–0.8，音量條才有高有低
    const now = performance.now()
    if (rms > LOUD) { spoke = true; lastLoud = now }
    if ((spoke && now - lastLoud > SILENCE_MS) || (!spoke && now - t0 > NO_SPEECH_MS) || now - t0 > MAX_MS) finish(true)
  }
  src.connect(proc)
  proc.connect(ctx.destination) // 有些瀏覽器要接到輸出才會跑 onaudioprocess（輸出是靜音的）
  return { stop: () => finish(true), cancel: () => finish(false), done }
}

function concat(chunks: Float32Array[]): Float32Array {
  const out = new Float32Array(chunks.reduce((n, c) => n + c.length, 0))
  let i = 0
  for (const c of chunks) { out.set(c, i); i += c.length }
  return out
}

/** 48kHz（手機常見）→ 16kHz：每段取平均，夠用了 */
export function downsample(input: Float32Array, from: number, to = RATE): Float32Array {
  if (from === to) return input
  const ratio = from / to
  const out = new Float32Array(Math.floor(input.length / ratio))
  for (let i = 0; i < out.length; i++) {
    const a = Math.floor(i * ratio), b = Math.min(input.length, Math.floor((i + 1) * ratio))
    let s = 0
    for (let j = a; j < b; j++) s += input[j]
    out[i] = s / Math.max(1, b - a)
  }
  return out
}

/** 16-bit PCM WAV，回傳 base64 */
export function toWavBase64(pcm: Float32Array, rate = RATE): string {
  const buf = new ArrayBuffer(44 + pcm.length * 2)
  const v = new DataView(buf)
  const str = (o: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)) }
  str(0, 'RIFF'); v.setUint32(4, 36 + pcm.length * 2, true); str(8, 'WAVE')
  str(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true)
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true)
  str(36, 'data'); v.setUint32(40, pcm.length * 2, true)
  for (let i = 0; i < pcm.length; i++) {
    const x = Math.max(-1, Math.min(1, pcm[i]))
    v.setInt16(44 + i * 2, x < 0 ? x * 0x8000 : x * 0x7fff, true)
  }
  const bytes = new Uint8Array(buf)
  let bin = ''
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(bin)
}
