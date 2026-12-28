import type { Usage } from '../../type/usage.ts'
import type { Diagnostic } from '../../type/api.ts'
import type { ChatImage } from '../../type/assistant.ts'
import { limitLabel } from '../../features/ai/replyLimit.ts'
import { CopyButton } from '../common/CopyText.tsx'
import type { ReplyLimitControl } from '../../type/settings.ts'
import { useAiRequest } from '../../hooks/useAiRequest.ts'
import { useChatImages } from '../../hooks/useChatImages.ts'
import { useState, useEffect } from 'react'
import { readDiagnostics } from '../../features/ai/diagnostics.ts'
import { summaryQuestion, studyPrompt } from '../../features/ai/studyPrompt.ts'
import { studyContextAsk } from '../../api/study.ts'
import { message } from '../../shared/message.ts'
import { Sparkles, ArrowUp, MessageCircle, ChevronDown, ChevronRight } from 'lucide-react'
import { ChatImages, ChatImagePicker } from './ChatImagePicker.tsx'
import { MarkdownText } from '../common/MarkdownText.tsx'
import { ReplyCost } from '../usage/RequestCost.tsx'
import { ReplyLimitField } from './ReplyLimitField.tsx'
import { PagedStudyText } from '../reading/PagedStudyText.tsx'
import { CopyContextButton } from './CopyContextButton.tsx'

type Turn = { question: string; answer: string; costs: Usage[]; diagnostic?: Diagnostic; images?: ChatImage[] }

function DiagnosticDetails({ entry }: { entry: Diagnostic }) {
  return (
    <details className="study-ai-diagnostic">
      <summary>查看诊断 · {entry.id}</summary>
      <small>
        {entry.reason} {entry.model} · {entry.durationMs} 毫秒
      </small>
      <small>
        资料 {entry.contextChars} 字，选用 {entry.sentContextChars} 字。回复上限为
        {limitLabel(entry.maxTokens)}。
      </small>
      <CopyButton text={JSON.stringify(entry, null, 2)} label="复制本次诊断" />
    </details>
  )
}

