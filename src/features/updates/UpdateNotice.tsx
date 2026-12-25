import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowUpRight, BellRing, RefreshCw } from 'lucide-react'
import { native } from '../../core/device.ts'
import {
  downloadPage,
  due,
  isNewer,
  loadUpdates,
  publishedVersion,
  updateKey,
  type UpdatePrefs,
} from './updates.ts'

declare const __APP_VERSION__: string
const current = __APP_VERSION__

export function useUpdates() {
  // This device's network consent stays out of exported study backups.
  const [prefs, setPrefs] = useState(loadUpdates)
  const [checking, setChecking] = useState(false)
  const [storageError, setStorageError] = useState(false)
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
    setChecking(true)
    const attempt = Date.now()
    change({ attempt })
    try {
      const latest = await publishedVersion()
      change({ latest, checked: attempt })
    } catch {
      // A failed attempt still counts toward the daily limit. Retain the last known version.
    } finally {
      inFlight.current = false
      setChecking(false)
    }
  }, [change])
  useEffect(() => {
    if (!prefs.auto) return
    const maybeCheck = () => {
      if (document.visibilityState === 'visible' && due(state.current, Date.now())) void check()
    }
    maybeCheck()
    document.addEventListener('visibilitychange', maybeCheck)
    return () => document.removeEventListener('visibilitychange', maybeCheck)
  }, [prefs.auto, check])
  const available = isNewer(prefs.latest, current)
  return { prefs, checking, storageError, available, check, change }
}

type Props = { updates: ReturnType<typeof useUpdates> }

function DownloadLink({ label }: { label: string }) {
  return (
    <a
      href={downloadPage}
      target={native ? '_self' : '_blank'}
      rel="noopener noreferrer"
      className="update-link"
    >
      {label}
      <ArrowUpRight size={17} aria-hidden="true" />
    </a>
  )
}

export function UpdateNotice({ updates }: Props) {
  const { prefs, available, change } = updates
  if (!prefs.auto || !available || prefs.skipped === prefs.latest) return null
  return (
    <aside className="update-notice" aria-label="发现新版本">
      <strong>
        <BellRing size={18} aria-hidden="true" />
        ExamPass {prefs.latest} 已发布
      </strong>
      <div className="update-options">
        <DownloadLink label="前往下载" />
        <button className="link" onClick={() => change({ skipped: prefs.latest })}>
          跳过此版本
        </button>
      </div>
    </aside>
  )
}

export function UpdateSettings({ updates }: Props) {
  const { prefs, checking, storageError, available, check, change } = updates
  const failed = !checking && prefs.attempt !== prefs.checked
  return (
    <section className="card update-settings" aria-label="应用更新">
      <div className="update-line">
        <div>
          <h2>应用更新</h2>
          <small>当前版本 {current}</small>
        </div>
        <button className="outline" disabled={checking} onClick={check}>
          <RefreshCw size={16} aria-hidden="true" />
          {checking ? '检查中…' : '立即检查'}
        </button>
      </div>
      <div role="status">
        {failed ? (
          <p>暂时无法检查更新，可稍后重试或直接查看下载页。</p>
        ) : (
          !checking &&
          prefs.checked > 0 && (
            <p>
              {available
                ? '发现新版本 ' + prefs.latest
                : current === prefs.latest
                  ? '当前已是最新版本'
                  : '本机版本高于下载页版本 ' + prefs.latest}
              {available && prefs.latest === prefs.skipped ? '，已跳过此版本的首页提醒' : ''}
            </p>
          )
        )}
        {!checking && (failed || available) && <DownloadLink label={failed ? '打开下载页' : '前往下载'} />}
      </div>
      <label className="update-toggle">
        <input
          type="checkbox"
          aria-describedby="update-privacy"
          checked={prefs.auto}
          onChange={(e) => change({ auto: e.currentTarget.checked })}
        />
        自动检查更新
      </label>
      <p id="update-privacy">打开应用或回到前台时，每 24 小时最多检查一次。首页会提醒你，下载前由你确认。</p>
      <small>检查时只向 orzzz.ltd 查询版本，不发送题库、笔记或 API Key。</small>
      {storageError && <p role="alert">设备无法保存更新偏好，本次更改仅在当前页面有效。</p>}
    </section>
  )
}
