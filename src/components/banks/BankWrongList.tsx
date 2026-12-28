import type { Usage } from '../../type/usage.ts'
import type { BankWrongItem } from '../../type/banks.ts'
import type { Entry } from '../../type/quiz.ts'
import { Play, FileText } from 'lucide-react'
import { types } from '../../core/defaults.ts'
import { MarkdownText } from '../common/MarkdownText.tsx'
import { questionStem, questionItem } from '../../core/questionDisplay.ts'
import { ReplyCost } from '../usage/RequestCost.tsx'

export type BankWrongListProps = {
  usage: Usage[]
  wrongCount: number
  filteredWrongCount: number
  pageItems: BankWrongItem[]
  filterActive: boolean
  onStartFilteredWrongPractice: () => void
  onClearFilters: () => void
  onPracticeWrongQuestion: (index: number) => void
  onViewSource: (index: number) => void
  onMarkMastered: (index: number, entry: Entry | undefined) => void
}

export function BankWrongList({
  usage,
  wrongCount,
  filteredWrongCount,
  pageItems,
  filterActive,
  onStartFilteredWrongPractice,
  onClearFilters,
  onPracticeWrongQuestion,
  onViewSource,
  onMarkMastered,
}: BankWrongListProps) {
  return (
    <div className="stack">
      <div className="between">
        <span className="muted">
          {filterActive
            ? `当前筛选 ${filteredWrongCount} / ${wrongCount} 道错题`
            : `当前题库共 ${wrongCount} 道错题`}
        </span>
        {filteredWrongCount > 0 && (
          <button data-pose="go" className="solid" onClick={onStartFilteredWrongPractice}>
            <Play size={16} />
            重练{filterActive ? '筛选结果' : '本库错题'}（{filteredWrongCount} 题）
          </button>
        )}
      </div>

      {!filteredWrongCount ? (
        <div className="card empty-state" data-pose={wrongCount ? 'hint' : 'cheer'}>
          <p className="muted">
            {wrongCount
              ? '没有匹配当前筛选条件的错题，可以调整条件或清空筛选。'
              : '当前题库暂无错题！答错的题目会自动归档到对应题库的错题本中。'}
          </p>
          {wrongCount > 0 && filterActive && (
            <button type="button" className="outline" onClick={onClearFilters}>
              重置筛选条件
            </button>
          )}
        </div>
      ) : (
        <div className="record-list stack">
          {pageItems.map(({ i, q, e, section }) => {
            const ansText = q.answer.values
              .map((v, idx) => (q.type === 'matching' ? q.left![idx].id + ' → ' + v : v))
              .join('、')
            return (
              <article className="card record-card stack" key={i}>
                <div className="between record-meta">
                  <div className="row">
                    <span className="badge">{section}</span>
                    <span className="badge">{types[q.type]}</span>
                    <span className={q.source.kind === 'original' ? 'badge' : 'badge derived'}>
                      {q.source.kind === 'original' ? '课件原题' : '非原题'}
                    </span>
                  </div>
                  <small>历史作答 {e?.history?.length || 0} 次</small>
                </div>

                <h3 className="record-stem">
                  <MarkdownText text={questionStem(q)} />
                </h3>

                {q.options.length > 0 && q.type !== 'matching' && (
                  <div className="record-options">
                    {q.options.map((o) => (
                      <span key={o.id}>
                        <b>{o.id}.</b> <MarkdownText text={questionItem(q, o)} />
                      </span>
                    ))}
                  </div>
                )}

                <details>
                  <summary>查看参考答案与解析</summary>
                  <div className="stack">
                    <p>
                      <b>参考答案：</b>
                      <MarkdownText text={ansText} />
                    </p>
                    <p>
                      <b>解析：</b>
                      <MarkdownText text={q.explanation.text || '暂无解析 · 可按需追问 AI'} />
                    </p>
                  </div>
                </details>

                {e?.history && e.history.length > 0 && (
                  <details>
                    <summary>历史作答记录（{e.history.length} 次）</summary>
                    <div className="stack">
                      {e.history.map((a, n) => (
                        <p key={n} className={a.correct === null ? 'muted' : a.correct ? 'good' : 'bad'}>
                          第 {n + 1} 次：{a.correct === null ? '待判定' : a.correct ? '正确' : '有误'}　作答：
                          <MarkdownText text={a.values.join('\n')} />
                          {a.feedback && (
                            <span className="md-option-row">
                              <MarkdownText text={a.feedback} />
                            </span>
                          )}
                          {a.usageId && (
                            <ReplyCost label="本次判题" row={usage.find((r) => r.id === a.usageId)} />
                          )}
                        </p>
                      ))}
                    </div>
                  </details>
                )}

                <div className="row record-actions">
                  <button className="solid" onClick={() => onPracticeWrongQuestion(i)}>
                    重新练习
                  </button>
                  <button data-pose="read" className="outline" onClick={() => onViewSource(i)}>
                    <FileText size={16} />
                    查看原文
                  </button>
                  <button className="link" onClick={() => onMarkMastered(i, e)}>
                    标记掌握
                  </button>
                </div>
              </article>
            )
          })}
        </div>
      )}
    </div>
  )
}
