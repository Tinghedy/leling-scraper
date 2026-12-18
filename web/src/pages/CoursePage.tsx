// 一門課的畫面：從「有哪些課可以上？」（/galaxy）的清單點進來。
// 同一個課名可能在好幾區、好幾個中心開：照區分組，每區一排卡片（和「依地區找課」的清單長得一樣）。
import { useMemo } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { CourseCarousel } from '../components/CourseCarousel'
import { PlaceHeader } from '../components/PlaceHeader'
import { BackLink, Icon } from '../components/ui'
import { compareCourses, todayTpe } from '../lib/courseLogic'
import type { AppData } from '../lib/data'
import { nameKey } from '../lib/galaxy/buildGalaxyData'
import { groupByDistrict } from '../lib/geo'

export function CoursePage({ data }: { data: AppData }) {
  const { name = '' } = useParams()
  const navigate = useNavigate()
  const today = todayTpe()
  const groups = useMemo(() => {
    const key = nameKey(name)
    const rows = data.courses.filter((c) => c.course_name && nameKey(c.course_name.trim()) === key)
      .sort((a, b) => compareCourses(a, b, today))
    return groupByDistrict(rows, data.meta.anchors)
  }, [data, name, today])
  const total = groups.reduce((n, g) => n + g.rows.length, 0)

  return (
    <main className="mx-auto max-w-[760px] px-4 pb-12 sm:px-8">
      {/* 回上一頁（回到清單，主題、子議題都還在網址上）；直接開這個網址沒有上一頁，就回課程總覽 */}
      {window.history.state?.idx > 0 ? (
        <button type="button" onClick={() => navigate(-1)}
          className="group inline-flex min-h-tap items-center gap-3 rounded-full pr-3 text-[18px] text-muted">
          <span className="inline-flex size-tap items-center justify-center rounded-full border border-line bg-card text-text shadow-card
            group-hover:bg-hover"><Icon name="arrow_back" className="text-[24px]" /></span>
          回清單
        </button>
      ) : <BackLink to="/galaxy">回課程總覽</BackLink>}
      <h2 className="mt-4 text-[30px] leading-snug font-bold">{name}</h2>
      {total ? (
        <p className="mt-1 mb-5 text-[19px] text-muted">
          <span className="mr-1 text-[30px] leading-none font-medium text-text">{total}</span> 門課・在 {groups.length} 個區
        </p>
      ) : <p className="mt-3">找不到這門課。</p>}
      {groups.map((g, i) => (
        <div key={g.key} className={i ? 'mt-8 border-t border-line pt-6' : ''}>
          <PlaceHeader g={g} active={false} distLabel={null} />
          <CourseCarousel rows={g.rows} label={g.title} />
        </div>
      ))}
    </main>
  )
}
