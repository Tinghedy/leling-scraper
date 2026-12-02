// 篩選條件和選的區都放在網址上（?day=一,二&slot=morning&status=ongoing&ended=1&district=東區）：
// 瀏覽器的「上一頁」就能回到上一個狀態，網址也能直接分享。
import { useSearchParams } from 'react-router-dom'
import { type Filters, SLOTS, type Slot, STATUS_FILTERS, type StatusFilter, WEEKDAYS } from './courseLogic'

const list = (v: string | null) => (v ? v.split(',').filter(Boolean) : [])

export function useFilters() {
  const [params, setParams] = useSearchParams()
  const filters: Filters = {
    weekday: list(params.get('day')).filter((d) => WEEKDAYS.includes(d)),
    slot: list(params.get('slot')).filter((s): s is Slot => s in SLOTS),
    status: list(params.get('status')).filter((s): s is StatusFilter => s in STATUS_FILTERS),
    ended: params.get('ended') === '1',
  }
  const district = params.get('district')

  const update = (change: Partial<Filters> & { district?: string | null }) => {
    const next = new URLSearchParams(params)
    const set = (k: string, v: string | null) => (v ? next.set(k, v) : next.delete(k))
    if (change.weekday) set('day', change.weekday.join(','))
    if (change.slot) set('slot', change.slot.join(','))
    if (change.status) set('status', change.status.join(','))
    if (change.ended !== undefined) set('ended', change.ended ? '1' : null)
    if (change.district !== undefined) set('district', change.district)
    setParams(next, { replace: change.district === undefined }) // 改篩選不塞歷史紀錄；選區才算一步
  }
  const count = filters.weekday.length + filters.slot.length + filters.status.length + (filters.ended ? 1 : 0)
  /** 換頁時要帶著走的篩選（不含選的區） */
  const keep = () => {
    const next = new URLSearchParams(params)
    next.delete('district')
    const s = next.toString()
    return s ? `?${s}` : ''
  }
  return { filters, district, update, count, keep }
}
