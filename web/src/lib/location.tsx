// 使用者目前位置：按了「用我現在的位置」才問瀏覽器，位置只留在這台手機（sessionStorage），不送到任何地方。
import { createContext, type ReactNode, useCallback, useContext, useState } from 'react'
import type { LatLng } from './geo'

export type LocStatus = 'idle' | 'locating' | 'ok' | 'denied' | 'error'
interface Loc { me: LatLng | null; status: LocStatus; locate: () => void; clear: () => void }

const KEY = 'leling.me'
const Ctx = createContext<Loc>({ me: null, status: 'idle', locate: () => {}, clear: () => {} })

function saved(): LatLng | null {
  try {
    const v = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as LatLng | null
    return v && typeof v.lat === 'number' && typeof v.lng === 'number' ? v : null
  } catch {
    return null
  }
}

export function LocationProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<LatLng | null>(saved)
  const [status, setStatus] = useState<LocStatus>(() => (saved() ? 'ok' : 'idle'))

  const locate = useCallback(() => {
    if (!('geolocation' in navigator)) { setStatus('error'); return }
    setStatus('locating')
    navigator.geolocation.getCurrentPosition(
      (p) => {
        const v = { lat: p.coords.latitude, lng: p.coords.longitude }
        sessionStorage.setItem(KEY, JSON.stringify(v))
        setMe(v)
        setStatus('ok')
      },
      (e) => setStatus(e.code === e.PERMISSION_DENIED ? 'denied' : 'error'),
      { enableHighAccuracy: false, timeout: 15000, maximumAge: 300000 },
    )
  }, [])
  const clear = useCallback(() => { sessionStorage.removeItem(KEY); setMe(null); setStatus('idle') }, [])

  return <Ctx.Provider value={{ me, status, locate, clear }}>{children}</Ctx.Provider>
}

export const useMyLocation = () => useContext(Ctx)
