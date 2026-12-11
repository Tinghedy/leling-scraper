// 左邊滑出的篩選抽屜：按「篩選條件」打開，按「看結果」、背景或 Esc 關掉
import { useEffect, useRef } from 'react'
import { type Filters, NO_FILTERS, SLOTS, type Slot, STATUS_FILTERS, type StatusFilter, WEEKDAYS } from '../lib/courseLogic'
import { DOMAINS, TOPIC_ICONS } from '../lib/topics'
import { Icon, Pill, PillGroup } from './ui'

const toggle = <T,>(arr: T[], v: T): T[] => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v])

/** showTopic：多一組主題標籤（「依地區找課」用；「依興趣找課」已經選過主題，不顯示） */
export function FilterDrawer({ open, onClose, filters, onChange, resultCount, showTopic = false }: {
  open: boolean; onClose: () => void; filters: Filters; onChange: (f: Partial<Filters>) => void; resultCount: number
  showTopic?: boolean
}) {
  const panel = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    panel.current?.focus()
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = '' }
  }, [open, onClose])
  const any = filters.weekday.length || filters.slot.length || filters.status.length || filters.topic.length || filters.ended

  return (
    <div className={`fixed inset-0 z-50 ${open ? '' : 'pointer-events-none'}`} aria-hidden={!open}>
      <div onClick={onClose} className={`absolute inset-0 bg-ink/40 transition-opacity ${open ? 'opacity-100' : 'opacity-0'}`} />
      <div ref={panel} role="dialog" aria-modal="true" aria-label="篩選條件" tabIndex={-1} inert={!open}
        className={`absolute inset-y-0 left-0 flex w-[min(360px,88vw)] flex-col border-r-[1.5px] border-ink bg-bg
          transition-transform duration-200 ${open ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className="flex items-center justify-between px-5 pt-5 pb-2">
          <h2 className="text-[26px] font-bold">篩選條件</h2>
          <button type="button" onClick={onClose} aria-label="關閉"
            className="grid size-tap place-items-center rounded-full hover:bg-soft"><Icon name="close" className="text-[28px]" /></button>
        </div>
        <div className="flex-1 overflow-y-auto px-5">
          <PillGroup label="星期">
            {WEEKDAYS.map((w) => (
              <Pill key={w} agent={`weekday-${w}`} pressed={filters.weekday.includes(w)} onClick={() => onChange({ weekday: toggle(filters.weekday, w) })}>週{w}</Pill>
            ))}
          </PillGroup>
          <PillGroup label="時段">
            {(Object.keys(SLOTS) as Slot[]).map((s) => (
              <Pill key={s} agent={`slot-${s}`} pressed={filters.slot.includes(s)} onClick={() => onChange({ slot: toggle(filters.slot, s) })}>{SLOTS[s]}</Pill>
            ))}
          </PillGroup>
          {showTopic && (
            <PillGroup label="主題">
              {/* 「全部」只是呈現：點了＝清掉其他主題；選了其他主題，「全部」就不亮 */}
              <Pill pressed={!filters.topic.length} onClick={() => onChange({ topic: [] })}>
                <Icon name="apps" className="text-[22px]" />全部
              </Pill>
              {DOMAINS.map((t) => (
                <Pill key={t} agent={`topic-${t}`} pressed={filters.topic.includes(t)} onClick={() => onChange({ topic: toggle(filters.topic, t) })}>
                  <Icon name={TOPIC_ICONS[t]} className="text-[22px]" />{t}
                </Pill>
              ))}
            </PillGroup>
          )}
          <PillGroup label="狀態">
            {(Object.keys(STATUS_FILTERS) as StatusFilter[]).map((s) => (
              <Pill key={s} agent={`status-${s}`} pressed={filters.status.includes(s)} onClick={() => onChange({ status: toggle(filters.status, s) })}>{STATUS_FILTERS[s]}</Pill>
            ))}
          </PillGroup>
          <label className="flex min-h-tap cursor-pointer items-center gap-3">
            <input type="checkbox" checked={filters.ended} onChange={(e) => onChange({ ended: e.target.checked })}
              className="size-6 accent-ink" />
            顯示已結束的課
          </label>
          {!!any && (
            <button type="button" onClick={() => onChange(NO_FILTERS)}
              className="mt-2 inline-flex min-h-tap items-center gap-1 rounded-full px-3 underline hover:bg-soft">
              <Icon name="close" className="text-[22px]" />清除全部條件
            </button>
          )}
        </div>
        <div className="border-t-[1.5px] border-ink p-4">
          <button type="button" onClick={onClose} data-agent="filter-done"
            className="min-h-tap w-full rounded-full border-[1.5px] border-ink bg-primary text-[22px] font-bold">
            看結果（{resultCount} 門）
          </button>
        </div>
      </div>
    </div>
  )
}
