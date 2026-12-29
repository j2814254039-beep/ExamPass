import { useEffect, useState, useSyncExternalStore } from 'react'
import { ChevronDown, LoaderCircle, Square } from 'lucide-react'
import type { Usage } from '../../type/usage.ts'
import {
  activeConnections, stopAllConnections, stopConnection, subscribeConnections,
} from '../../features/ai/connections.ts'

function Elapsed({ since }: { since: number }) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])
  return <time>{Math.max(0, Math.floor((now - since) / 1000))} 秒</time>
}

function ActivityRow({ row, count, detail }: { row: Usage; count: number; detail?: string }) {
  const label = row.purpose + (row.question != null ? ' · 第 ' + (row.question + 1) + ' 题' : '') +
    (count > 1 ? ' · ' + count + ' 路' : '')
  return (
    <div className="ai-activity-row">
      <LoaderCircle className="ai-activity-spin" size={17} aria-hidden="true" />
      <span title={detail}>{label}{detail && <small>{detail}</small>}</span>
      <Elapsed since={row.started} />
      <button type="button" aria-label={'停止' + label} onClick={() => stopConnection(row.id)}>
        <Square size={12} fill="currentColor" aria-hidden="true" />停止
      </button>
    </div>
  )
}

export function AiActivity({ describe }: { describe?: (row: Usage) => string | undefined }) {
  const groups = useSyncExternalStore(subscribeConnections, activeConnections)
  const [expanded, setExpanded] = useState(false)
  useEffect(() => { if (groups.length < 2) setExpanded(false) }, [groups.length])
  if (!groups.length) return null
  return (
    <section className="ai-activity" aria-label="进行中的 AI 任务">
      {groups.length === 1 ? <ActivityRow {...groups[0]} /> : (
        <>
          <div className="ai-activity-row">
            <button type="button" className="ai-activity-toggle" aria-expanded={expanded}
              onClick={() => setExpanded(!expanded)}>
              {groups.length} 个 AI 任务进行中 <ChevronDown size={16} aria-hidden="true" />
            </button>
            <button type="button" onClick={stopAllConnections}>全部停止</button>
          </div>
          {expanded && <div className="ai-activity-list">
            {groups.map(group => <ActivityRow key={group.row.id} {...group}
              detail={describe?.(group.row) || group.row.section || group.row.model} />)}
          </div>}
        </>
      )}
    </section>
  )
}
