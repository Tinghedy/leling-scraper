// 「用我現在的位置」：定位後卡片會顯示距離、可以由近到遠排。
import { useMyLocation } from '../lib/location'
import { Icon } from './ui'

const btn = 'inline-flex min-h-tap items-center gap-2 rounded-full border border-line px-5 font-bold'

export function MyLocationBar({ sortNear, onSortNear, minimal = false }: {
  sortNear: boolean; onSortNear: (v: boolean) => void
  /** 精簡：不放任何按鈕，只在拿不到位置時提示（定位由頁面自動做） */
  minimal?: boolean
}) {
  const { me, status, locate, clear } = useMyLocation()

  if (minimal) {
    if (status !== 'denied' && status !== 'error') return null
    return (
      <p className="mt-3 flex items-start gap-2 rounded-[18px] bg-warn-bg px-4 py-3 text-[18px] leading-normal text-warn-text" role="alert">
        <Icon name="info" className="mt-0.5 shrink-0 text-[24px]" />
        <span>
        {status === 'denied'
          ? '沒有拿到你的位置，所以沒辦法算距離。請到手機的「設定」→「隱私權」→「定位服務」允許瀏覽器使用位置，'
          : '找不到你的位置，'}
        <button type="button" onClick={locate} className="min-h-tap rounded-full px-1 font-bold underline">再試一次</button>
        </span>
      </p>
    )
  }

  if (!me) {
    return (
      <div className="mt-3">
        <button type="button" onClick={locate} disabled={status === 'locating'}
          className={`${btn} bg-card hover:bg-hover disabled:opacity-60`}>
          <Icon name="my_location" className="text-[24px]" />
          {status === 'locating' ? '正在找你的位置…' : '用我現在的位置，看每堂課有多遠'}
        </button>
        {status === 'denied' && (
          <p className="mt-2 rounded-[18px] bg-warn-bg px-4 py-3 text-[18px] text-warn-text" role="alert">
            沒有拿到位置。請到手機的「設定」→「隱私權」→「定位服務」，允許瀏覽器使用位置，再按一次。
          </p>
        )}
        {status === 'error' && (
          <p className="mt-2 rounded-[18px] bg-warn-bg px-4 py-3 text-[18px] text-warn-text" role="alert">找不到你的位置，請稍後再試一次。</p>
        )}
      </div>
    )
  }
  return (
    <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
      <span className="inline-flex items-center gap-1.5 font-bold">
        <Icon name="my_location" className="text-[24px] text-[#1A73E8]" />已用你現在的位置算距離
      </span>
      <label className="flex min-h-tap cursor-pointer items-center gap-3">
        <input type="checkbox" checked={sortNear} onChange={(e) => onSortNear(e.target.checked)} className="size-6 accent-ink" />
        由近到遠排
      </label>
      <button type="button" onClick={locate} className="min-h-tap rounded-full px-3 underline hover:bg-hover">重新定位</button>
      <button type="button" onClick={() => { clear(); onSortNear(false) }}
        className="min-h-tap rounded-full px-3 underline hover:bg-hover">不用位置</button>
    </div>
  )
}
