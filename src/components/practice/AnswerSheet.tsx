import { Pagination } from '../common/Pagination.tsx'
import type { Bank } from '../../type/quiz.ts'
import type { Practice } from '../../type/practice.ts'
import { LayoutGrid, Check, XCircle, SlidersHorizontal } from 'lucide-react'

export function AnswerSheet({
  bank,
  practice,
  onSetup,
}: {
  bank: Bank
  practice: Pick<Practice, 'current' | 'busy' | 'actions' | 'sheetPage'>
  onSetup: () => void
}) {
  const {
    current,
    busy,
    actions: { go, complete },
    sheetPage,
  } = practice
  const { index, allowed, done } = current
  const { entries } = bank
  return (
    <>
      <div className="between">
        <h3>
          <LayoutGrid />
          答题卡
        </h3>
        <span className="muted">
          已答 <b>{done}</b> / {allowed.length}
        </span>
      </div>
      <progress aria-label="答题进度" value={done} max={allowed.length} />
      <div className="numbers">
        {sheetPage.items.map((i, offset) => {
          const n = sheetPage.start + offset
          const r = entries[i]?.result
          return (
            <button
              key={i}
              aria-label={`第 ${n + 1} 题${r ? (r.correct === null ? ' 待判定' : r.correct ? ' 正确' : ' 错误') : ' 未答'}`}
              disabled={busy}
              className={r ? (r.correct === null ? 'pending' : r.correct ? 'right' : 'wrong') : ''}
              aria-current={i === index ? 'step' : undefined}
              onClick={() => go(i)}
            >
              {n + 1}
              {r && (r.correct === null ? <span>?</span> : r.correct ? <Check /> : <XCircle />)}
            </button>
          )
        })}
      </div>
      <Pagination control={sheetPage.control} />
      <div className="legend">
        <span>当前</span>
        <span>正确</span>
        <span>错误</span>
        <span>未答</span>
      </div>
      <div className="sheet-actions">
        <button data-pose="hint" className="outline" disabled={busy} onClick={onSetup}>
          <SlidersHorizontal size={15} />
          返回设置
        </button>
        <button className="outline" disabled={busy || !done} onClick={complete}>
          结束本轮
        </button>
      </div>
    </>
  )
}
