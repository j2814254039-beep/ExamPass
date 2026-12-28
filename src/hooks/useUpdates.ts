import { useState, useRef, useCallback, useEffect } from 'react'
import { loadUpdates, shouldShowAnnouncement, updateKey, isNewer } from '../features/updates/updates.ts'
import type { UpdatePrefs } from '../type/updates.ts'
import { publishedVersion } from '../api/updates.ts'

declare const __APP_VERSION__: string

export const current = __APP_VERSION__

type CheckResult = { status: 'idle' | 'checking' | 'failed' } | { status: 'done'; latest: string }

export function useUpdates() {
  // This device's network consent stays out of exported study backups.
  const [prefs, setPrefs] = useState(loadUpdates)
  const [result, setResult] = useState<CheckResult>({ status: 'idle' })
  const [storageError, setStorageError] = useState(false)
  const [announcementVisible,setAnnouncementVisible]=useState(()=>shouldShowAnnouncement(prefs,current))
  const state = useRef(prefs)
  const inFlight = useRef(false)
  const change = useCallback((patch: Partial<UpdatePrefs>) => {
    const next = { ...state.current, ...patch }
    state.current = next
    setPrefs(next)
    try {
      localStorage.setItem(updateKey, JSON.stringify(next))
      setStorageError(false)
    } catch {
      setStorageError(true)
    }
  }, [])
  const check = useCallback(async () => {
    if (inFlight.current) return
    inFlight.current = true
    setResult({ status: 'checking' })
    try {
      const latest = await publishedVersion()
      setResult({ status: 'done', latest })
    } catch {
      setResult({ status: 'failed' })
    } finally {
      inFlight.current = false
    }
  }, [])
  useEffect(() => {
    if (prefs.auto) void check()
  }, [prefs.auto, check])
  const dismissAnnouncement=useCallback((permanent=false)=>{
    setAnnouncementVisible(false)
    if(permanent)change({announcementDismissed:current})
  },[change])
  const showAnnouncement=useCallback(()=>setAnnouncementVisible(true),[])
  const latest = result.status === 'done' ? result.latest : ''
  const available = isNewer(latest, current)
  return { prefs, status: result.status, latest, storageError, available, check, change, announcementVisible, dismissAnnouncement, showAnnouncement }
}
