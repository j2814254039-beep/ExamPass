import type { Question, Entry } from '../../type/quiz.ts'
import type { CurrentQuestion } from '../../type/practice.ts'
import { StudyText } from '../reading/StudyText.tsx'
import { questionStem, questionItem } from '../../core/questionDisplay.ts'
import { MarkdownText } from '../common/MarkdownText.tsx'
import { Check, XCircle } from 'lucide-react'
import { responseCount } from '../../core/quiz.ts'

export function AnswerFields({
  q,
  current,
  choose,
  change,
  busy,
  selfCheck,
}: {
  q: Question
  current: CurrentQuestion
  choose: (value: string) => void
  change: (patch: Partial<Entry>) => void
  busy: boolean
  selfCheck: boolean
}) {
  const { many, matching, fill, short, answered, missing, draft, options } = current
  function setValue(index: number, value: string) {
    const values = [...draft]
    values[index] = value
    change({ draft: values })
  }
  return (
    <>
      <h2 className="stem" tabIndex={-1}>
        <StudyText field="stem" text={questionStem(q)} />
      </h2>
      {many && <small>可选择多个选项</small>}
      {matching && <small>为左侧每一项选择对应内容，每个选项限用一次。</small>}
      <div className="options">
        {matching &&
          q.left!.map((item, i) => (
            <label className="pair" key={item.id}>
              <span>
                {item.id}. <StudyText field={'left-' + item.id} text={questionItem(q,item,'left')} copy={false} />
              </span>
              <select
                value={draft[i] || ''}
                aria-label={'配对 ' + item.id}
                disabled={answered}
                onChange={(e) => setValue(i, e.target.value)}
              >
                <option value="">选择对应项</option>
                {q.options.map((o) => (
                  <option key={o.id} value={o.id} disabled={draft.includes(o.id) && draft[i] !== o.id}>
                    {o.id}. {o.text}
                  </option>
                ))}
              </select>
              {draft[i] && (
                <small
                  className={answered && !missing ? (draft[i] === q.answer.values[i] ? 'good' : 'bad') : ''}
                >
                  {answered && !missing ? (draft[i] === q.answer.values[i] ? '正确 · ' : '错误 · ') : ''}
                  <MarkdownText text={q.options.filter(o=>o.id===draft[i]).map(o=>questionItem(q,o)).join('')} copy={false} />
                </small>
              )}
            </label>
          ))}
        {options.map((o, i) => {
          const selected = draft.includes(o.id)
          const right = answered && q.answer.values.includes(o.id)
          return (
            <button
              key={o.id}
              className={right ? 'right' : answered && !missing && selected ? 'wrong' : ''}
              aria-pressed={selected}
              aria-disabled={answered}
              onClick={() => {
                if (!answered && document.getSelection()?.isCollapsed !== false) choose(o.id)
              }}
            >
              <span className={many ? 'letter square' : 'letter'}>
                {q.type === 'true_false' ? 'AB'[i] : o.id}
              </span>
              <StudyText field={'option-' + o.id} text={questionItem(q,o)} copy={false} />
              <span className="choice-state">
                {right ? (
                  <Check />
                ) : answered && !missing && selected ? (
                  <XCircle />
                ) : selected ? (
                  <Check />
                ) : null}
              </span>
            </button>
          )
        })}
        {fill &&
          Array.from({ length: responseCount(q) }, (_, i) => (
            <input
              key={i}
              aria-label={`第 ${i + 1} 空`}
              placeholder={`请输入第 ${i + 1} 空的答案`}
              value={draft[i] || ''}
              disabled={answered || busy}
              onChange={(e) => setValue(i, e.target.value)}
            />
          ))}
        {short && (
          <textarea
            aria-label="你的答案"
            value={draft[0] || ''}
            placeholder="写下你的理解和推导过程…"
            maxLength={5000}
            disabled={answered || busy || selfCheck}
            onChange={(e) => choose(e.target.value)}
          />
        )}
      </div>
    </>
  )
}
