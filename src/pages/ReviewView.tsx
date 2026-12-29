import { QuestionTags } from '../components/common/QuestionTags.tsx'
import type { Bank } from '../type/quiz.ts'
import type { Usage } from '../type/usage.ts'
import { useState, useMemo } from 'react'
import { accountOf } from '../features/usage/usage.ts'
import { sectionOf } from '../core/sections.ts'
import { useDuplicateReview } from '../hooks/useDuplicateReview.ts'
import { DuplicateReview } from '../components/banks/DuplicateReview.tsx'
import { ArrowLeft, ChevronRight } from 'lucide-react'
import { MarkdownText } from '../components/common/MarkdownText.tsx'
import { types } from '../core/defaults.ts'
import { questionStem, questionItem } from '../core/questionDisplay.ts'
import { Sources } from '../components/practice/Sources.tsx'

interface ReviewViewProps {
  initial: Bank
  banks: Bank[]
  usage: Usage[]
  initialTarget?: string
  chooseTarget?: boolean
  notice: string
  missedFiles?: string[]
  retriedFiles?: string[]
  backLabel?: string
  onBack: () => void
  onSave: (b: Bank, destination?: string) => void
}

export function ReviewView({
  initial,
  banks,
  usage,
  initialTarget,
  chooseTarget,
  notice,
  missedFiles = [],
  retriedFiles = [],
  backLabel = '返回修改',
  onBack,
  onSave,
}: ReviewViewProps) {
  const [preview, setPreview] = useState(initial)
  const [targetId, setTargetId] = useState(initialTarget ?? '')
  const [merging, setMerging] = useState(!!chooseTarget || banks.some((b) => accountOf(b) === initialTarget))
  const target = merging ? banks.find((b) => accountOf(b) === targetId) : undefined
  const [assign, setAssign] = useState(new Map<string, string>())
  const sections = (bank: Bank) => [...new Set(bank.questions.map((q) => sectionOf(q, bank.pages)))]
  const prepared = useMemo(() => {
    if (!target || !assign.size) return preview
    return {
      ...preview,
      questions: preview.questions.map((q) => ({
        ...q,
        section: assign.get(sectionOf(q, preview.pages)) || q.section,
      })),
      notes: preview.notes?.map((n) => ({ ...n, section: assign.get(n.section) || n.section })),
    }
  }, [preview, target, assign])
  const check = useDuplicateReview(target, prepared, usage)
  const added = check.added
  const save = () => onSave(check.result, target && accountOf(target))
  const originals = preview.questions.filter((q) => q.source.kind === 'original').length
  const derived = preview.questions.length - originals
  return (
    <div className="page-view">
      <div className="page-head between">
        <div className="row">
          <button className="outline" onClick={onBack}>
            <ArrowLeft />
            {backLabel}
          </button>
          <div>
            <h1 data-pose="read">核对题目</h1>
            <p className="muted">保存前检查题目、答案、解析与原文出处</p>
          </div>
        </div>
        <button data-pose="go" className="solid" disabled={check.busy || (merging && !target)} onClick={save}>
          {merging ? '合并到题库' : '保存到题库'}
          <ChevronRight />
        </button>
      </div>

      <div className="stat-grid">
        <div className="card stat">
          <span className="muted">总题数</span>
          <strong>{preview.questions.length}</strong>
        </div>
        <div className="card stat">
          <span className="muted">课件原题</span>
          <strong>{originals}</strong>
        </div>
        <div className="card stat">
          <span className="muted">AI 出题</span>
          <strong>{derived}</strong>
        </div>
        <div className="card stat">
          <span className="muted">待核对提醒</span>
          <strong>{preview.review.length}</strong>
        </div>
      </div>

      <div className="card stack">
        {banks.length > 0 && (
          <div className="row">
            <button
              type="button"
              className={merging ? 'outline' : 'solid'}
              aria-pressed={!merging}
              disabled={check.busy}
              onClick={() => {
                check.reset()
                setMerging(false)
              }}
            >
              新建题库
            </button>
            <button
              type="button"
              className={merging ? 'solid' : 'outline'}
              aria-pressed={merging}
              onClick={() => setMerging(true)}
            >
              合并到已有题库
            </button>
          </div>
        )}
        {merging ? (
          <>
            <label className="field">
              目标题库
              <select
                disabled={check.busy}
                autoFocus={chooseTarget}
                value={target?.id ? targetId : ''}
                onChange={(e) => {
                  check.reset()
                  setTargetId(e.target.value)
                  setAssign(new Map())
                }}
              >
                <option value="">请选择已有题库</option>
                {banks.map((b) => (
                  <option key={b.id} value={accountOf(b)}>
                    {b.name} · {b.questions.length} 题
                  </option>
                ))}
              </select>
            </label>
            <small>默认在本机免费跳过完全重复的题。原题库的进度和个人笔记都会保留。</small>
            {target && (
              <>
                <p className="info-banner">
                  合并到「{target.name}」，新增 {added} 题，跳过 {preview.questions.length - added} 道重复题。
                </p>
                {target && <DuplicateReview target={target} incoming={prepared} check={check} />}
                <details>
                  <summary>调整章节归属</summary>
                  {sections(preview).map((name) => (
                    <label key={name} className="field">
                      {name}
                      <select
                        value={assign.get(name) || ''}
                        onChange={(e) => setAssign(new Map(assign).set(name, e.target.value))}
                      >
                        <option value="">沿用「{name}」</option>
                        {sections(target)
                          .filter((s) => s !== name)
                          .map((s) => (
                            <option key={s}>{s}</option>
                          ))}
                      </select>
                    </label>
                  ))}
                </details>
              </>
            )}
          </>
        ) : (
          <label className="field">
            题库名称
            <input
              value={preview.name}
              maxLength={80}
              onChange={(e) => setPreview({ ...preview, name: e.target.value })}
            />
          </label>
        )}
        {retriedFiles.length > 0 && (
          <p className="info-banner">
            已对首轮未出题的 {retriedFiles.length} 份文件补充了一轮 AI 处理：{retriedFiles.join('、')}
          </p>
        )}
        {missedFiles.length > 0 && (
          <p className="soft-note">
            以下 {missedFiles.length} 份文件仍未提取到内容：{missedFiles.join('、')}
          </p>
        )}
        {notice && <p className="muted">{notice}</p>}
        {preview.review.length > 0 && (
          <details className="review-summary">
            <summary>查看 {preview.review.length} 条核对细节（默认收起）</summary>
            <div className="stack">
              {preview.review.map((r, i) => (
                <div key={i} className="soft-note">
                  {r.refs.length ? r.refs.join('、') + ' · ' : ''}
                  <MarkdownText text={r.reason} />
                </div>
              ))}
            </div>
          </details>
        )}
      </div>

      <div className="card stack">
        <h3>
          题目清单（{preview.questions.length} 道 ·{' '}
          {new Set(preview.questions.map((q) => sectionOf(q, preview.pages))).size} 个章节）
        </h3>
        {preview.questions.map((q, i) => (
          <details key={i} className="preview-q" open={i < 3}>
            <summary>
              <span className="badge">{sectionOf(q, preview.pages)}</span>{' '}
              <span className="badge">{types[q.type]}</span>{' '}
              <QuestionTags q={q} /> {i + 1}.{' '}
              <MarkdownText text={questionStem(q)} copy={false} />
            </summary>
            <div className="preview-body stack">
              {q.type === 'matching' && q.left && (
                <p className="muted">
                  配对项：
                  {q.left.map((l) => (
                    <span key={l.id} className="md-option-row">
                      {l.id}. <MarkdownText text={l.text} />
                    </span>
                  ))}
                </p>
              )}
              {q.options.length > 0 && (
                <p>
                  {q.options.map((o) => (
                    <span key={o.id} className="md-option-row">
                      {o.id}. <MarkdownText text={questionItem(q, o)} />
                    </span>
                  ))}
                </p>
              )}
              <p>
                <b>{q.answer.origin === 'ai' ? 'AI 参考答案：' : '参考答案：'}</b>
                {!q.answer.values.length && '暂无答案 · 待补充'}
                {q.answer.values.map((v, idx) => (
                  <MarkdownText
                    key={idx}
                    text={
                      (q.type === 'matching' ? q.left![idx].id + ' → ' : '') +
                      v +
                      (idx < q.answer.values.length - 1 ? '\n' : '')
                    }
                  />
                ))}
              </p>
              <p>
                <b>解析：</b>
                <MarkdownText text={q.explanation.text || '暂无解析 · 可按需追问 AI'} />
              </p>
              <Sources bank={preview} q={q} answered={true} />
            </div>
          </details>
        ))}
      </div>

      <div className="page-foot between">
        <button className="outline" onClick={onBack}>
          {backLabel}
        </button>
        <button data-pose="go" className="solid" disabled={check.busy || (merging && !target)} onClick={save}>
          {merging ? '合并到题库' : '保存到题库'}
          <ChevronRight />
        </button>
      </div>
    </div>
  )
}
