// 語音找課第三步：執行器。照計畫在真的畫面上操作：找到按鈕 → 捲過去 → 框起來 → 唸出要做什麼 → 點下去。
// 不直接改網址跳到結果，因為要讓長輩看到「是怎麼點到這裡的」，之後的「做給我看」「教我自己點」模式也靠這個。
import type { Step } from './plan'
import { speakTaigi } from './taigi'

export interface RunIO {
  navigate: (to: string) => void
  /** 每一步開始時通知畫面：第幾步、要框的位置（沒有要點的東西就是 null） */
  onStep: (i: number, rect: DOMRect | null, say?: string) => void
  signal: AbortSignal
}

export class Stopped extends Error {}
export class NotFound extends Error {}

const sleep = (ms: number, signal?: AbortSignal) => new Promise<void>((resolve, reject) => {
  const t = setTimeout(resolve, ms)
  signal?.addEventListener('abort', () => { clearTimeout(t); reject(new Stopped()) }, { once: true })
})
const check = (signal: AbortSignal) => { if (signal.aborted) throw new Stopped() }

/** 唸出來；唸完才往下。有開台語（VITE_TAIGI_TTS）先用台語，失敗就用瀏覽器的國語 */
export async function speak(text: string, signal: AbortSignal): Promise<void> {
  if (await speakTaigi(text, signal)) return
  return speakMandarin(text, signal)
}

/** 用瀏覽器內建的國語唸；沒有語音功能的瀏覽器就照字數等一下 */
function speakMandarin(text: string, signal: AbortSignal): Promise<void> {
  if (signal.aborted) return Promise.resolve()
  const synth = typeof window !== 'undefined' ? window.speechSynthesis : undefined
  if (!synth) return sleep(Math.max(900, text.length * 200), signal)
  return new Promise((resolve) => {
    let done = false
    const finish = () => { if (!done) { done = true; resolve() } }
    const u = new SpeechSynthesisUtterance(text)
    u.lang = 'zh-TW'
    u.rate = 0.95 // 稍微慢一點
    u.onend = finish
    u.onerror = finish
    setTimeout(finish, 1500 + text.length * 350) // 有些瀏覽器不會觸發 onend，保險
    signal.addEventListener('abort', () => { synth.cancel(); finish() }, { once: true })
    synth.cancel()
    synth.speak(u)
  })
}

/** 等按鈕出現（換頁、抽屜打開都要一點時間）；被 inert 擋住（抽屜還關著）不算 */
async function waitFor(target: string, signal: AbortSignal, timeout = 4000): Promise<HTMLElement> {
  const sel = `[data-agent="${CSS.escape(target)}"]`
  for (let t = 0; t < timeout; t += 100) {
    const el = document.querySelector<HTMLElement>(sel)
    if (el && !el.closest('[inert]') && el.getClientRects().length) return el
    await sleep(100, signal)
  }
  throw new NotFound(target)
}

/** 等元件的位置連續幾次都不動（捲動、抽屜滑動結束）才回傳位置；最多等 2 秒 */
async function settled(el: HTMLElement, signal: AbortSignal): Promise<DOMRect> {
  let last = el.getBoundingClientRect(), still = 0
  for (let t = 0; t < 2000 && still < 3; t += 80) {
    await sleep(80, signal)
    const r = el.getBoundingClientRect()
    still = r.top === last.top && r.left === last.left ? still + 1 : 0
    last = r
  }
  return last
}

/** 在 React 控制的輸入框裡一個字一個字打（直接改 value，React 收不到，要走原生 setter 再發 input 事件） */
async function typeInto(el: HTMLInputElement, text: string, signal: AbortSignal) {
  const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
  el.focus()
  for (let n = 1; n <= text.length; n++) {
    setValue.call(el, text.slice(0, n))
    el.dispatchEvent(new Event('input', { bubbles: true }))
    await sleep(140, signal)
  }
  el.blur() // 收起手機鍵盤
}

export async function runPlan(steps: Step[], io: RunIO): Promise<void> {
  const { signal } = io
  for (const [i, s] of steps.entries()) {
    check(signal)
    if (s.kind === 'click' || s.kind === 'type') {
      const el = await waitFor(s.target, signal)
      el.scrollIntoView({ block: 'center', behavior: 'smooth' })
      // 等捲動停下來再量位置，框才會框準。輸入框框外層的圓角搜尋框（label），不然框會比搜尋框小一圈、對不齊
      io.onStep(i, await settled(el.closest('label') ?? el, signal))
      await speak(s.say, signal)
      check(signal)
      // 地圖上的區是 SVG（沒有 .click()），改發點擊事件
      if (s.kind === 'click') { if (el instanceof HTMLElement) el.click(); else (el as Element).dispatchEvent(new MouseEvent('click', { bubbles: true })) }
      else await typeInto(el as HTMLInputElement, s.text, signal)
      await sleep(450, signal) // 讓長輩看到點下去的結果（換頁、抽屜滑出來）
    } else if (s.kind === 'done') {
      // 結果有沒有課：找畫面上「沒有課」那一塊（data-agent="no-results"），有的話框起來、換一句話
      const empty = document.querySelector<HTMLElement>('[data-agent="no-results"]')
      if (empty) {
        empty.scrollIntoView({ block: 'center', behavior: 'smooth' })
        io.onStep(i, await settled(empty, signal), s.sayEmpty)
        await speak(s.sayEmpty, signal)
      } else {
        io.onStep(i, null)
        await speak(s.say, signal)
      }
    } else {
      io.onStep(i, null)
      await speak(s.say, signal)
      check(signal)
      if (s.kind === 'nav') io.navigate(s.to)
      if (s.kind === 'params') {
        const u = new URL(window.location.href)
        for (const [k, v] of Object.entries(s.set)) u.searchParams.set(k, v)
        io.navigate(u.pathname + u.search)
      }
      await sleep(s.kind === 'say' ? 0 : 450, signal)
    }
  }
}
