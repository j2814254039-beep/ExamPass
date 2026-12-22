import { useState } from 'react'
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Eye,
  LoaderCircle,
  RotateCcw,
  Square,
  X,
  XCircle,
} from 'lucide-react'
import type { BackgroundTask } from './tasks.ts'

export function TaskDock({
  tasks,
  onStop,
  onRetry,
  onRemove,
  onReview,
  onSave,
}: {
  tasks: BackgroundTask[]
  onStop: (id: string) => void
  onRetry: (id: string) => void
  onRemove: (id: string) => void
  onReview: (task: BackgroundTask) => void
  onSave: (task: BackgroundTask) => void
}) {
  const [expanded, setExpanded] = useState(true)
  if (!tasks.length) return null

  const runningCount = tasks.filter((t) => t.status === 'running' || t.status === 'organizing').length
  const primary = tasks[0]
  const primaryDone = primary.states.filter((s) => s.status === 'done').length
  const primaryActive = primary.states.filter((s) => s.status === 'running').length
  const primaryWorking = primary.status === 'running' || primary.status === 'organizing'

  return (
    <aside className="task-dock" aria-label="后台出题任务状态">
      <div className="task-dock-head between" onClick={() => setExpanded((v) => !v)}>
        <div className="row">
          {runningCount > 0 ? (
            <LoaderCircle size={18} className="spin good-blue" />
          ) : primary.status === 'done' || (primary.status === 'partial' && primary.questionCount > 0) ? (
            <CheckCircle2 size={18} className="good" />
          ) : (
            <XCircle size={18} className="bad" />
          )}
          <div className="dock-title">
            <strong>
              {primary.status === 'organizing'
                ? '正在全局整理章节与知识点…'
                : runningCount > 0
                  ? `后台并发处理中（${primaryDone}/${primary.jobs.length}）`
                  : primary.status === 'done'
                    ? `已完成 · ${primary.questionCount} 道题`
                    : primary.status === 'partial'
                      ? `部分完成 · ${primary.questionCount} 道题`
                      : '后台任务未完成'}
            </strong>
            <small>
              {primaryWorking
                ? `${primary.name}${primary.status === 'running' && primaryActive > 1 ? ` · ${primaryActive} 路并发` : ''}`
                : primary.name}
            </small>
          </div>
        </div>
        <button
          type="button"
          className="icon"
          aria-label={expanded ? '收起任务状态' : '展开任务状态'}
        >
          {expanded ? <ChevronDown size={18} /> : <ChevronUp size={18} />}
        </button>
      </div>

      {expanded && (
        <div className="task-dock-body stack">
          {tasks.map((task) => {
            const done = task.states.filter((s) => s.status === 'done').length
            const active = task.states.filter((s) => s.status === 'running').length
            const failed = task.states.filter((s) => s.status === 'error').length
            const working = task.status === 'running' || task.status === 'organizing'
            const canSave = !working && task.questionCount > 0
            return (
              <div key={task.id} className="dock-task stack">
                <div className="between">
                  <div className="dock-task-name">
                    <strong>{task.name}</strong>
                    <small>
                      {task.status === 'organizing'
                        ? `题目已提取（${task.questionCount} 题），正在统一归类章节…`
                        : task.status === 'running'
                          ? `已完成 ${done}/${task.jobs.length}${active ? ` · ${active} 个并行请求中` : ''}`
                          : task.status === 'done'
                            ? `全部完成 · 共 ${task.questionCount} 题${task.sections ? '（已自动归纳章节）' : ''}`
                            : task.status === 'partial'
                              ? `完成 ${done}/${task.jobs.length} · 已得 ${task.questionCount} 题`
                              : task.error || '任务未完成'}
                    </small>
                  </div>
                  {!working && (
                    <button
                      type="button"
                      className="icon"
                      aria-label={'关闭任务 ' + task.name}
                      onClick={() => onRemove(task.id)}
                    >
                      <X size={16} />
                    </button>
                  )}
                </div>

                <progress value={done} max={Math.max(1, task.jobs.length)} />

                {task.jobs.length > 1 && (
                  <details>
                    <summary>查看各文件进度（{done}/{task.jobs.length}）</summary>
                    <div className="dock-jobs stack">
                      {task.jobs.map((job, i) => {
                        const s = task.states[i]
                        return (
                          <div key={i} className="dock-job between">
                            <span>{job.label}</span>
                            <span
                              className={
                                s?.status === 'done'
                                  ? 'good'
                                  : s?.status === 'error'
                                    ? 'bad'
                                    : 'muted'
                              }
                            >
                              {s?.status === 'running' && '并发处理中…'}
                              {s?.status === 'pending' && '排队中'}
                              {s?.status === 'done' && `${s.result.questions.length} 题`}
                              {s?.status === 'error' && s.error}
                            </span>
                          </div>
                        )
                      })}
                    </div>
                  </details>
                )}

                {task.error && !working && <p role="alert">{task.error}</p>}

                <div className="row dock-actions">
                  {task.status === 'running' && (
                    <button type="button" className="outline" onClick={() => onStop(task.id)}>
                      <Square size={14} />
                      停止剩余
                    </button>
                  )}
                  {!working && (failed > 0 || done < task.jobs.length) && (
                    <button type="button" className="outline" onClick={() => onRetry(task.id)}>
                      <RotateCcw size={15} />
                      重试未完成
                    </button>
                  )}
                  {canSave && (
                    <>
                      <button type="button" className="outline" onClick={() => onReview(task)}>
                        <Eye size={15} />
                        核对题目
                      </button>
                      <button type="button" className="solid" onClick={() => onSave(task)}>
                        保存并练习
                        <ChevronRight size={16} />
                      </button>
                    </>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </aside>
  )
}
