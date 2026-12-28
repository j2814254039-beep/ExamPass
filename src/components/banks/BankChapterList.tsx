import type { Bank, Question } from '../../type/quiz.ts'
import type { BankQuestionItem, SectionRename } from '../../type/banks.ts'
import { Play, BookOpen, Pencil, Trash2 } from 'lucide-react'
import { lastAnswer } from '../../features/practice/progress.ts'
import { types } from '../../core/defaults.ts'
import { MarkdownText } from '../common/MarkdownText.tsx'
import { questionStem } from '../../core/questionDisplay.ts'
import { BankAnswerEditor } from './BankAnswerEditor.tsx'
import { originSummary } from '../../core/quiz.ts'

export type BankChapterListProps = {
  bank: Bank
  sections: string[]
  filteredItems: BankQuestionItem[]
  grouped: Map<string, BankQuestionItem[]>
  filterActive: boolean
  onStartFilteredPractice: () => void
  onPracticeSection: (section: string, startIndex: number) => void
  onPracticeQuestion: (index: number, section: string) => void
  rename: SectionRename | null
  setRename: (value: SectionRename | null) => void
  onRenameSection: (oldName: string, newName: string) => void
  onChangeQuestionSection: (index: number, nextSection: string) => void
  onViewSource: (index: number) => void
  onDeleteQuestion: (index: number) => void
  onSaveAnswer: (index: number, next: Question) => void
}

export function BankChapterList({
  bank,
  sections,
  filteredItems,
  grouped,
  filterActive,
  onStartFilteredPractice,
  onPracticeSection,
  onPracticeQuestion,
  rename,
  setRename,
  onRenameSection,
  onChangeQuestionSection,
  onViewSource,
  onDeleteQuestion,
  onSaveAnswer,
}: BankChapterListProps) {
  function submitSectionRename(oldName: string) {
    const next = rename?.draft.trim()
    if (next && next !== oldName) {
      onRenameSection(oldName, next)
    }
    setRename(null)
  }

  return (
    <div className="stack">
      <div className="between">
        <span className="muted">
          当前匹配 {filteredItems.length} 题，分布在 {new Set(filteredItems.map((i) => i.section)).size}{' '}
          个章节/模块中
        </span>
        {filteredItems.length > 0 && filterActive && (
          <button data-pose="go" className="solid" onClick={onStartFilteredPractice}>
            <Play size={16} />
            练习当前筛选（{filteredItems.length} 题）
          </button>
        )}
      </div>

      {!filteredItems.length ? (
        <div className="card empty-state">
          <p className="muted">没有符合当前筛选条件的题目。</p>
        </div>
      ) : (
        Array.from(grouped.entries()).map(([sec, list]) => {
          const whole = filteredItems.filter((x) => x.section === sec)
          const secWrong = whole.filter((x) => x.e?.wrong).length
          const secDone = whole.filter((x) => lastAnswer(x.e)).length
          return (
            <section key={sec} className="card section-group stack">
              <div className="between section-group-head">
                {rename?.section === sec ? (
                  <form
                    className="row"
                    onSubmit={(e) => {
                      e.preventDefault()
                      submitSectionRename(sec)
                    }}
                  >
                    <input
                      aria-label="新章节名称"
                      value={rename.draft}
                      maxLength={60}
                      autoFocus
                      onChange={(e) => setRename({ section: sec, draft: e.target.value })}
                    />
                    <button className="solid" type="submit">
                      保存
                    </button>
                    <button className="outline" type="button" onClick={() => setRename(null)}>
                      取消
                    </button>
                  </form>
                ) : (
                  <div className="row">
                    <BookOpen size={18} />
                    <h3>{sec}</h3>
                    <span className="badge">{whole.length} 题</span>
                    <small>
                      已答 {secDone} · 错题 {secWrong}
                    </small>
                    <button
                      className="icon"
                      aria-label={'重命名章节 ' + sec}
                      title="重命名章节"
                      onClick={() => {
                        setRename({ section: sec, draft: sec })
                      }}
                    >
                      <Pencil size={15} />
                    </button>
                  </div>
                )}
                <button data-pose="go" className="outline" onClick={() => onPracticeSection(sec, list[0].i)}>
                  <Play size={15} />
                  专练本章
                </button>
              </div>

              <div className="stack">
                {list.map(({ q, i, e }) => (
                  <article key={i} className="q-row stack">
                    <div className="between record-meta">
                      <div className="row">
                        <span className="badge">#{i + 1}</span>
                        <span className="badge">{types[q.type]}</span>
                        <span className={q.source.kind === 'original' ? 'badge' : 'badge derived'}>
                          {q.source.kind === 'original' ? '课件原题' : '非原题'}
                        </span>
                        {e?.wrong && <span className="badge wrong-badge">错题</span>}
                      </div>
                      <div className="row">
                        <select
                          className="mini-select"
                          aria-label={`修改第 ${i + 1} 题所属章节`}
                          value={sec}
                          onChange={(ev) => onChangeQuestionSection(i, ev.target.value)}
                        >
                          {sections.map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </select>
                        <button className="link" onClick={() => onPracticeQuestion(i, sec)}>
                          去练习
                        </button>
                        <button className="link" onClick={() => onViewSource(i)}>
                          看原文
                        </button>
                        {bank.questions.length > 1 && (
                          <button
                            className="icon"
                            aria-label={`删除第 ${i + 1} 题`}
                            title="从本题库删除"
                            onClick={() => onDeleteQuestion(i)}
                          >
                            <Trash2 size={16} />
                          </button>
                        )}
                      </div>
                    </div>
                    <p className="q-row-stem">
                      <MarkdownText text={questionStem(q)} />
                    </p>
                    {q.source.kind === 'original' &&
                      (q.answer.origin === 'missing' ||
                        q.answer.origin === 'ai' ||
                        q.answer.origin === 'user') && (
                        <BankAnswerEditor
                          key={q.answer.values.join('、')}
                          q={q}
                          save={(next) => onSaveAnswer(i, next)}
                        />
                      )}
                    <small className="muted">出处：{originSummary(q, bank)}</small>
                  </article>
                ))}
              </div>
            </section>
          )
        })
      )}
    </div>
  )
}
