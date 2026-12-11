// 語音輸入（中文，台灣）。
// 兩種聽法：瀏覽器的語音辨識（Android Chrome、電腦 Chrome／Edge，邊講邊出字），或自己錄音交給 Gemini（iPhone、被系統擋的時候）。
// 兩種都不行（例如 LINE 內建瀏覽器不給麥克風）才只留打字。
import { useCallback, useEffect, useRef, useState } from 'react'
import { canRecord, record, type Recording } from './recorder'

// TypeScript 內建型別沒有這個 API，自己宣告用得到的部分
interface SRResult { isFinal: boolean; 0: { transcript: string } }
interface SREvent { resultIndex: number; results: ArrayLike<SRResult> }
interface SR {
  lang: string; interimResults: boolean; continuous: boolean; maxAlternatives: number
  start(): void; stop(): void; abort(): void
  onresult: ((e: SREvent) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
}
type SRCtor = new () => SR

const ctor = (): SRCtor | undefined => {
  const w = window as unknown as { SpeechRecognition?: SRCtor; webkitSpeechRecognition?: SRCtor }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition
}
/** 能用說的（語音辨識或錄音其中一種） */
export const canListen = () => initialMode() !== 'none'
/** 在 LINE 裡打開的（LINE 內建瀏覽器多半不給網頁用麥克風） */
export const inLine = () => typeof navigator !== 'undefined' && /\bLine\//i.test(navigator.userAgent)
/** 同一頁，但請 LINE 改用手機的瀏覽器打開（LINE 認得這個參數） */
export const externalUrl = () => {
  const u = new URL(window.location.href)
  u.searchParams.set('openExternalBrowser', '1')
  return u.toString()
}

const ua = () => (typeof navigator !== 'undefined' ? navigator.userAgent : '')
const isIOS = () => /iPhone|iPad|iPod/.test(ua())
/** iPhone 上不是 Safari（Chrome、Firefox、LINE、FB 等 App 裡開的網頁）：這些不准用語音辨識 */
const iosNotSafari = () => isIOS() && /CriOS|FxiOS|EdgiOS|Line\/|FBAN|FBAV|Instagram/.test(ua())

/** 系統不讓網頁用語音辨識（service-not-allowed）：照手機給具體的修法 */
function serviceNotAllowed(): string {
  if (iosNotSafari()) return '這個 App 裡不能用說的。請用 Safari 打開這個網頁；或點下面的打字框，按鍵盤上的麥克風說話。'
  if (isIOS()) return 'iPhone 的「聽寫」沒有打開。請到「設定」→「一般」→「鍵盤」，打開「啟用聽寫」再試一次；或點下面的打字框，按鍵盤上的麥克風說話。'
  return '這個瀏覽器不讓網頁聽聲音。請點下面的打字框，按鍵盤上的麥克風說話，或直接打字。'
}

/** 錯誤代碼 → 給長輩看的話 */
const ERRORS: Record<string, string | (() => string)> = {
  'not-allowed': '沒有拿到麥克風權限。請按網址列旁邊的「aA」或鎖頭，允許使用麥克風；或改用打字。',
  'service-not-allowed': serviceNotAllowed,
  'no-speech': '沒有聽到聲音，請再按一次，靠近手機說。',
  'audio-capture': '找不到麥克風，請改用打字。',
  network: '網路不穩，聽不到。請再試一次，或改用打字。',
}

export type ListenState = 'idle' | 'listening' | 'error'
/** speech＝瀏覽器的語音辨識（邊講邊出字）；record＝自己錄音交給 Gemini 聽；none＝都不行，只能打字 */
export type ListenMode = 'speech' | 'record' | 'none'

/** iPhone 一律錄音（Safari 的語音辨識常被系統擋）；其他先用語音辨識，被擋再換錄音 */
function initialMode(): ListenMode {
  if (typeof window === 'undefined') return 'none'
  if (isIOS() && canRecord()) return 'record'
  if (ctor()) return 'speech'
  return canRecord() ? 'record' : 'none'
}

/** 按一下開始聽，講完（停頓一下）自動結束。
 *  語音辨識：整句文字交給 onText，說到一半的字放在 interim 邊講邊顯示。
 *  錄音：WAV（base64）交給 onAudio，level 是音量（0–1），畫「有在聽」的條 */
export function useListen({ onText, onAudio }: { onText: (text: string) => void; onAudio: (wav: string) => void }) {
  const [mode, setMode] = useState<ListenMode>(initialMode)
  const [state, setState] = useState<ListenState>('idle')
  const [interim, setInterim] = useState('')
  const [level, setLevel] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const rec = useRef<SR | null>(null)
  const recording = useRef<Recording | null>(null)
  const final = useRef('')
  const cancelled = useRef(false) // 長輩關掉面板：錄到的不送、也不說「沒聽到」
  const cbs = useRef({ onText, onAudio })
  useEffect(() => { cbs.current = { onText, onAudio } }, [onText, onAudio])

  const fail = (msg: string) => { setError(msg); setState('error') }

  const startRecord = useCallback(async (auto: boolean) => {
    setError(null)
    setState('listening')
    let r: Recording
    try {
      r = await record(setLevel)
    } catch (e) {
      const name = (e as { name?: string }).name
      if (auto) { setState('idle'); return } // 不是長輩按的就安靜失敗，等長輩自己按
      if (name === 'NotFoundError') fail(ERRORS['audio-capture'] as string)
      else fail(ERRORS['not-allowed'] as string)
      return
    }
    recording.current = r
    const wav = await r.done
    recording.current = null
    setState('idle')
    if (wav) cbs.current.onAudio(wav)
    else if (!cancelled.current) fail(ERRORS['no-speech'] as string)
  }, [])

  const startSpeech = useCallback((auto: boolean) => {
    const C = ctor()
    if (!C) return
    rec.current?.abort()
    const r = new C()
    r.lang = 'zh-TW'
    r.interimResults = true // 邊講邊出字，長輩知道有在聽
    r.continuous = false // 停頓就結束；連續模式在 Android 上會重複出字
    r.maxAlternatives = 1
    final.current = ''
    r.onresult = (e) => {
      let live = ''
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const t = e.results[i][0].transcript
        if (e.results[i].isFinal) final.current += t
        else live += t
      }
      setInterim(final.current + live)
    }
    r.onerror = (e) => {
      if (e.error === 'aborted') return
      // 系統不讓用語音辨識：改成自己錄音交給 Gemini，接著直接開始錄（長輩不用再按一次）
      if (e.error === 'service-not-allowed' && canRecord()) {
        r.onend = null
        rec.current = null
        setInterim('')
        setMode('record')
        startRecord(auto)
        return
      }
      if (auto && e.error === 'not-allowed') { setState('idle'); return }
      const msg = ERRORS[e.error]
      fail(typeof msg === 'function' ? msg() : msg ?? '聽不清楚，請再試一次，或改用打字。')
    }
    r.onend = () => {
      rec.current = null
      const text = final.current.trim()
      setInterim('')
      setState((s) => (s === 'error' ? s : 'idle'))
      if (text) cbs.current.onText(text)
    }
    rec.current = r
    setError(null)
    setInterim('')
    setState('listening')
    try { r.start() } catch { setState('idle') }
  }, [startRecord])

  /** auto：不是長輩按的（反問唸完自動開始聽）。有些瀏覽器不准，失敗就安靜回到「按一下，用說的」 */
  const start = useCallback((auto = false) => {
    cancelled.current = false
    if (mode === 'record') startRecord(auto)
    else if (mode === 'speech') startSpeech(auto)
  }, [mode, startRecord, startSpeech])

  /** 按第二下：提早結束，已經聽到的照樣送出 */
  const stop = useCallback(() => { rec.current?.stop(); recording.current?.stop() }, [])
  /** 關掉面板：不送出 */
  const cancel = useCallback(() => {
    cancelled.current = true
    final.current = ''
    rec.current?.abort()
    recording.current?.cancel()
  }, [])
  useEffect(() => () => { rec.current?.abort(); recording.current?.cancel() }, [])

  return { mode, state, interim, level, error, start, stop, cancel }
}
