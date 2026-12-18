// 語音找課第三步：把意圖排成「要點哪些按鈕」的計畫。
// 走的是長輩自己會走的路（首頁 → 依地區找課 → 選區 → 打開篩選 → 勾條件 → 看結果），
// 執行器（runner.ts）照著一步一步在畫面上點，長輩看得到每一步。
import { SLOTS, STATUS_FILTERS } from '../courseLogic'
import type { Intent } from './intent'

/** target：要點的元件上的 data-agent 值 */
export type Step = { say: string } & (
  | { kind: 'nav'; to: string }
  | { kind: 'click'; target: string }
  | { kind: 'type'; target: string; text: string }
  | { kind: 'params'; set: Record<string, string> }
  | { kind: 'say' }
  /** 最後一步：看畫面上有沒有找到課，再決定說哪一句 */
  | { kind: 'done'; sayEmpty: string }
)

const when = (i: Intent) => [
  i.weekday.length ? `星期${i.weekday.join('、')}` : '',
  ...i.slot.map((s) => SLOTS[s]),
  ...i.status.map((s) => STATUS_FILTERS[s]),
].filter(Boolean)

/** 給長輩確認的一句話：「東區附近、星期三、上午、健康運動的課」 */
export function describe(i: Intent): string {
  const where = i.district ? (i.near ? `${i.district}附近` : i.district) : i.near ? '您家附近' : ''
  const what = i.keyword.length ? `跟「${i.keyword.join('、')}」有關的課`
    : i.topic.length ? `${i.topic.join('、')}的課` : '課'
  return [where, ...when(i), what].filter(Boolean).join('、')
}

export function planFor(i: Intent): Step[] {
  const steps: Step[] = [{ kind: 'nav', to: '/', say: '先回到首頁' }]

  if (i.keyword.length) {
    // 具體活動：走「依興趣找課」的搜尋框。多個字用「或」連起來（任一個就算），有區就加在前面
    const q = [i.district, i.keyword.join('或')].filter(Boolean).join(' ')
    steps.push({ kind: 'click', target: 'home-topic', say: '點「依興趣找課」' })
    steps.push({ kind: 'type', target: 'search', text: q, say: `在搜尋框打「${q}」` })
    // 這一頁沒有篩選按鈕，星期、時段直接套到網址上
    const w = when(i)
    if (w.length) {
      const set: Record<string, string> = {}
      if (i.weekday.length) set.day = i.weekday.join(',')
      if (i.slot.length) set.slot = i.slot.join(',')
      if (i.status.length) set.status = i.status.join(',')
      steps.push({ kind: 'params', set, say: `只看${w.join('、')}的課` })
    }
  } else {
    steps.push({ kind: 'click', target: 'home-area', say: '點「依地區找課」' })
    steps.push(i.district
      ? { kind: 'click', target: `district-${i.district}`, say: `選${i.district}` }
      : { kind: 'click', target: 'district-all', say: '先看全台南的課' })
    const pills: Step[] = [
      ...i.weekday.map((w): Step => ({ kind: 'click', target: `weekday-${w}`, say: `選星期${w}` })),
      ...i.slot.map((s): Step => ({ kind: 'click', target: `slot-${s}`, say: `選${SLOTS[s]}` })),
      ...i.topic.map((t): Step => ({ kind: 'click', target: `topic-${t}`, say: `選${t}` })),
      ...i.status.map((s): Step => ({ kind: 'click', target: `status-${s}`, say: `選${STATUS_FILTERS[s]}` })),
    ]
    if (pills.length) {
      steps.push({ kind: 'click', target: 'filter-open', say: '打開篩選條件' })
      steps.push(...pills)
      steps.push({ kind: 'click', target: 'filter-done', say: '看結果' })
    }
  }
  steps.push({ kind: 'done', say: '找好了，您慢慢看', sayEmpty: '這個條件下沒有找到課，可以看看下面的建議' })
  return steps
}
