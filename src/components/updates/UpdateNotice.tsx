import { type useUpdates, current } from '../../hooks/useUpdates.ts'
import { downloadPage, installerURL, repositories, isNewer } from '../../features/updates/updates.ts'
import { native, nativePlatform } from '../../api/device.ts'
import { ArrowUpRight, BellRing, Download, RefreshCw, Megaphone, History, ChevronDown } from 'lucide-react'
import { releaseNotes, releaseFor } from '../../features/updates/releaseNotes.ts'
import type { ReleaseNote } from '../../type/updates.ts'
import { useState } from 'react'
import { Panel } from '../common/Panel.tsx'

type Props = { updates: ReturnType<typeof useUpdates> }

function UpdateLink({ label, href = downloadPage }: { label: string; href?: string }) {
  return (
    <a href={href} target={native ? '_self' : '_blank'} rel="noopener noreferrer" className="update-link">
      {label}
      <ArrowUpRight size={17} aria-hidden="true" />
    </a>
  )
}

function InstallUpdate({ version }: { version: string }) {
  const platform = nativePlatform ?? (/Android/i.test(navigator.userAgent) ? 'android'
    : /Windows NT/i.test(navigator.userAgent) ? 'windows' : undefined)
  if (!platform) return <>
    <UpdateLink label="下载 Android 版" href={installerURL(version, 'android')} />
    <UpdateLink label="下载 Windows 版" href={installerURL(version, 'windows')} />
  </>
  return (
    <a className="update-install" href={installerURL(version, platform)}
      target={native ? '_self' : '_blank'} rel="noopener noreferrer">
      <Download size={17} aria-hidden="true" />立即更新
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
        <InstallUpdate version={latest} />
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
  const releases = releaseNotes.filter(r => !isNewer(r.version, current))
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
        {failed && <UpdateLink label="打开下载页" />}
        {available && <>
          <InstallUpdate version={latest} />
          <UpdateLink label="备用下载页" />
          <small>下载完成后，请打开安装包并按系统提示确认安装。</small>
        </>}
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
      <details id="update-log" className="update-log">
        <summary>
          <History size={17} aria-hidden="true" />
          <strong>版本更新记录</strong>
          <small>{releases.length} 个版本</small>
          <ChevronDown size={18} aria-hidden="true" />
        </summary>
        <div className="stack">
          {releases.map(r => (
            <details key={r.version} className="release-entry" open={r.version === current}>
              <summary>
                <span className="release-version">{r.version}</span>
                <strong>{r.title}</strong>
                {r.version === current && <span className="badge">当前版本</span>}
              </summary>
              <ReleaseChanges release={r} />
            </details>
          ))}
        </div>
      </details>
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
