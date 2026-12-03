// 「依地區找課」的判斷：看哪些區、分段、查無結果時的放寬建議。從 app.py 的路徑 B 一對一翻過來，純函式方便測試。
import { applyFilters, compareCourses, type Course, type Filters } from './courseLogic'

export interface Place {
  home: string | null    // 我住的區
  all: boolean           // 看全台南的課（有選住的區才有意義）
  picked: string | null  // 地圖上點的區
}

export interface Section { title: string; rows: Course[] }

export function scope(p: Place, neighbors: Record<string, string[]>) {
  const near = new Set(p.home ? neighbors[p.home] ?? [] : [])
  const mine = new Set(p.home ? [p.home, ...near] : [])
  // 列表看哪些區：點了地圖上的區＝只看那區；還沒選住的區或開了「看全台南的課」＝全部（null）；預設＝住的區＋鄰近區
  const area: Set<string> | null = p.picked ? new Set([p.picked]) : p.all || !p.home ? null : mine
  return { near, mine, area }
}

export function areaView(courses: Course[], f: Filters, p: Place, neighbors: Record<string, string[]>, today: string) {
  const { near, mine, area } = scope(p, neighbors)
  const hits = applyFilters(courses, f, today)             // 確定符合：地圖數字、門數只算這些
  const unsure = applyFilters(courses, f, today, 'maybe')  // 沒寫星期或時間、無法確定的課
  const counts: Record<string, number> = {}
  for (const c of hits) counts[c.district] = (counts[c.district] ?? 0) + 1

  const inView = (rows: Course[]) =>
    rows.filter((c) => !area || area.has(c.district)).sort((a, b) => compareCourses(a, b, today))
  const sectioned = (rows: Course[]): Section[] => {
    if (p.picked) return [{ title: p.picked, rows }]
    if (!p.home) return [{ title: '全台南', rows }]
    const out = [
      { title: p.home, rows: rows.filter((c) => c.district === p.home) },
      { title: '鄰近區', rows: rows.filter((c) => near.has(c.district)) },
    ]
    if (!area) out.push({ title: '其他區', rows: rows.filter((c) => !mine.has(c.district)) })
    return out
  }
  const shown = inView(hits)
  const shownUnsure = inView(unsure)
  const where = p.picked ? `只看${p.picked}` : !area ? '全台南' : `${p.home}和鄰近區`
  // 地圖預設放大到住的區和鄰近區（加上點選的區）；看全台南時看全圖
  const focus = area ? new Set([...mine, ...area]) : null
  return {
    near, mine, area, counts, shown, shownUnsure, where, focus,
    sections: sectioned(shown), unsureSections: sectioned(shownUnsure),
  }
}

export interface Relax {
  label: string
  n: number
  change: Partial<Filters> & { district?: null; all?: boolean }
}

/** 查無結果時：「只放寬一個條件」各有幾門，0 門的不列（app.py 的 relax_ 那段） */
export function relaxOptions(courses: Course[], f: Filters, p: Place, neighbors: Record<string, string[]>, today: string): Relax[] {
  const { mine, area } = scope(p, neighbors)
  const count = (a: Set<string> | null, change: Partial<Filters> = {}) =>
    applyFilters(courses, { ...f, ...change }, today).filter((c) => !a || a.has(c.district)).length
  const here = p.picked ? '同區' : ''
  const out: Relax[] = []
  if (p.picked && p.home) out.push({ label: `${p.home}和鄰近區`, n: count(mine), change: { district: null, all: false } })
  if (area) out.push({ label: '全台南', n: count(null), change: { district: null, all: true } })
  for (const [key, label] of [['weekday', '其他星期'], ['slot', '其他時段'], ['topic', '其他主題']] as const) {
    if (f[key].length) out.push({ label: here + label, n: count(area, { [key]: [] }), change: { [key]: [] } })
  }
  if (f.status.length) out.push({ label: here + '不限狀態', n: count(area, { status: [] }), change: { status: [] } })
  if (!f.ended) out.push({ label: here + '已結束的課', n: count(area, { ended: true }), change: { ended: true } })
  return out.filter((o) => o.n)
}
