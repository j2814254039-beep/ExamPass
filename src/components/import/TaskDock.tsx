import type { BackgroundTask } from '../../type/tasks.ts'
import type { Usage } from '../../type/usage.ts'
import { useState } from 'react'
import { isImportRunning } from '../../features/import/tasks.ts'
import { CharacterLoader } from '../themes/Motion.tsx'
import { CheckCircle2, XCircle, ChevronDown, ChevronUp, X, Square, RotateCcw, Eye, ChevronRight } from 'lucide-react'
import { money } from '../../features/usage/usage.ts'

function pureMaterial(task: BackgroundTask) {
  return task.states.every(s => s.status === 'done' && s.result.materialOnly)
}

export function TaskDock({
  accounts,
  usage,
  tasks,
  onStop,
  onRetry,
  onRetryAnswers,
  onMaterial,
  onRemove,
  onReview,
  onSave,
}: {
  accounts: string[]
  usage: Usage[]
  tasks: BackgroundTask[]
  onStop: (id: string) => void
  onMaterial: (task: BackgroundTask) => void
  onRetryAnswers: (id: string) => void
  onRetry: (id: string) => void
  onRemove: (id: string) => void
  onReview: (task: BackgroundTask, merge?: boolean) => void
  onSave: (task: BackgroundTask) => void
}) {
  const [expanded, setExpanded] = useState(true)
  if (!tasks.length) return null

  const runningCount = tasks.filter(isImportRunning).length
  const primary = tasks[0]
  const primaryDone = primary.states.filter((s) => s.status === 'done').length
  const primaryActive = primary.states.filter((s) => s.status === 'running').length
  const primaryWorking = isImportRunning(primary)

  return (
    <aside className="task-dock" aria-label="后台出题任务状态">
      <div className="task-dock-head between" onClick={() => setExpanded((v) => !v)}>
        <div className="row" data-pose={runningCount ? 'write' : primary.questionCount ? 'cheer' : 'oops'}>
          {runningCount > 0 ? (
            <CharacterLoader size={18} className="good-blue"/>
          ) : pureMaterial(primary) || primary.status === 'done' || (primary.status === 'partial' && primary.questionCount > 0) ? (
            <CheckCircle2 size={18} className="good" />
          ) : (
            <XCircle size={18} className="bad" />
          )}
          <div className="dock-title">
            <strong>
              {primary.status === 'planning'
                ? '正在识别课程章节大纲…'
                : primary.status === 'retrying'
                  ? `正在补提未出题文件（${primary.retriedFiles.length} 份）…`
                  : primary.status === 'answering' && primary.answerProgress
                    ? `正在补充答案（${primary.answerProgress?.checked}/${primary.answerProgress?.total}）`
                  : primary.status === 'organizing'
                    ? '正在整理章节并生成复习资料…'
                    : runningCount > 0
                      ? `后台并发处理中（${primaryDone}/${primary.jobs.length}）`
                      : pureMaterial(primary) ? '已识别为纯资料' : primary.status === 'done'
                        ? `已完成 · ${primary.questionCount} 道题`
                        : primary.status === 'partial'
                          ? `已完成 · ${primary.questionCount} 道题`
                          : primary.status === 'stopped' ? '任务已停止' : '本次任务没有可保存的题目'}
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
            const working = isImportRunning(task)
            const answers = task.answerProgress
            const remaining = answers ? answers.total - answers.filled : 0
            const missing = task.plan.merge && !accounts.includes(task.plan.merge.account)
            const canSave = !working && task.questionCount > 0
            return (
              <div key={task.id} className="dock-task stack">
                <div className="between">
                  <div className="dock-task-name">
                    <strong>{missing ? '原库已删除，将新建题库' : task.plan.merge ? '合并到「' + task.name + '」' : task.name}</strong>
                    {!!task.splitCount && <small>触发长度限制，已拆分 {task.splitCount} 批重试</small>}
                    <small>任务消费 · {money(usage.filter(r => r.bankId === task.id))}</small>
                    <small>
                      {task.status === 'planning'
                        ? '正在分析所有文件骨架，先锁定标准章节大纲…'
                        : task.status === 'retrying'
                          ? `对 ${task.retriedFiles.length} 份首轮未出题文件进行第二轮 AI 补提…`
                          : task.status === 'answering' && answers
                            ? `已核对原文，正在为 ${answers?.total} 道缺答题分批补答…`
                          : task.status === 'organizing'
                            ? `已提取 ${task.questionCount} 题，正在归纳章节并同步产出资料文档…`
                            : task.status === 'running'
                              ? `已完成 ${done}/${task.jobs.length}${task.syllabus?.length ? ` · 已定 ${task.syllabus.length} 章` : ''}${active ? ` · ${active} 个并行请求中` : ''}`
                              : task.questionCount > 0
                                ? `共提取 ${task.questionCount} 题${task.syllabus?.length ? ` · ${task.syllabus.length} 个标准章节` : task.sections ? ' · 已自动归类章节' : ''}`
                                : '未提取到可练习的题目'}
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

                {task.status === 'answering' && answers
                  ? <progress value={answers.checked} max={answers.total} />
                  : <progress value={done} max={Math.max(1, task.jobs.length)} />}
                {answers && <small>
                  AI 已补答 {answers.filled} 题{!working && remaining > 0 && `，仍有 ${remaining} 题待补充，可直接保存原题`}
                  {answers.held > 0 && `，另有 ${answers.held} 题的出处需要核对，已跳过`}
                  {answers.splits > 0 && `，因长度限制拆分 ${answers.splits} 批`}
                </small>}
                {task.status === 'partial' && task.plan.generateMissingAnswers &&
                  task.compiled?.questions.some(q=>q.answer.origin==='missing') &&
                  <small>部分批次尚未完成，暂未自动补答。完成提取后再核对整份资料。</small>}

                {task.jobs.length > 1 && (
                  <details>
                    <summary>查看各文件进度（{done}/{task.jobs.length}）</summary>
                    <div className="dock-jobs stack">
                      {task.jobs.map((job, i) => {
                        const s = task.states[i]
                        return (
                          <div key={i} className="dock-job">
                            <div className="between">
                            <span>{job.label}</span>
                            <span
                              className={
                                s?.status === 'done' && s.result.questions.length > 0
                                  ? 'good'
                                  : 'muted'
                              }
                            >
                              {s?.status === 'running' && '处理中…'}
                              {s?.status === 'pending' && '排队中'}
                              {s?.status === 'done' &&
                                (s.result.questions.length > 0
                                  ? `${s.result.questions.length} 题`
                                  : '未提取到内容')}
                              {s?.status === 'error' && '待重试'}
                            </span>
                            </div>
                            {s?.status === 'error' && <small className="dock-job-reason">{s.error}</small>}
                            {s?.status === 'done' && !s.result.questions.length && (
                              <small className="dock-job-reason">
                                {s.result.review[0]?.reason || s.result.notice || '模型未返回可用题目。'}
                              </small>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  </details>
                )}

                {!working && failed > 0 && (
                  <p className="soft-note" role="alert">
                    {failed} 个请求失败。{task.states.find((s) => s.status === 'error')?.error}
                  </p>
                )}
                {!working && pureMaterial(task) &&
                  <p className="soft-note">识别为纯资料。可转存原文，再到资料库整理章节笔记。</p>}
                {!working && !failed && task.error && !pureMaterial(task) && <p className="soft-note">{task.error}</p>}
                {!working && !pureMaterial(task) && task.jobs.length > 1 && task.missedFiles.length > 0 && (
                  <p className="soft-note">
                    未获得可用题目（{task.missedFiles.length} 份）：{task.missedFiles.join('、')}
                  </p>
                )}

                <div className="row dock-actions">
                  {(task.status === 'running' || task.status === 'retrying' || task.status === 'answering') && (
                    <button type="button" className="outline" onClick={() => onStop(task.id)}>
                      <Square size={14} />
                      停止剩余
                    </button>
                  )}
                  {!working && (failed > 0 || task.missedFiles.length > 0 || done < task.jobs.length) && (
                    <button data-pose="write" type="button" className="outline" onClick={() => onRetry(task.id)}>
                      <RotateCcw size={15} />
                      按原设置重试
                    </button>
                  )}
                  {!working && task.status === 'error' && task.plan.mode === 'original' && !task.questionCount &&
                    task.states.every(s => s.status === 'done' && !s.result.questions.length && !s.result.review.length) &&
                    <button type="button" className="solid" onClick={()=>onMaterial(task)}>转存到资料库</button>}
                  {task.status === 'done' && remaining > 0 && (
                    <button type="button" className="outline" onClick={()=>onRetryAnswers(task.id)}>
                      <RotateCcw size={15}/> 仅重试补答（{remaining} 题）
                    </button>
                  )}
                  {canSave && (
                    <>
                      <button type="button" className="outline" onClick={() => onReview(task)}>
                        <Eye size={15} />
                        核对题目
                      </button>
                      {accounts.length > 0 && (!task.plan.merge || missing) && (
                        <button type="button" className="outline" onClick={() => onReview(task, true)}>合并到已有题库</button>
                      )}
                      <button data-pose="go" type="button" className="solid" onClick={() => onSave(task)}>
                        {task.plan.merge && !missing ? '合并到题库' : '保存到题库'}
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
