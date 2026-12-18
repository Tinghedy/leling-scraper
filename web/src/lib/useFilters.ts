// 篩選條件和選的區都放在網址上（?day=一,二&slot=morning&status=ongoing&ended=1&topic=健康運動&district=東區）：
// 瀏覽器的「上一頁」就能回到上一個狀態，網址也能直接分享。
// 「依地區找課」另外有 home（我住的區）、all=1（看全台南的課）。
import { useSearchParams } from 'react-router-dom'
import { type Filters, SLOTS, type Slot, STATUS_FILTERS, type StatusFilter, WEEKDAYS } from './courseLogic'
import { DOMAINS } from './topics'

const list = (v: string | null) => (v ? v.split(',').filter(Boolean) : [])

/** 篩選條件以外、和「看哪裡」有關的網址參數；改這些算一步（塞進歷史紀錄），改篩選不算 */
export interface Place { district?: string | null; home?: string | null; all?: boolean }
export type Change = Partial<Filters> & Place

export function useFilters() {
  const [params, setParams] = useSearchParams()
  const filters: Filters = {
    weekday: list(params.get('day')).filter((d) => WEEKDAYS.includes(d)),
    slot: list(params.get('slot')).filter((s): s is Slot => s in SLOTS),
    status: list(params.get('status')).filter((s): s is StatusFilter => s in STATUS_FILTERS),
    ended: params.get('ended') === '1',
    topic: list(params.get('topic')).filter((t) => DOMAINS.includes(t)),
  }
  const district = params.get('district')
  const home = params.get('home')
  const all = params.get('all') === '1'

  const update = (change: Change) => {
    const next = new URLSearchParams(params)
    const set = (k: string, v: string | null) => (v ? next.set(k, v) : next.delete(k))
    if (change.weekday) set('day', change.weekday.join(','))
    if (change.slot) set('slot', change.slot.join(','))
    if (change.status) set('status', change.status.join(','))
    if (change.topic) set('topic', change.topic.join(','))
    if (change.ended !== undefined) set('ended', change.ended ? '1' : null)
    if (change.district !== undefined) set('district', change.district)
    if (change.home !== undefined) set('home', change.home)
    if (change.all !== undefined) set('all', change.all ? '1' : null)
    const place = change.district !== undefined || change.home !== undefined || change.all !== undefined
    setParams(next, { replace: !place })
  }
  const count = filters.weekday.length + filters.slot.length + filters.status.length + filters.topic.length
    + (filters.ended ? 1 : 0)
  /** 換頁時要帶著走的篩選（不含選的區） */
  const keep = () => {
    const next = new URLSearchParams(params)
    next.delete('district')
    next.delete('sub') // 子議題只屬於那個主題，換頁不帶
    const s = next.toString()
    return s ? `?${s}` : ''
  }
  return { filters, district, home, all, update, count, keep }
}
