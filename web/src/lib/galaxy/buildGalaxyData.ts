// 從 courses.json（export_web_data.py 產生）彙整成星系要的資料：同課名合併成一筆。
// 之後如果有現成的 galaxyData.json，星系直接吃那份，這支就用不到。
import { SLOTS, WEEKDAYS, type Course } from '../courseLogic'
import { subtopicOf, topicOf } from '../topics'
import { classifyTopic } from './classify'
import type { GalaxyCourse } from './topics'

/** 「HH:MM」→ 分鐘；格式不對是 null */
function toMinutes(t: string | null): number | null {
  const m = t?.match(/^(\d{1,2}):(\d{2})$/)
  return m ? Number(m[1]) * 60 + Number(m[2]) : null
}

/** 課名比對用：去掉空白、全形半形括號差異，避免同一門課因為空格分成兩筆 */
export function nameKey(name: string): string {
  return name.replace(/[\s　]/g, '').replace(/（/g, '(').replace(/）/g, ')')
}

export function buildGalaxyData(courses: Course[], classify: (name: string) => number = classifyTopic): GalaxyCourse[] {
  const groups = new Map<string, Course[]>()
  for (const c of courses) {
    const name = c.course_name?.trim()
    if (!name) continue
    const key = nameKey(name)
    const g = groups.get(key)
    if (g) g.push(c)
    else groups.set(key, [c])
  }

  const out: GalaxyCourse[] = []
  for (const group of groups.values()) {
    const name = group[0].course_name!.trim()
    const dates = new Set(group.flatMap((c) => c.dates))
    const districts = [...new Set(group.map((c) => c.district).filter(Boolean))]
    const days = new Set(group.flatMap((c) => c.weekday))
    const slots = new Set(group.map((c) => c.time_slot).filter((s) => s !== null))
    const minutes = group
      .map((c) => {
        const s = toMinutes(c.start_time)
        const e = toMinutes(c.end_time)
        return s !== null && e !== null && e > s ? e - s : null
      })
      .find((m) => m !== null) ?? null
    out.push({
      name,
      topic: classify(name),
      domain: topicOf(group[0]),
      subtopic: subtopicOf(group[0]),
      // 沒寫日期的課至少算 1 堂，星系上才看得到
      sessions: Math.max(1, dates.size),
      districts,
      weekdays: WEEKDAYS.filter((d) => days.has(d)).join(''),
      timeSlots: (['morning', 'afternoon', 'evening'] as const).filter((s) => slots.has(s)).map((s) => SLOTS[s]),
      minutes,
    })
  }
  return out
}
