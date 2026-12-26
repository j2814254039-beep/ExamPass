import type { Bank, Question } from '../../core/quiz.ts'
import { citations, types } from '../../core/quiz.ts'
import { questionItem, questionStem } from '../../core/questionDisplay.ts'
import { MarkdownText } from '../../shared/MarkdownText.tsx'
import { Panel } from '../../shared/Panel.tsx'

import type { repairBank } from '../import/recovery.ts'
export type BankRepairResult = ReturnType<typeof repairBank>

function answerText(q: Question) {
  const text = q.answer.values
    .map((value, index) => (q.type === 'matching' ? `${q.left?.[index]?.id ?? index + 1} → ${value}` : value))
    .join('、')
  return text || '暂无参考答案'
}

export function BankRepairPreview({
  bank,
  result,
  onClose,
  onConfirm,
}: {
  bank: Bank
  result: BankRepairResult
  onClose: () => void
  onConfirm: () => void
}) {
  const restored = bank.questions.flatMap((before, index) => {
    const after = result.questions[index]
    return before.explanation !== after.explanation ? [{ before, after }] : []
  })
  const changed = result.added.length > 0 || result.explanations > 0

  return (
    <Panel title="检查漏题" close={onClose}>
      <div className="bank-repair stack">
        <p className="soft-note">
          本机只核对格式明确的原题和解析，不调用 AI。请核对下面的内容，确认后保留原作答、收藏、错题和笔记。
        </p>

        <div className="repair-summary" aria-label="检查结果摘要">
          <div>
            <strong>{result.added.length}</strong>
            <small>道可补题</small>
          </div>
          <div>
            <strong>{result.explanations}</strong>
            <small>道旧题可补回解析</small>
          </div>
        </div>

        {!changed && result.review.length === 0 && (
          <div className="card empty-state">
            <p className="muted">没有发现可以补回的题目或解析。</p>
          </div>
        )}

        {result.added.length > 0 && (
          <section className="stack repair-section">
            <h3>可补题目与原文依据</h3>
            {result.added.map((q, index) => {
              const pages = citations(q, bank.pages)
              return (
                <article className="card stack repair-item" key={`${q.type}-${q.stem}-${index}`}>
                  <div className="row repair-item-meta">
                    <span className="badge">补题 {index + 1}</span>
                    <span className="badge">{types[q.type]}</span>
                    <span className={q.source.kind === 'original' ? 'badge' : 'badge derived'}>
                      {q.source.kind === 'original' ? '课件原题' : '非原题'}
                    </span>
                    {q.section && <span className="badge">{q.section}</span>}
                  </div>
                  <div className="repair-stem">
                    <MarkdownText text={questionStem(q)} />
                  </div>
                  {!!q.left?.length && (
                    <div className="stack repair-options">
                      <small>左列</small>
                      {q.left.map((item) => (
                        <span key={item.id}>
                          {item.id}. <MarkdownText text={questionItem(q, item, 'left')} />
                        </span>
                      ))}
                    </div>
                  )}
                  {!!q.options.length && (
                    <div className="stack repair-options">
                      <small>选项</small>
                      {q.options.map((item) => (
                        <span key={item.id}>
                          {item.id}. <MarkdownText text={questionItem(q, item)} />
                        </span>
                      ))}
                    </div>
                  )}
                  <p>
                    <b>参考答案：</b>
                    <MarkdownText text={answerText(q)} />
                  </p>
                  <details className="repair-source">
                    <summary>查看原文依据（{pages.length} 页）</summary>
                    {pages.length ? (
                      <div className="repair-pages stack">
                        {pages.map((page) => (
                          <div key={page.id} className="repair-page stack">
                            <small>
                              <b>{page.label}</b>
                              {page.file ? ` · ${page.file.split('/').pop()}` : ''}
                            </small>
                            <MarkdownText text={page.text} />
                          </div>
                        ))}
                      </div>
                    ) : (
                      <small className="muted">引用索引：{q.source.refs.join('、') || '无'}</small>
                    )}
                  </details>
                </article>
              )
            })}
          </section>
        )}

        {(restored.length > 0 || result.explanations > 0) && (
          <section className="stack repair-section">
            <h3>可补回的已有解析</h3>
            {restored.map(({ before, after }, index) => (
              <article
                className="card stack repair-item repair-explanation"
                key={`${before.type}-${before.stem}-${index}`}
              >
                <div className="row repair-item-meta">
                  <span className="badge">已有题目</span>
                  {after.explanation.origin === 'ai' && <span className="badge derived">AI 解析</span>}
                </div>
                <small>{before.stem}</small>
                <div>
                  <MarkdownText text={after.explanation.text} />
                </div>
              </article>
            ))}
          </section>
        )}

        {result.review.length > 0 && (
          <details className="repair-review">
            <summary>核对提示（{result.review.length}）</summary>
            <div className="stack">
              {result.review.map((item, index) => (
                <p key={`${item.reason}-${index}`} className="soft-note">
                  {item.reason}
                  {item.refs.length > 0 && (
                    <small>
                      {' '}
                      {item.refs
                        .map((id) => bank.pages.find((page) => page.id === id)?.label ?? id)
                        .join('、')}
                    </small>
                  )}
                </p>
              ))}
            </div>
          </details>
        )}

        <div className="row repair-decisions">
          <button type="button" className="outline" onClick={onClose}>
            暂不追加
          </button>
          {changed && (
            <button type="button" className="solid" onClick={onConfirm}>
              {result.added.length && !result.explanations
                ? `确认追加 ${result.added.length} 道题`
                : result.added.length && result.explanations
                  ? '确认追加并补回解析'
                  : `确认补回 ${result.explanations} 道解析`}
            </button>
          )}
        </div>
      </div>
    </Panel>
  )
}
