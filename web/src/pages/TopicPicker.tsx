// 依興趣找課，第一步：選主題。卡片上的數字＝目前篩選條件下看得到的課（預設不含已結束的），沒有課的主題不放
import { Link } from 'react-router-dom'
import { Icon, BackLink } from '../components/ui'
import { applyFilters, todayTpe } from '../lib/courseLogic'
import type { AppData } from '../lib/data'
import { TOPIC_ICONS, TOPICS, topicLabel, topicOf } from '../lib/topics'
import { useFilters } from '../lib/useFilters'

export function TopicPicker({ data }: { data: AppData }) {
  const { filters, keep } = useFilters()
  const counts: Record<string, number> = {}
  for (const c of applyFilters(data.courses, filters, todayTpe())) counts[topicOf(c)] = (counts[topicOf(c)] ?? 0) + 1
  const topics = TOPICS.filter((t) => counts[t])

  return (
    <main className="mx-auto max-w-[1180px] px-4 pb-12 sm:px-8">
      <div className="mt-2"><BackLink to="/">回首頁</BackLink></div>
      <h2 className="mt-6 mb-4 text-[26px] font-bold">你想學什麼？</h2>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fill,minmax(240px,1fr))] sm:gap-5">
        {topics.map((t) => (
          <Link key={t} to={`/topic/${encodeURIComponent(t)}${keep()}`}
            className="flex min-h-[150px] flex-col items-center justify-center gap-3 rounded-[20px] border-[1.5px] border-ink
              bg-card px-2 py-3 text-center no-underline hover:bg-soft sm:min-h-[180px]">
            <Icon name={TOPIC_ICONS[t]} className="text-[44px] sm:text-[52px]" />
            <span className="text-[26px] leading-tight font-bold tracking-wide sm:text-[30px]">{topicLabel(t)}</span>
            <span className="text-[17px] font-bold sm:text-[18px]">{counts[t]} 門</span>
          </Link>
        ))}
      </div>
    </main>
  )
}
