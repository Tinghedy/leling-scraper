// 課程星系總覽：還沒決定上什麼課，先看有哪些主題、各有多少課。
// 點星系／點課程之後的畫面還沒規劃，先 console.log。
import { useMemo } from 'react'
import { CourseGalaxy } from '../components/CourseGalaxy'
import { BackLink } from '../components/ui'
import type { AppData } from '../lib/data'
import { buildGalaxyData } from '../lib/galaxy/buildGalaxyData'
import { GALAXY_TOPICS, type GalaxyCourse } from '../lib/galaxy/topics'

export function GalaxyPage({ data }: { data: AppData }) {
  const galaxy = useMemo(() => buildGalaxyData(data.courses), [data.courses])

  const onTopicClick = (topic: number, courses: GalaxyCourse[]) => {
    console.log('[CourseGalaxy] topic', topic, GALAXY_TOPICS[topic], courses)
  }
  const onCourseClick = (course: GalaxyCourse) => {
    console.log('[CourseGalaxy] course', course)
  }

  return (
    <main className="mx-auto max-w-[1180px] px-4 pb-12 sm:px-8">
      <BackLink to="/">回首頁</BackLink>
      <h2 className="mt-3 text-[26px] font-bold">有哪些課可以上？</h2>
      <p className="mt-1 mb-4 text-muted">
        每個大圓是一個主題，裡面每個小圓是一門課；小圓越大，上課堂數越多。共 {galaxy.length} 門課。
      </p>
      <div className="mx-auto max-w-[760px]">
        <CourseGalaxy data={galaxy} onTopicClick={onTopicClick} onCourseClick={onCourseClick} />
      </div>
    </main>
  )
}
