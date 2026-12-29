import type { Question } from '../../type/quiz.ts'

// These three origins are independent. Grading or explaining a question never changes them.
export function QuestionTags({ q, onSource }: { q: Question; onSource?: () => void }) {
  const generated = q.source.kind === 'derived'
  const label = generated ? 'AI 出题' : '课件原题'
  const variant = generated ? ' derived' : ''
  return (
    <>
      {onSource ? (
        <button className={'origin' + variant} aria-label="查看题目出处" onClick={onSource}>
          {label}
        </button>
      ) : (
        <span className={'badge' + variant}>{label}</span>
      )}
      {q.answer.origin === 'ai' && (
        <span className="badge ai-source">{generated ? 'AI 答案' : 'AI 补答'}</span>
      )}
      {q.type === 'short_answer' && q.rubric?.origin === 'ai' && (
        <span className="badge ai-source">AI 评分点</span>
      )}
    </>
  )
}
