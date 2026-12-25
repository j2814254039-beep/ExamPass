import { StudyText } from '../reading/Reading.tsx'
import { RotateCcw, CheckCircle2, XCircle, FileText } from 'lucide-react'
import type { Bank, Question } from '../../core/quiz.ts'
import { originSummary } from '../../core/quiz.ts'
import type { CurrentQuestion } from './currentQuestion.ts'

export function AnswerFeedback({
  bank,
  q,
  current,
  onSource,
  redo,
  submit,
}: {
  bank: Bank
  q: Question
  current: CurrentQuestion
  onSource: () => void
  redo: () => void
  submit: (correct: boolean) => void
}) {
  const { result, short, matching, many, options, missing, answered, draft } = current
  return (
    <div
      className="feedback polished-feedback"
      data-grade={result?.correct === null ? 'pending' : result?.correct ? 'good' : result ? 'bad' : 'review'}
      aria-live="polite"
      tabIndex={-1}
    >
      {result && (
        <h3
          className={'grade-chip ' + (result.correct === null ? 'muted' : result.correct ? 'good' : 'bad')}
          data-pose={result.correct === null ? 'hint' : result.correct ? 'cheer' : 'oops'}
        >
          {result.correct === null ? null : result.correct ? <CheckCircle2 /> : <XCircle />}
          {result.correct === null ? '待判定' : result.correct ? '回答正确' : short ? '还有遗漏' : '回答错误'}
        </h3>
      )}
      <div className="answer-comparison">
        <div className="answer-pane">
          <small>你的作答</small>
          <StudyText
            field="user-answer"
            text={
              (result?.values ?? draft)
                .map((value, i) => {
                  if (matching) return (q.left?.[i]?.id ?? String(i + 1)) + ' → ' + value
                  const option =
                    many || q.type === 'single_choice' ? options.find((o) => o.id === value) : undefined
                  return option ? value + '. ' + option.text : value
                })
                .join(short ? '\n' : '、') || '尚未作答'
            }
          />
        </div>
        <div className="answer-pane reference-pane">
          <small>
            {q.answer.origin === 'ai'
              ? 'AI 参考答案'
              : q.answer.origin === 'user'
                ? '手动补充答案'
                : '参考答案'}
          </small>
          {missing && <p>暂无参考答案，可在题库管理中补充。</p>}
          <StudyText
            field="answer"
            text={q.answer.values.map((v, i) => (matching ? q.left![i].id + ' → ' + v : v)).join('、')}
          />
          {!missing && (q.type === 'single_choice' || q.type === 'multiple_choice') && (
            <small className="answer-detail">
              {q.options
                .filter((o) => q.answer.values.includes(o.id))
                .map((o) => o.text)
                .join('；')}
            </small>
          )}
        </div>
      </div>
      <div className="explanation-pane">
        <h4>
          {q.explanation.comparison ? '答案对照' : q.explanation.origin === 'ai' ? 'AI 解析' : '文字解析'}
        </h4>
        {result?.feedback && (
          <p className="grading-note">
            <StudyText field="feedback" text={result.feedback} />
          </p>
        )}
        {q.explanation.text ? (
          <p>
            <StudyText field="explanation" text={q.explanation.text} />
          </p>
        ) : (
          <p className="muted">暂无解析，可通过「问 AI」继续了解。</p>
        )}
      </div>
      {q.rubric && (
        <small>
          {q.rubric.origin === 'ai' ? 'AI 建议得分点' : '得分点'}　
          <StudyText
            field="rubric"
            text={q.rubric.criteria.map((c) => `${c.criterion}（${c.points} 分）`).join('，')}
          />
        </small>
      )}
      <div className="row">
        <button data-pose="read" className="link" onClick={onSource}>
          <FileText />
          定位到资料库（{originSummary(q, bank)}）
        </button>
        {answered && (
          <button data-pose="write" className="link" onClick={redo}>
            <RotateCcw />
            重做本题
          </button>
        )}
      </div>
      {!answered && (
        <div className="row">
          <button className="outline review-action" onClick={() => submit(false)}>
            需要复习
          </button>
          <button className="solid" onClick={() => submit(true)}>
            回答正确
          </button>
        </div>
      )}
    </div>
  )
}
