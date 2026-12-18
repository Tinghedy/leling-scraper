// 問草頭娃娃（用AI問）：常駐按鈕（或首頁的「找不到想上的課？」） → 用說的（或打字）想找的課 → 聽懂 → 「我幫您找…，對嗎？」→ 在畫面上一步一步點給長輩看。
// 資訊不夠時先反問（用說的就唸出來、唸完自動再聽）；隨時可以按「停」。
import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { describe, planFor, type Step } from '../lib/voice/plan'
import { NotFound, runPlan, speak, Stopped } from '../lib/voice/runner'
import { canListen, externalUrl, inLine, useListen } from '../lib/voice/speech'
import { understand, understandAudio, type Understood } from '../lib/voice/understand'
import { AssistiveButton } from './AssistiveButton'
import { Mascot } from './Mascot'
import { ASK_EVENT } from '../lib/askEvent'
import { Icon } from './ui'

const EXAMPLES = ['我住東區，禮拜三早上有什麼運動課？', '我膝蓋不好，想找不用跑跳的', '我想學手機']
const btn = 'min-h-tap rounded-full border border-line px-5 font-bold'

type Stage =
  | { kind: 'input'; prev: string; ask: string | null }
  | { kind: 'thinking' }
  | { kind: 'confirm'; text: string; u: Understood }

/** 大麥克風按鈕：按一下開始聽，聽的時候邊講邊出字，再按一下提早結束 */
function MicButton({ listen }: { listen: ReturnType<typeof useListen> }) {
  const on = listen.state === 'listening'
  return (
    <div className="mt-4">
      <button type="button" onClick={on ? listen.stop : () => listen.start()} aria-pressed={on}
        className={`flex min-h-[72px] w-full items-center justify-center gap-3 rounded-full text-[22px] font-medium
          ${on ? 'border-2 border-ink bg-lilac text-text' : 'bg-ink text-on-ink hover:bg-ink/85'}`}>
        <Icon name="mic" className={`text-[40px] ${on ? 'animate-pulse' : ''}`} />
        {on ? '我在聽…' : '按一下，用說的'}
      </button>
      {on && listen.mode === 'speech' && (
        <p aria-live="polite" className="mt-3 min-h-[1.6em] text-[22px]">
          {listen.interim || <span className="text-muted">請說，例如「我想學唱歌」</span>}
          <span className="mt-1 block text-[18px] text-muted">說完停一下就會送出，也可以再按一次上面的按鈕。</span>
        </p>
      )}
      {on && listen.mode === 'record' && (
        <div className="mt-3">
          {/* 錄音時沒辦法邊講邊出字，用音量條讓長輩知道有在聽 */}
          <div aria-hidden="true" className="flex h-8 items-end gap-1">
            {[0.15, 0.35, 0.6, 0.85, 1, 0.85, 0.6, 0.35, 0.15].map((k, i) => (
              <span key={i} className="w-3 rounded-full bg-ink transition-[height] duration-100"
                style={{ height: `${Math.max(12, Math.min(100, listen.level * k * 140))}%` }} />
            ))}
          </div>
          <p className="mt-2 text-muted">請說，例如「我想學唱歌」。說完停一下就會送出，也可以再按一次上面的按鈕。</p>
        </div>
      )}
      {listen.error && <p role="alert" className="mt-3 font-bold text-warn">{listen.error}</p>}
    </div>
  )
}

