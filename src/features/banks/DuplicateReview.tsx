import { MarkdownText } from '../../shared/MarkdownText.tsx'
import { useMemo, useState } from 'react'
import { checkDuplicates } from '../ai/ai.ts'
import { additions, maxChars, maxPairs, planChecks, similar, type Pair } from './dedupe.ts'
import { message } from '../../shared/Panels.tsx'
import { RequestCost } from '../usage/UsageView.tsx'
import { accountOf, type Usage } from '../usage/usage.ts'
import type { Bank, Question } from '../../core/quiz.ts'

function questionLabel(q: Question) {
  return [
    q.stem,
    ...(q.left ?? []).map((o) => o.id + '. ' + o.text),
    ...q.options.map((o) => o.id + '. ' + o.text),
    '答案 ' + q.answer.values.join('、'),
  ].join('\n')
}

export function useDuplicateReview(target: Bank | undefined, incoming: Bank, usage: Usage[]) {
  const [enabled, setEnabled] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState(0)
  const [matches, setMatches] = useState<Pair[]>([])
  const [skip, setSkip] = useState(new Set<number>())
  const indices = useMemo(
    () => (target ? additions(target.questions, incoming.questions) : []),
    [target?.questions, incoming.questions],
  )
  const { batches, tooLong } = useMemo(() => {
    if (!target || !enabled) return { batches: [], tooLong: 0 }
    const pairs = similar(target.questions, incoming.questions, indices)
    return planChecks(pairs, target.questions, incoming.questions)
  }, [target?.questions, incoming.questions, indices, enabled])

  function reset() {
    setDone(0)
    setMatches([])
    setSkip(new Set())
    setEnabled(false)
    setError('')
  }
  const next = batches[done]
  async function run() {
    if (!target || !next || busy) return
    setBusy(true)
    setError('')
    try {
      const results = await checkDuplicates(accountOf(target), next)
      setMatches((prev) => [...prev, ...results])
      setDone(done + 1)
    } catch (e) {
      setError(message(e))
    } finally {
      setBusy(false)
    }
  }
  const active = target && enabled
  const kept = active && skip.size ? indices.filter((i) => !skip.has(i)) : indices
  const result =
    active && skip.size ? { ...incoming, questions: kept.map((i) => incoming.questions[i]) } : incoming
  const cost = usage.find((row) => row.purpose === 'AI 去重' && target && row.bankId === accountOf(target))
  const controls = target && (
    <div className="duplicate-check stack">
      <label className="row check-row">
        <input
          type="checkbox"
          checked={enabled}
          disabled={busy}
          onChange={(e) => setEnabled(e.target.checked)}
        />
        AI 检查相似题（调用 AI 会产生费用）
      </label>
      {enabled && (
        <>
          <small>
            本机为每道新题找一道题干最相近的同题型旧题。只发送候选的题干、选项和答案。每次最多 {maxPairs} 对、
            {maxChars.toLocaleString()} 字符，不会自动续查。
          </small>
          {tooLong > 0 && <small>{tooLong} 对题目过长，未发送并保留。</small>}
          {next ? (
            <>
              <p>
                第 {done + 1} / {batches.length} 批 · 本次 {next.pairs.length} 对，约{' '}
                {next.content.length.toLocaleString()} 字符。未检查的题会保留。
              </p>
              <button type="button" className="outline tinted" onClick={run} disabled={busy}>
                {busy ? '正在核对…' : done ? '调用 AI 检查下一批' : '调用 AI 去重'}
              </button>
            </>
          ) : (
            <p role="status">{done ? '已检查全部候选。' : '没有可发送的候选，不会调用 AI。'}</p>
          )}
          {(done > 0 || busy || error) && <RequestCost row={cost} />}
          {error && <p role="alert">{error}</p>}
          {done > 0 && (
            <strong>
              AI 提示 {matches.length} 道可能重复，已选跳过 {skip.size} 道
            </strong>
          )}
          {matches.map(({ index, old }) => (
            <div className="stack duplicate-pair" key={index}>
              <p>
                <b>新题 #{index + 1}　</b>
                <MarkdownText text={questionLabel(incoming.questions[index])}/>
              </p>
              <p>
                <b>库内 #{old + 1}　</b>
                <MarkdownText text={questionLabel(target.questions[old])}/>
              </p>
              <label className="row check-row">
                <input
                  type="checkbox"
                  checked={skip.has(index)}
                  onChange={(e) => {
                    const selected = new Set(skip)
                    if (e.target.checked) selected.add(index)
                    else selected.delete(index)
                    setSkip(selected)
                  }}
                />
                跳过这道新题
              </label>
            </div>
          ))}
        </>
      )}
    </div>
  )
  return { controls, busy, reset, result, added: kept.length }
}