export function StudyAiPanel({
  scope,
  replyLimit,
  context,
  purpose,
  ready,
  openSettings,
  bankId,
  onReturnToMaterial,
}: {
  scope: string
  replyLimit?: ReplyLimitControl
  context: string
  purpose: '资料问答' | '学习总结'
  ready: boolean
  openSettings: () => void
  bankId?: string
  onReturnToMaterial?: () => void
}) {
  const task = useAiRequest<Turn[]>(scope)
  const imageDraft=useChatImages('study:'+scope)
  const { busy, error, pending } = task.state
  const replies = task.state.value ?? []
  const [question, setQuestion] = useState(pending ?? '')
  const [expanded, setExpanded] = useState<number | null>(replies.length ? replies.length - 1 : null)
  useEffect(() => {
    if (replies.length) {
      setExpanded(replies.length - 1)
      setQuestion('')
    }
  }, [replies.length])
  const errorId = error?.match(/诊断编号 ([a-f0-9]+)/)?.[1]
  const failure = errorId ? readDiagnostics().find((entry) => entry.id === errorId) : undefined
  async function run(continuing?: number, compact = false) {
    const earlier = continuing == null ? undefined : replies[continuing]
    const images=purpose==='资料问答'?(earlier?.images??imageDraft.images):[]
    const text = purpose === '学习总结' ? summaryQuestion : (earlier?.question ?? question.trim()) || (images.length?'请结合资料分析图片中的内容。':'')
    if (!text || busy || !context.trim() || imageDraft.loading) return
    if (!ready) {
      openSettings()
      return
    }
    const ok=await task.run(
      async (previous) => {
        let cost: Usage | undefined
        let diagnostic: Diagnostic | undefined
        const answer = await studyContextAsk(context, text, purpose, bankId, (r) => (cost = r), {
          continuation: earlier?.answer,
          images,
          compact,
          onDiagnostic: (entry) => {
            diagnostic = entry
          },
        })
        const costs = cost ? [...(earlier?.costs ?? []), cost] : (earlier?.costs ?? [])
        const next = previous?.slice() ?? []
        if (earlier && continuing != null)
          next[continuing] = { ...earlier, answer: earlier.answer + '\n\n' + answer, costs, diagnostic }
        else next.push({ question: text, answer, costs, diagnostic, ...(images.length?{images}:{}) })
        return next
      },
      message,
      text,
    )
    if(ok&&continuing==null)imageDraft.clear()
  }
  return (
    <section className="card stack study-ai">
      <div className={'between study-ai-header' + (onReturnToMaterial ? ' study-ai-sticky' : '')}>
        <h3>
          <Sparkles size={17} />
          {purpose === '资料问答' ? '就当前资料问 AI' : 'AI 学习总结'}
        </h3>
        <div className="row study-ai-header-actions">
          {!!replies.length && <span className="badge">{replies.length} 轮</span>}
          {onReturnToMaterial && (
            <button type="button" className="outline" onClick={onReturnToMaterial}>
              <ArrowUp size={15} />
              返回资料
            </button>
          )}
        </div>
      </div>
      <small>
        {purpose === '资料问答'
          ? '这一区域是独立的资料问答，回复不会改写原资料；点击才调用已设置的 AI。'
          : '基于当前范围的练习摘要与最近作答记录，点击才调用已设置的 AI。'}
      </small>
      {!!replies.length && (
        <div
          className="stack study-ai-turns"
          aria-label={purpose === '资料问答' ? '资料问答记录' : '学习总结记录'}
        >
          {replies.map((r, i) => {
            const open = expanded === i
            const label = purpose === '资料问答' ? '我的提问' : '总结任务'
            return (
              <article key={i} className="study-ai-turn">
                <button
                  type="button"
                  className="study-ai-turn-toggle"
                  aria-expanded={open}
                  aria-label={`${open ? '折叠' : '展开'}第 ${i + 1} 轮`}
                  onClick={() => setExpanded((x) => (x === i ? null : i))}
                >
                  <span className="study-ai-turn-label">
                    <MessageCircle size={16} />
                    {label} {String(i + 1).padStart(2, '0')}
                  </span>
                  {!open && <span className="study-ai-turn-preview">{r.question}</span>}
                  {open ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                </button>
                {open && (
                  <>
                    <div className="study-ai-question">
                      <ChatImages images={r.images}/><MarkdownText text={r.question} />
                    </div>
                    <div className="study-ai-answer stack">
                      <div className="between study-ai-answer-head">
                        <strong>
                          <Sparkles size={16} /> {purpose === '资料问答' ? 'AI 回复' : 'AI 总结'}
                        </strong>
                        <CopyButton text={r.answer} label="复制完整回复" />
                      </div>
                      {r.costs.map((cost, index) => (
                        <ReplyCost
                          key={cost.id}
                          row={cost}
                          label={
                            r.costs.length === 1 ? '本次回复' : index === 0 ? '首次回复' : '续答 ' + index
                          }
                        />
                      ))}
                      {r.diagnostic?.outcome === 'partial' && (
                        <div className="stack study-ai-partial">
                          <strong>回复达到上限，已保留正文。</strong>
                          <small>本次回复上限为 {limitLabel(r.diagnostic.maxTokens)}。</small>
                          {replyLimit && <ReplyLimitField {...replyLimit} inline />}
                          <small>续答会再次调用 AI，可能产生费用。</small>
                          <button type="button" className="outline" disabled={busy} onClick={() => run(i)}>
                            继续回答
                          </button>
                          <DiagnosticDetails entry={r.diagnostic} />
                        </div>
                      )}
                      <PagedStudyText
                        key={i}
                        field={'study-ai-reply-' + i}
                        text={r.answer}
                        target={650}
                        label="AI 回复目标页码"
                      />
                    </div>
                  </>
                )}
              </article>
            )
          })}
        </div>
      )}
      {busy && (
        <p className="muted" role="status">
          正在分析，请稍候…
        </p>
      )}
      <div className="study-ai-compose stack">
        {purpose === '资料问答' && (
          <label className="field">
            我的新提问
            <textarea
              aria-label="资料提问"
              placeholder="想了解这份资料中的什么？"
              maxLength={1500}
              disabled={busy}
              value={busy ? (pending ?? question) : question}
              onChange={(e) => setQuestion(e.target.value)}
            />
          </label>
        )}
        {purpose==='资料问答'&&<ChatImagePicker draft={imageDraft} disabled={busy}/>}
        <div className="study-ai-actions">
          <CopyContextButton
            disabled={!context.trim()}
            build={() =>
              studyPrompt(
                context,
                (busy ? pending : question) ?? '',
                purpose,
                expanded == null ? undefined : replies[expanded],
              )
            }
          />
          <button
            className="outline"
            disabled={busy || imageDraft.loading || !context.trim() || (purpose === '资料问答' && !question.trim()&&!imageDraft.images.length)}
            onClick={() => run()}
          >
            {busy ? '分析中…' : purpose === '资料问答' ? '发送资料问题' : '生成 AI 总结'}
          </button>
        </div>
        {error && <p role="alert">{error}</p>}
        {failure && (
          <>
            {replyLimit &&
              (failure.finishReason === 'length' ||
                failure.finishReason === 'max_tokens' ||
                [400, 413, 422].includes(failure.status ?? 0)) && <ReplyLimitField {...replyLimit} inline />}
            <DiagnosticDetails entry={failure} />
            {purpose === '资料问答' && !!question.trim() && (
              <button type="button" className="outline" disabled={busy} onClick={() => run(undefined, true)}>
                用精简资料重试
              </button>
            )}
          </>
        )}
      </div>
    </section>
  )
}
