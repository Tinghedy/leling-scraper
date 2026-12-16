// 首頁（2026-12 輕盈版，參考 canvas「樂齡課程搜尋：輕盈視覺試作」的首頁畫板）：
// 打招呼 → 搜尋框 → 依興趣找、依地區找兩張粉彩大卡 → 現在有幾門課（顏色條＝各主題多少）→ 找不到就問草頭娃娃。
// 兩張大卡的 data-agent（home-topic、home-area）是語音找課要點的地方，不能拿掉。
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Icon } from '../components/ui'
import { openAsk } from '../lib/askEvent'
import { applyFilters, NO_FILTERS, todayTpe } from '../lib/courseLogic'
import type { AppData } from '../lib/data'
import { TOPIC_COLORS, TOPICS, topicLabel, topicOf } from '../lib/topics'

/** 台灣時間幾點：早上說早安、下午說午安、晚上說晚安 */
function greeting(): string {
  const h = Number(new Intl.DateTimeFormat('en-US', { hour: 'numeric', hourCycle: 'h23', timeZone: 'Asia/Taipei' }).format(new Date()))
  return h >= 5 && h < 11 ? '早安！' : h >= 11 && h < 18 ? '午安！' : '晚安！'
}

const CHOICES = [
  { to: '/topic', agent: 'home-topic', icon: 'interests', title: '依興趣找', desc: '運動、手作、唱歌', bg: 'bg-lilac' },
  { to: '/area', agent: 'home-area', icon: 'location_on', title: '依地區找', desc: '看家附近的課', bg: 'bg-mint' },
]

export function Home({ data }: { data: AppData }) {
  const navigate = useNavigate()
  const [q, setQ] = useState('')
  // 「現在看得到的課」＝預設篩選（不含已結束的），和依興趣找課那頁的總數一樣
  const visible = applyFilters(data.courses, NO_FILTERS, todayTpe())
  const districts = new Set(visible.map((c) => c.district)).size
  const counts: Record<string, number> = {}
  for (const c of visible) counts[topicOf(c)] = (counts[topicOf(c)] ?? 0) + 1
  const topics = TOPICS.filter((t) => counts[t]).sort((a, b) => counts[b] - counts[a])
  const month = Number(todayTpe().slice(5, 7))

  return (
    <div className="relative overflow-x-clip">
    {/* 背景的兩團粉彩光（裝飾，不吃點擊）：放在整頁寬的外層，桌機才不會在內容邊緣被切掉 */}
    <div aria-hidden="true" className="pointer-events-none absolute -top-40 right-[-60px] -z-10 size-[260px] rounded-full bg-[#E4DDF7] opacity-90 blur-[50px] sm:size-[420px]" />
    <div aria-hidden="true" className="pointer-events-none absolute -top-6 right-16 -z-10 size-[150px] rounded-full bg-soft opacity-80 blur-[46px] sm:right-40 sm:size-[240px]" />
    <main className="mx-auto max-w-[1180px] px-4 pb-12 sm:px-8">

      <h2 className="mt-2 text-[32px] leading-snug font-normal sm:text-[40px]">{greeting()}<br />今天想學點什麼？</h2>

      <form role="search" className="mt-5 max-w-[720px]"
        onSubmit={(e) => { e.preventDefault(); if (q.trim()) void navigate(`/topic?q=${encodeURIComponent(q.trim())}`) }}>
        <label className="flex min-h-[60px] items-center gap-3 rounded-full border border-field bg-card pr-2 pl-5 shadow-card
          focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-ink">
          <Icon name="search" className="text-[26px] text-muted" />
          <span className="sr-only">搜尋課程</span>
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} enterKeyHint="search" size={1}
            placeholder="搜尋：太極、手機、唱歌"
            className="w-0 min-w-0 flex-1 bg-transparent text-[20px] outline-none placeholder:text-muted [&::-webkit-search-cancel-button]:hidden" />
          {q.trim() && (
            <button type="submit" className="min-h-tap shrink-0 rounded-full bg-ink px-5 font-medium text-on-ink">找</button>
          )}
        </label>
      </form>

      <div className="mt-5 grid grid-cols-2 gap-3 sm:gap-5">
        {CHOICES.map((c) => (
          <Link key={c.to} to={c.to} data-agent={c.agent}
            className={`flex min-h-[156px] flex-col justify-between rounded-[28px] ${c.bg} p-4 no-underline min-[400px]:p-5 hover:brightness-[0.97] sm:min-h-[180px] sm:p-7`}>
            <span className="grid size-[52px] place-items-center rounded-full bg-card">
              <Icon name={c.icon} className="text-[28px]" />
            </span>
            <span className="mt-4 flex flex-col gap-1">
              <span className="text-[24px] leading-tight font-medium sm:text-[30px]">{c.title}</span>
              <span className="text-[16px] leading-snug text-[#45434A] sm:text-[19px]">{c.desc}</span>
            </span>
          </Link>
        ))}
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <section aria-labelledby="home-count" className="rounded-[28px] bg-card p-5 shadow-card sm:p-7">
        <div className="flex items-center justify-between gap-3">
          <h3 id="home-count" className="text-[19px] font-normal text-muted">現在看得到的課</h3>
          <span className="rounded-full bg-bg px-3 py-0.5 text-[16px] text-muted">{month} 月</span>
        </div>
        <p className="mt-2 flex flex-wrap items-baseline gap-x-3">
          <span className="text-[52px] leading-none font-normal tracking-tight">{visible.length}</span>
          <span className="text-[20px]">門課・{districts} 個區</span>
        </p>
        {/* 顏色條：每個主題佔多少（下面一行用字寫出前三名，不只靠顏色） */}
        <div aria-hidden="true" className="mt-4 flex h-2.5 gap-1">
          {topics.map((t) => (
            <span key={t} className="rounded-full" style={{ flex: counts[t], background: TOPIC_COLORS[t] }} />
          ))}
        </div>
        <p className="mt-2 text-[17px] text-muted">
          最多的是{topics.slice(0, 3).map((t) => `${topicLabel(t)} ${counts[t]} 門`).join('、')}
        </p>
        <Link to="/galaxy" className="mt-2 -ml-1 inline-flex min-h-tap items-center gap-1.5 rounded-full px-1 text-[19px] font-medium no-underline hover:bg-hover">
          還沒想好？先看看有哪些課<Icon name="arrow_forward" className="text-[22px]" />
        </Link>
      </section>

      <button type="button" onClick={openAsk}
        className="flex w-full items-center gap-3 rounded-[28px] bg-card py-3 pr-3 pl-5 text-left shadow-card hover:bg-hover
          lg:flex-col lg:items-start lg:justify-between lg:p-7">
        <span className="flex flex-1 flex-col gap-1">
          <span className="text-[21px] font-medium lg:text-[26px]">找不到想上的課？</span>
          <span className="text-[17px] text-muted lg:text-[19px]">跟草頭娃娃說說看，用講的就可以</span>
        </span>
        <img src="/mascot.png" alt="" width={84} height={85} className="mascot-float w-[84px] shrink-0 lg:w-[140px] lg:self-end" />
      </button>
      </div>
    </main>
    </div>
  )
}
