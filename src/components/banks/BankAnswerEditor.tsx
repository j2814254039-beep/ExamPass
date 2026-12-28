import type { Question } from '../../type/quiz.ts'
import { useState } from 'react'
import { manualAnswer } from '../../core/quiz.ts'
import { MarkdownText } from '../common/MarkdownText.tsx'
import { questionItem } from '../../core/questionDisplay.ts'

export type BankAnswerEditorProps = {
  q: Question
  save: (q: Question) => void
}

export function BankAnswerEditor({ q, save }: BankAnswerEditorProps) {
  const [value, setValue] = useState(q.answer.values.join('、'))
  const [error, setError] = useState('')

  return (
    <details>
      <summary>
        {q.answer.origin === 'missing'
          ? '暂无答案 · 补充参考答案'
          : q.answer.origin === 'ai'
            ? 'AI 参考答案 · 人工修正'
            : '手动参考答案 · 编辑'}
      </summary>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault()
          try {
            save(manualAnswer(q, value))
            setError('')
          } catch (err) {
            setError(err instanceof Error ? err.message : String(err))
          }
        }}
      >
        <small>
          选择与配对题填选项编号，多项用顿号或换行分隔；填空按顺序填写；判断题填正确或错误。保存后可重新练习，历史作答不会被改写。
        </small>
        {q.options.length > 0 && (
          <p>
            {q.options.map((o) => (
              <span key={o.id} className="md-option-row">
                {o.id}. <MarkdownText text={questionItem(q, o)} />
              </span>
            ))}
          </p>
        )}
        <textarea aria-label="参考答案" value={value} onChange={(e) => setValue(e.target.value)} />
        <button className="outline" type="submit">
          保存参考答案
        </button>
        {error && <p role="alert">{error}</p>}
      </form>
    </details>
  )
}
