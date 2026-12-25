import { releaseNotes, releaseFor, type ReleaseNote } from './releaseNotes.ts'
import { Panel } from '../../shared/Panels.tsx'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowUpRight, BellRing, RefreshCw, History, Megaphone } from 'lucide-react'
import { native } from '../../core/device.ts'
import {
  downloadPage,
  repositories,
  isNewer,
  loadUpdates,
  shouldShowAnnouncement,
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

type Props = { updates: ReturnType<typeof useUpdates> }

function UpdateLink({ label, href = downloadPage }: { label: string; href?: string }) {
  return (
    <a href={href} target={native ? '_self' : '_blank'} rel="noopener noreferrer" className="update-link">
      {label}
      <ArrowUpRight size={17} aria-hidden="true" />
    </a>
  )
}

export function UpdateNotice({ updates, openLog }: Props & {openLog?:()=>void}) {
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
        {openLog&&<button type="button" className="link" onClick={openLog}>更新日志</button>}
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
    <section id="update-center" className="card stack update-settings" aria-label="应用更新">
      <div className="update-line">
        <div>
          <h2>更新日志与公告</h2>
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
      <div className="between update-announcement-actions">
        <small>{prefs.announcementDismissed===current?'本版本启动公告已关闭，下次版本更新时重新显示。':'每次启动显示当前版本公告。'}</small>
        <button type="button" className="outline" onClick={updates.showAnnouncement}><Megaphone size={16}/>查看本版公告</button>
      </div>
      <div className="stack update-log">
        <h3><History size={17}/> 版本更新记录</h3>
        {releaseNotes.filter(r=>!isNewer(r.version,current)).map((r,i)=><details key={r.version} className="release-entry" open={i===0||undefined}>
          <summary><span className="release-version">{r.version}</span><strong>{r.title}</strong>{r.version===current&&<span className="badge">当前版本</span>}</summary>
          <ReleaseChanges release={r}/>
        </details>)}
      </div>
      {storageError && <p role="alert">设备无法保存更新偏好，本次更改仅在当前页面有效。</p>}
    </section>
  )
}

function ReleaseChanges({release}:{release:ReleaseNote}){
  return <div className="stack release-changes">
    {!!release.added.length&&<div><h4>新增与优化</h4><ul>{release.added.map((change,i)=><li key={i}>{change}</li>)}</ul></div>}
    {!!release.fixed.length&&<div><h4>修复</h4><ul>{release.fixed.map((change,i)=><li key={i}>{change}</li>)}</ul></div>}
  </div>
}
export function AnnouncementDialog({updates,openLog}:Props&{openLog:()=>void}){
  const [dontShow,setDontShow]=useState(false)
  if(!updates.announcementVisible)return null
  const release=releaseFor(current)
  const close=()=>updates.dismissAnnouncement(dontShow)
  return <Panel title="ExamPass 版本公告" close={close}>
    <div className="stack version-announcement">
      <div className="announcement-version"><Megaphone size={24}/><div><small>当前版本 · {current}</small><h3>{release?.title||'欢迎使用 ExamPass'}</h3></div></div>
      <p>{release?.announcement||'已进入新版本。请在设置中查看更新记录。'}</p>
      {release&&<ReleaseChanges release={{...release,added:release.added.slice(0,3),fixed:release.fixed.slice(0,2)}}/>}
      <label className="row check-row"><input type="checkbox" checked={dontShow} onChange={e=>setDontShow(e.target.checked)}/>本版本不再显示（升级后重新提示）</label>
      <div className="between announcement-actions">
        <button type="button" className="outline" onClick={()=>{close();openLog()}}>查看完整更新日志</button>
        <button type="button" className="solid" onClick={close}>我知道了</button>
      </div>
    </div>
  </Panel>
}
