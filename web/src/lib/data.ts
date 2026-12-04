// 讀資料：現在是 export_web_data.py 產生的靜態 JSON（public/data/），之後換成 Supabase 只要改這個檔。
import { useEffect, useState } from 'react'
import type { Course } from './courseLogic'

export interface MapDistrict {
  name: string
  bbox: [number, number, number, number]
  label: [number, number]
  areas: string[]
  lines: string[]
}
export interface TainanMap { width: number; height: number; districts: MapDistrict[] }
export interface Meta {
  updated: string; neighbors: Record<string, string[]>
  /** 每區地圖泡泡放的位置（那區樂齡中心的 [lat, lng]） */
  anchors?: Record<string, [number, number]>
}
export interface AppData { courses: Course[]; meta: Meta; map: TainanMap }

let cache: Promise<AppData> | null = null

function load(): Promise<AppData> {
  const get = <T,>(f: string): Promise<T> => fetch(`/data/${f}`).then((r) => {
    if (!r.ok) throw new Error(`${f}: ${r.status}`)
    return r.json() as Promise<T>
  })
  cache ??= Promise.all([get<Course[]>('courses.json'), get<Meta>('meta.json'), get<TainanMap>('tainan_map.json')])
    .then(([courses, meta, map]) => ({ courses, meta, map }))
  return cache
}

export function useAppData(): { data: AppData | null; error: string | null } {
  const [data, setData] = useState<AppData | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    load().then(setData, (e: Error) => setError(e.message))
  }, [])
  return { data, error }
}
