// 課程卡片上的「問問這堂課」：點了跳出視窗（不在卡片裡往下展開，才不會撐破卡片排版）
// → 點常見問題或自己打字 → 根據中心臉書貼文回答。右上角大 ✕、按 Esc、點視窗外面都能關。
// 貼文沒寫的，Gemini 會老實說「建議打電話問」，不會編答案。
import { useEffect, useId, useRef, useState } from 'react'
import { type Answer, askCourse, EXAMPLES } from '../lib/ask/ask'
import type { Course } from '../lib/courseLogic'
import { speak } from '../lib/voice/runner'
import { Icon } from './ui'

type State =
  | { kind: 'idle' }
  | { kind: 'asking'; q: string }
  | { kind: 'answered'; q: string; a: Answer }
  | { kind: 'error'; q: string }

const btn = 'min-h-tap rounded-xl border-[1.5px] border-ink px-3 text-left hover:bg-soft'

/** 「2026-10-28」→「10月28日」 */
const md = (d: string) => `${Number(d.slice(5, 7))}月${Number(d.slice(8, 10))}日`

export function AskCourse({ c }: { c: Course }) {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [st, setSt] = useState<State>({ kind: 'idle' })
  const talk = useRef<AbortController | null>(null)
  const id = useId()
  const dlg = useRef<HTMLDialogElement>(null)
  useEffect(() => () => { talk.current?.abort(); window.speechSynthesis?.cancel() }, [])
  // 用原生 <dialog> 的 showModal：會擋住後面、鎖住焦點、Esc 可關，讀屏也知道是對話框
  useEffect(() => {
    if (open && !dlg.current?.open) dlg.current?.showModal()
  }, [open])
  const close = () => { talk.current?.abort(); window.speechSynthesis?.cancel(); dlg.current?.close(); setOpen(false) }

  const ask = (q: string) => {
    q = q.trim()
    if (!q || st.kind === 'asking') return
    setSt({ kind: 'asking', q })
    setText('')
    askCourse(c, q).then((a) => setSt({ kind: 'answered', q, a }), () => setSt({ kind: 'error', q }))
  }

  const read = (s: string) => {
    talk.current?.abort()
    window.speechSynthesis?.cancel()
    talk.current = new AbortController()
    void speak(s, talk.current.signal)
  }

  const trigger = (
    // 只放圖示，收在卡片右下角（和標籤同一行）；字寫在 aria-label／title（讀屏唸、滑鼠移上去看得到）
    <button type="button" onClick={() => setOpen(true)} aria-haspopup="dialog" aria-label={`問問這堂課：${c.course_name ?? ''}`} title="問問這堂課"
      className="grid size-tap shrink-0 place-items-center rounded-full border-[1.5px] border-ink bg-soft text-soft-text hover:bg-primary hover:text-text">
      <Icon name="forum" className="text-[26px]" />
    </button>
  )
  if (!open) return trigger

  return (
    <>
    {trigger}
    <dialog ref={dlg} aria-labelledby={`${id}-title`} onCancel={(e) => { e.preventDefault(); close() }}
      onClick={(e) => { if (e.target === e.currentTarget) close() }} // 點視窗外面（灰色背景）關掉
      className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] overflow-y-auto overscroll-contain max-w-[520px] rounded-3xl border-[1.5px] border-ink bg-bg p-0 text-text shadow-xl backdrop:bg-ink/50">
    <section className="px-5 pb-5">
      {/* 標題列釘在視窗頂端：內容長、往下捲時 ✕ 還是看得到 */}
      <div className="sticky top-0 z-10 -mx-5 flex items-start justify-between gap-3 bg-bg px-5 pt-5 pb-2">
        <div className="min-w-0">
          <p className="text-[18px] text-muted">問問這堂課</p>
          {/* 打開時焦點放在課名（不放 ✕，不然一打開 ✕ 就有粗焦點框；讀屏也會先唸課名） */}
          <h2 id={`${id}-title`} tabIndex={-1} autoFocus className="mt-0.5 text-[26px] leading-snug font-bold text-text outline-none">{c.course_name}</h2>
        </div>
        <button type="button" onClick={close} aria-label="關閉"
          className="-mr-1 grid size-tap shrink-0 place-items-center rounded-full border-[1.5px] border-ink bg-card hover:bg-soft">
          <Icon name="close" className="text-[28px]" />
        </button>
      </div>
      <p className="text-[18px] text-muted">會從中心的臉書貼文找答案，貼文沒寫的會老實告訴您。</p>

      <div aria-live="polite">
        {st.kind === 'asking' && (
          <p className="mt-3 flex items-center gap-2"><Icon name="hourglass_top" className="animate-pulse text-[24px]" />正在看貼文找「{st.q}」…</p>
        )}
        {st.kind === 'error' && (
          <div className="mt-3">
            <p className="font-bold text-warn">網路好像不太順，沒問到。</p>
            <button type="button" onClick={() => ask(st.q)} className={`${btn} mt-2 bg-card`}>再試一次</button>
          </div>
        )}
        {st.kind === 'answered' && (
          <div className="mt-3 rounded-xl border-[1.5px] border-ink bg-card p-3">
            <p className="text-[18px] text-muted">您問：{st.q}</p>
            <p className="mt-1 text-[22px] leading-snug">{st.a.answer}</p>
            <div className="mt-2 flex flex-wrap gap-x-4">
              <button type="button" onClick={() => read(st.a.answer)} className="flex min-h-tap items-center gap-1.5 rounded-lg text-muted hover:bg-soft">
                <Icon name="volume_up" className="text-[24px]" /><span className="underline underline-offset-4">唸給我聽</span>
              </button>
              {st.a.sources.map((s) => (
                <a key={s.url} href={s.url} target="_blank" rel="noopener" className="flex min-h-tap items-center gap-1.5 rounded-lg text-muted hover:bg-soft">
                  <Icon name="link" className="text-[24px]" /><span className="underline underline-offset-4">看 {md(s.date)} 的貼文</span>
                  <Icon name="open_in_new" className="text-[20px]" />
                </a>
              ))}
            </div>
          </div>
        )}
      </div>

      {st.kind !== 'asking' && (
        <>
          <p className="mt-5 font-bold">{st.kind === 'answered' ? '還想問什麼？點一個：' : '點一個常見問題：'}</p>
          <div className="mt-1 flex flex-wrap gap-2">
            {EXAMPLES.map((q) => (
              <button key={q} type="button" onClick={() => ask(q)} className={`${btn} bg-card`}>{q}</button>
            ))}
          </div>
          <form onSubmit={(e) => { e.preventDefault(); ask(text) }} className="mt-5">
            <label htmlFor={id} className="font-bold">或自己打：</label>
            <div className="mt-1 flex gap-2">
              <input id={id} value={text} onChange={(e) => setText(e.target.value)} enterKeyHint="send" maxLength={100}
                placeholder="例如：穿什麼"
                className="min-h-[56px] min-w-0 flex-1 rounded-xl border-[1.5px] border-ink bg-card px-3 text-[20px] placeholder:text-muted" />
              <button type="submit" disabled={!text.trim()}
                className="min-h-tap shrink-0 rounded-xl border-[1.5px] border-ink bg-primary px-4 font-bold disabled:opacity-50">問</button>
            </div>
          </form>
        </>
      )}
    </section>
    </dialog>
    </>
  )
}