function AskPanel({ onClose, onRun }: { onClose: () => void; onRun: (steps: Step[]) => void }) {
  const [stage, setStage] = useState<Stage>({ kind: 'input', prev: '', ask: null })
  const [text, setText] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const voice = useRef(false) // 這次是用說的：反問和確認都唸出來
  const talk = useRef(new AbortController())
  const mic = canListen()

  const submit = async (said: string) => {
    if (!said.trim() || stage.kind !== 'input') return
    // 回答反問時，把前面說過的話接在一起再聽一次（「我想上課」＋「運動」）
    const full = stage.prev ? `${stage.prev}，${said}` : said
    setStage({ kind: 'thinking' })
    const u = await understand(full)
    setText('')
    setStage(u.ask ? { kind: 'input', prev: full, ask: u.ask } : { kind: 'confirm', text: full, u })
  }
  // 錄音：Gemini 一次做完「轉成文字」和「聽懂」；聽不清楚就回到原本那一步，請長輩再說一次
  const [note, setNote] = useState<string | null>(null)
  const submitAudio = async (wav: string) => {
    if (stage.kind !== 'input') return
    const back = stage
    setNote(null)
    setStage({ kind: 'thinking' })
    try {
      const u = await understandAudio(wav, back.prev)
      const full = back.prev ? `${back.prev}，${u.heard}` : u.heard
      setStage(u.ask ? { kind: 'input', prev: full, ask: u.ask } : { kind: 'confirm', text: full, u })
    } catch {
      setNote('沒有聽清楚，請再按一次說說看，或改用打字。')
      setStage(back)
    }
  }
  const listen = useListen({
    onText: useCallback((said: string) => { voice.current = true; submit(said) }, [stage]), // eslint-disable-line react-hooks/exhaustive-deps
    onAudio: useCallback((wav: string) => { voice.current = true; submitAudio(wav) }, [stage]), // eslint-disable-line react-hooks/exhaustive-deps
  })

  const close = useCallback(() => { listen.cancel(); talk.current.abort(); onClose() }, [listen, onClose])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [close])
  useEffect(() => () => talk.current.abort(), [])

  // 用說的時候：反問就唸出來、唸完自動再聽；確認也唸出來。用打字的就不出聲
  useEffect(() => {
    if (!voice.current) { if (stage.kind === 'input' && !mic) input.current?.focus(); return }
    talk.current.abort()
    const c = new AbortController()
    talk.current = c
    if (stage.kind === 'input' && stage.ask) speak(stage.ask, c.signal).then(() => { if (!c.signal.aborted) listen.start(true) })
    if (stage.kind === 'confirm') speak(`我幫您找${describe(stage.u.intent)}，對嗎？`, c.signal)
    return () => c.abort()
  }, [stage]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4" onClick={close}>
      <div role="dialog" aria-modal="true" aria-labelledby="ask-title" onClick={(e) => e.stopPropagation()}
        className="relative isolate max-h-[calc(100dvh-2rem)] w-full max-w-[480px] overflow-x-hidden overflow-y-auto rounded-[28px] bg-bg p-5 shadow-xl">
        {/* 背後一團淡紫光（裝飾） */}
        <div aria-hidden="true" className="pointer-events-none absolute top-16 left-1/2 -z-10 size-[260px] -translate-x-1/2 rounded-full bg-[#E4DDF7] opacity-70 blur-[60px]" />
        <div className="flex items-center justify-between">
          <button type="button" onClick={close} aria-label="關閉"
            className="grid size-tap place-items-center rounded-full border border-line bg-card shadow-card hover:bg-hover"><Icon name="close" className="text-[26px]" /></button>
          <h2 id="ask-title" className="text-[18px] font-normal text-muted">問草頭娃娃</h2>
          <span className="w-tap" />
        </div>

        {/* 草頭娃娃和它的對話泡泡：待命／處理中／找到了 */}
        <div className="mt-2 flex flex-col items-center gap-3">
          <div className="max-w-[320px] rounded-3xl bg-card px-5 py-3 text-center text-[20px] leading-normal shadow-card" aria-live="polite">
            {stage.kind === 'input' && (stage.ask ?? <>您好，我是草頭娃娃！<br />想找什麼課，跟我說就好。</>)}
            {stage.kind === 'thinking' && (
              <span role="status" className="inline-flex items-center gap-2">正在聽懂您的意思
                <span aria-hidden="true" className="inline-flex gap-1">
                  {[0, 0.15, 0.3].map((d) => <span key={d} className="mascot-dot size-[7px] rounded-full bg-ink" style={{ animationDelay: `${d}s` }} />)}
                </span>
              </span>
            )}
            {stage.kind === 'confirm' && <>我幫您找：<b className="font-bold">{describe(stage.u.intent)}</b>，對嗎？</>}
          </div>
          <Mascot mood={stage.kind === 'input' ? 'idle' : stage.kind === 'thinking' ? 'think' : 'done'} size={140} />
        </div>

        {stage.kind === 'input' && (
          <>
            {note && listen.state !== 'listening' && <p role="alert" className="mt-3 font-bold text-warn">{note}</p>}
            {mic ? <MicButton listen={listen} /> : inLine() && (
              <div className="mt-4 rounded-[20px] bg-card p-4 shadow-card">
                <p>在 LINE 裡面沒辦法用說的。用手機的瀏覽器打開，就可以直接說話。</p>
                <a href={externalUrl()} className={`${btn} mt-3 inline-flex items-center gap-2 bg-primary text-on-ink no-underline`}>
                  <Icon name="open_in_browser" className="text-[24px]" />用瀏覽器打開
                </a>
              </div>
            )}
            {listen.state !== 'listening' && (
              <form onSubmit={(e) => { e.preventDefault(); voice.current = false; submit(text) }} className="mt-4">
                <label className="text-muted" htmlFor="ask-text">{mic ? '或打字：' : '用打字的：'}</label>
                <div className="mt-1 flex gap-2">
                  <input id="ask-text" ref={input} value={text} onChange={(e) => setText(e.target.value)} enterKeyHint="send"
                    placeholder={stage.ask ? '例如：運動' : '例如：我住東區，想找唱歌的課'}
                    className="min-h-[60px] min-w-0 flex-1 rounded-2xl border border-field bg-card px-4 text-[20px] placeholder:text-muted" />
                  <button type="submit" disabled={!text.trim()} className={`${btn} shrink-0 bg-primary text-on-ink disabled:opacity-50`}>送出</button>
                </div>
              </form>
            )}
            {!stage.ask && listen.state !== 'listening' && (
              <div className="mt-4 flex flex-col items-start gap-2">
                <span className="text-muted">或點一句試試看：</span>
                {EXAMPLES.map((ex) => (
                  <button key={ex} type="button" onClick={() => { voice.current = false; submit(ex) }}
                    className="min-h-[56px] w-full rounded-[20px] bg-card px-4 py-2 text-left text-[19px] shadow-card hover:bg-hover">{ex}</button>
                ))}
              </div>
            )}
          </>
        )}

        {stage.kind === 'thinking' && (
          <p className="mt-4 mb-2 text-center text-muted">快好了，請稍等一下</p>
        )}

        {stage.kind === 'confirm' && (
          <div>
            <p className="mt-4 text-center text-muted">您說：「{stage.text}」</p>
            <div className="mt-5 flex flex-col gap-2">
              <button type="button" autoFocus onClick={() => { talk.current.abort(); onRun(planFor(stage.u.intent)) }} className={`${btn} bg-primary text-on-ink`}>
                對，幫我找
              </button>
              <button type="button" onClick={() => { talk.current.abort(); voice.current = false; setStage({ kind: 'input', prev: '', ask: null }) }}
                className={`${btn} bg-card hover:bg-hover`}>
                不對，重講
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

/** 執行中：框住要點的按鈕＋一條說明列（唸的內容、第幾步、停）。說明列放在不會擋住框框的那一邊 */
function Overlay({ rect, say, n, total, error, onStop }: {
  rect: DOMRect | null; say: string; n: number; total: number; error: string | null; onStop: () => void
}) {
  const top = rect ? rect.top + rect.height / 2 > window.innerHeight / 2 : false
  return (
    <>
      {rect && !error && (
        // 要點的地方：墨色框＋外圈淡紫光（和草頭娃娃一樣的紫，不用黃色）；矮的（按鈕、搜尋框）用全圓角，跟著元件的形狀
        <div aria-hidden="true" className={`pointer-events-none fixed z-[70] border-[3px] border-ink
          shadow-[0_0_0_6px_rgba(167,146,230,0.55)] transition-all duration-300 ${rect.height <= 80 ? 'rounded-full' : 'rounded-[32px]'}`}
          style={{ top: rect.top - 7, left: rect.left - 7, width: rect.width + 14, height: rect.height + 14 }} />
      )}
      <div className={`fixed inset-x-3 z-[71] mx-auto max-w-[560px] rounded-3xl bg-card p-4 shadow-xl
        ${top ? 'top-3' : 'bottom-3'}`}>
        <div className="flex items-center gap-3">
          <p role="status" aria-live="polite" className="flex-1 text-[22px] font-bold">
            {error ?? say}
            {!error && <span className="block text-[17px] font-normal text-muted">第 {n} 步，共 {total} 步</span>}
          </p>
          <button type="button" onClick={onStop} className={`${btn} shrink-0 bg-primary text-on-ink`}>{error ? '知道了' : '停'}</button>
        </div>
      </div>
    </>
  )
}

export function VoiceAgent() {
  const navigate = useNavigate()
  const [asking, setAsking] = useState(false)
  const [run, setRun] = useState<{ steps: Step[]; i: number; rect: DOMRect | null; say?: string; error: string | null } | null>(null)
  const ctrl = useRef<AbortController | null>(null)

  const stop = () => { ctrl.current?.abort(); setRun(null) }
  const start = async (steps: Step[]) => {
    setAsking(false)
    ctrl.current?.abort()
    const c = new AbortController()
    ctrl.current = c
    setRun({ steps, i: 0, rect: null, error: null })
    try {
      await runPlan(steps, { navigate, signal: c.signal, onStep: (i, rect, say) => setRun((r) => r && { ...r, i, rect, say }) })
      setTimeout(() => { if (!c.signal.aborted) setRun(null) }, 2500) // 「找好了」留一下再收起來
    } catch (e) {
      if (e instanceof Stopped) return
      setRun((r) => r && { ...r, error: e instanceof NotFound ? '抱歉，我找不到要按的地方，請您自己試試看。' : '抱歉，出了點問題。' })
    }
  }
  useEffect(() => () => ctrl.current?.abort(), [])
  useEffect(() => {
    const onAsk = () => setAsking(true)
    window.addEventListener(ASK_EVENT, onAsk)
    return () => window.removeEventListener(ASK_EVENT, onAsk)
  }, [])

  return (
    <>
      {!run && !asking && <AssistiveButton onAsk={() => setAsking(true)} />}
      {asking && <AskPanel onClose={() => setAsking(false)} onRun={start} />}
      {run && <Overlay rect={run.rect} say={run.say ?? run.steps[run.i].say} n={run.i + 1} total={run.steps.length} error={run.error} onStop={stop} />}
    </>
  )
}
