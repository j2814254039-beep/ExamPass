import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowUpRight, BellRing, RefreshCw } from 'lucide-react'
import { native } from '../../core/device.ts'
import {
  downloadPage,
  repositories,
  isNewer,
  loadUpdates,
  publishedVersion,
  updateKey,
  type UpdatePrefs,
} from './updates.ts'

declare const __APP_VERSION__: string
const current = __APP_VERSION__

type CheckResult = { status: 'idle' | 'checking' | 'failed' } | { status: 'done'; latest: string }

export function useUpdates() {
  // This device's network consent stays out of exported study backups.
  const [prefs, setPrefs] = useState(loadUpdates)
  const [result, setResult] = useState<CheckResult>({ status: 'idle' })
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
  const latest = result.status === 'done' ? result.latest : ''
  const available = isNewer(latest, current)
  return { prefs, status: result.status, latest, storageError, available, check, change }
}

type Props = { updates: ReturnType<typeof useUpdates> }

function UpdateLink({ label, href = downloadPage }: { label: string; href?: string }) {
  return (
    <a href={href} target={native ? '_self' : '_blank'} rel="noopener noreferrer" className="update-link">
      {label}
      <ArrowUpRight size={17} aria-hidden="true" />
    </a>
  )
}

export function UpdateNotice({ updates }: Props) {
  const { prefs, latest, available, change } = updates
  if (!prefs.auto || !available || prefs.skipped === latest) return null
  return (
    <aside className="update-notice" aria-label="发现新版本">
      <strong>
        <BellRing size={18} aria-hidden="true" />
        ExamPass {latest} 已发布
      </strong>
      <div className="update-options">
        <UpdateLink label="前往下载" />
        <button className="link" onClick={() => change({ skipped: latest })}>
          跳过此版本
        </button>
      </div>
    </aside>
  )
}

export function UpdateSettings({ updates }: Props) {
  const { prefs, status, latest, storageError, available, check, change } = updates
  const checking = status === 'checking'
  const failed = status === 'failed'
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
        {checking && <p>正在查询下载站版本…</p>}
        {failed && <p className="bad">暂时无法检查更新，可稍后重试或直接查看下载页。</p>}
        {status === 'done' && (
          <p className={current === latest ? 'good' : 'bad'}>
            {available
              ? '发现新版本 ' + latest
              : current === latest
                ? '当前已是最新版本'
                : '本机版本高于下载页版本 ' + latest + '，无需降级'}
            {available && prefs.auto && latest === prefs.skipped ? '，已跳过此版本的首页提醒' : ''}
          </p>
        )}
        {(failed || available) && <UpdateLink label={failed ? '打开下载页' : '前往下载'} />}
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
      <p id="update-privacy">每次启动时检查一次，有新版会在首页提醒你，不会自动下载。</p>
      <small>检查时只向 orzzz.ltd 查询版本，不发送题库、笔记或 API Key。</small>
      <div className="update-options update-projects">
        <span>备用项目地址</span>
        {Object.entries(repositories).map(([label, href]) => (
          <UpdateLink key={label} label={label} href={href} />
        ))}
      </div>
      {storageError && <p role="alert">设备无法保存更新偏好，本次更改仅在当前页面有效。</p>}
    </section>
  )
}
