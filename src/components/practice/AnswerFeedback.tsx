import type { Bank, Question } from '../../type/quiz.ts'
import type { CurrentQuestion } from '../../type/practice.ts'
import type { Usage } from '../../type/usage.ts'
import { useAiRequest } from '../../hooks/useAiRequest.ts'
import { aiScope } from '../../features/ai/requestState.ts'
import { accountOf } from '../../features/usage/usage.ts'
import { explanationFingerprint } from '../../features/practice/questionExplanation.ts'
import { generateQuestionExplanation } from '../../api/study.ts'
import { message } from '../../shared/message.ts'
import { CheckCircle2, XCircle, Sparkles, FileText, RotateCcw } from 'lucide-react'
import { StudyText } from '../reading/StudyText.tsx'
import { ReplyCost, RequestCost } from '../usage/RequestCost.tsx'
import { originSummary } from '../../core/quiz.ts'

export function AnswerFeedback({
  bank,
  q,
  current,
  onSource,
  redo,
  submit, ready, usage, onSaveExplanation, onSettings,
}: {
  bank: Bank
  q: Question
  current: CurrentQuestion
  onSource: () => void
  redo: () => void
  submit: (correct: boolean) => void
  ready: boolean
  usage: Usage[]
  onSaveExplanation: (explanation: Question['explanation']) => void
  onSettings: () => void
}) {
  const { result, short, matching, many, options, missing, answered, draft } = current
  const task = useAiRequest<void>(aiScope('explanation',accountOf(bank),current.entry.uid,explanationFingerprint(q)))
  async function generate() {
    if (q.explanation.text.trim() || task.state.busy) return
    if (!ready) {onSettings();return}
    await task.run(async()=>{
      const explanation = await generateQuestionExplanation(q,bank.pages,accountOf(bank),current.index)
      onSaveExplanation(explanation)
    },message)
  }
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
      {result?.feedback && (
        <div className="grading-note" aria-label="作答反馈">
          <small>作答反馈</small>
          <StudyText field="feedback" text={result.feedback} />
        </div>
      )}
      <div className="explanation-pane">
        <h4>
          {q.explanation.comparison ? '答案对照' : q.explanation.origin === 'ai' ? 'AI 解析' : '文字解析'}
        </h4>
        {q.explanation.text ? (
          <p>
            <StudyText field="explanation" text={q.explanation.text} />
          </p>
        ) : (
          <div className="stack">
            <button type="button" className="outline" data-pose="chat" disabled={task.state.busy || !answered} onClick={()=>void generate()}>
              <Sparkles size={16}/>{task.state.busy?'正在生成解析…':'生成 AI 解析'}
            </button>
            {!answered && <small>提交作答后可生成并保存解析。</small>}
            {task.state.error && <p role="alert">{task.state.error}</p>}
          </div>
        )}
        {q.explanation.usageId ? <ReplyCost label="解析生成" row={usage.find(r=>r.id===q.explanation.usageId)}/> :
          task.state.busy ? <RequestCost row={usage.find(r=>r.purpose==='题目解析'&&r.bankId===accountOf(bank)&&r.question===current.index)}/> : null}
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
