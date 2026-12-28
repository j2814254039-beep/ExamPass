import type { Practice } from '../../type/practice.ts'
import { ChevronLeft, ChevronDown, ChevronRight } from 'lucide-react'

export function AnswerControls({
  practice,
}: {
  practice: Pick<Practice, 'current' | 'busy' | 'actions' | 'selfCheck' | 'setSelfCheck'>
}) {
  const { current, busy, actions, selfCheck, setSelfCheck } = practice
  const { answered, missing, pos, allowed, result, short, canSubmit, next, index, done } = current
  const { go, readFeedback, markUnknown, deferGrade, advance, submit, alignQuestion } = actions
  return (
    <div className="foot between" data-answered={answered} data-missing={missing}>
      <button
        className="outline prev-question"
        aria-label="上一题"
        disabled={pos === 0 || busy}
        onClick={() => go(allowed[pos - 1])}
      >
        <ChevronLeft />
        <span>上一题</span>
      </button>
      {result && (
        <button className="link jump-feedback" aria-label="查看解析" onClick={readFeedback}>
          查看解析 <ChevronDown />
        </button>
      )}
      <div className="row foot-right">
        {!answered && (
          <button className="link" disabled={busy} onClick={markUnknown}>
            不会
          </button>
        )}
        {!answered && short && !missing && !selfCheck && (
          <button
            className="link"
            disabled={!canSubmit || busy}
            onClick={() => {
              setSelfCheck(true)
              requestAnimationFrame(readFeedback)
            }}
          >
            自行核对
          </button>
        )}
        {!answered && missing && (
          <button className="outline" disabled={!canSubmit || busy} onClick={deferGrade}>
            暂存待判定
          </button>
        )}
        {!answered && !short && next !== undefined && next !== index && (
          <button className="link" disabled={busy} onClick={advance}>
            跳过
          </button>
        )}
        {!answered && !selfCheck ? (
          <button
            className="solid submit"
            data-pose={short ? 'chat' : 'write'}
            disabled={!canSubmit || busy}
            onClick={() => submit()}
          >
            {short || missing ? (busy ? '判题中…' : 'AI 判题') : '提交答案'}
          </button>
        ) : !answered ? (
          <button
            className="outline"
            onClick={() => {
              setSelfCheck(false)
              requestAnimationFrame(alignQuestion)
            }}
          >
            修改作答
          </button>
        ) : (
          <button
            className={done < allowed.length && pos === allowed.length - 1 ? 'solid return-skipped' : 'solid'}
            onClick={advance}
          >
            {done === allowed.length ? '查看结果' : pos < allowed.length - 1 ? '下一题' : '回到未答题'}
            <ChevronRight />
          </button>
        )}
      </div>
    </div>
  )
}
