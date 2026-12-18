// 方案 A 的清單：手機上像一張從下面拉上來的卡片（圓角白底、蓋住地圖下緣一點），平常只露出
// 「24 門課・在 13 個區」和上面的小橫條；往上滑（就是捲動頁面）整張拉上來。桌機上就是普通的列表欄。
// 「上拉看清單」按鈕拿掉了：小橫條已經看得出可以往上拉，字是多的
import type { ReactNode } from 'react'

export function ListSheet({ title, children }: { title: ReactNode; children: ReactNode }) {
  return (
    <section aria-label="課程清單"
      className="relative z-10 -mx-4 -mt-6 min-w-0 scroll-mt-[68px] rounded-t-[28px] bg-bg px-4 pt-2 pb-4
        shadow-[0_-6px_16px_rgba(30,28,25,0.08)]
        lg:order-1 lg:mx-0 lg:mt-0 lg:rounded-none lg:border-0 lg:bg-transparent lg:px-0 lg:pt-0 lg:shadow-none">
      <div aria-hidden="true" className="mx-auto mb-2 h-1.5 w-12 rounded-full bg-ink/20 lg:hidden" />
      <p className="text-[19px] text-muted">{title}</p>
      <div className="mt-4 lg:mt-6">{children}</div>
    </section>
  )
}
