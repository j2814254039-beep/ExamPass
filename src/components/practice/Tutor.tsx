import type { Bank, Question, Entry } from '../../type/quiz.ts'
import type { Data } from '../../type/data.ts'
import type { KeyProps } from '../../type/settings.ts'
import { aiScope } from '../../features/ai/requestState.ts'
import { accountOf } from '../../features/usage/usage.ts'
import { useAiRequest } from '../../hooks/useAiRequest.ts'
import { useChatImages } from '../../hooks/useChatImages.ts'
import { useState, useRef, useEffect } from 'react'
import type { DialogMessage } from '../../type/assistant.ts'
import { ask } from '../../api/study.ts'
import { message } from '../../shared/message.ts'
import { Sparkles, Send } from 'lucide-react'
import { CopyContextButton } from '../ai/CopyContextButton.tsx'
import { buildQuestionContext } from '../../features/ai/questionContext.ts'
import { KeyForm } from '../settings/KeyForm.tsx'
import { CopyButton } from '../common/CopyText.tsx'
import { ChatImages, ChatImagePicker } from '../ai/ChatImagePicker.tsx'
import { MarkdownText } from '../common/MarkdownText.tsx'
import { ReplyCost, RequestCost } from '../usage/RequestCost.tsx'
import { DEFAULT_TUTOR_TEMPLATES } from '../../core/defaults.ts'

export function Tutor({
  bank,
  q,
  entry,
  data,
  change,
  keys,
  open,
  onToggle,
  inputRef,
}: {
  bank: Bank
  q: Question
  entry: Entry
  data: Data
  change: (patch: Partial<Entry>) => void
  keys: KeyProps
  open: boolean
  onToggle: () => void
  inputRef?: React.RefObject<HTMLInputElement | null>
}) {
  const question = bank.questions.indexOf(q)
  const scope = aiScope('tutor', accountOf(bank), question, q.stem)
  const task = useAiRequest<void>(scope)
  const imageDraft = useChatImages(scope)
  const { busy, error, pending: pendingText } = task.state
  const [input, setInput] = useState('')
  const log = useRef<HTMLDivElement>(null)
  const messages = entry.messages || []
  const expanded = open || messages.length > 0 || busy
  const lastAsk = data.usage?.find(
    (r) => r.purpose === '题目追问' && r.bankId === accountOf(bank) && r.question === question,
  )
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight
  }, [messages.length, busy])
  async function send(override?: string) {
    const images = imageDraft.images
    const text =
      (override ?? input).trim() || (images.length ? '请帮我检查图片中的解题过程，指出问题并解释。' : '')
    if (!text || busy || imageDraft.loading || !keys.ready) return
    const pending: DialogMessage[] = [
      ...messages,
      { role: 'user', content: text, ...(images.length ? { images } : {}) },
    ]
    const ok = await task.run(
      async () => {
        let usageId: string | undefined
        const content = await ask(
          data,
          q,
          bank.pages,
          pending,
          !!entry.result,
          entry.draft || [],
          accountOf(bank),
          question,
          (r) => (usageId = r.id),
        )
        change({ messages: [...pending, { role: 'assistant', content, usageId }] })
      },
      message,
      text,
    )
    if (ok) {
      if (!override) setInput('')
      imageDraft.clear()
    }
  }
  return (
    <section
      className={expanded ? 'paper tutor-card' : 'paper tutor-card collapsed'}
      aria-label="本题 AI 追问"
    >
      <div className="between tutor-head">
        <button
          data-pose="chat"
          type="button"
          className="tutor-toggle"
          aria-expanded={expanded}
          onClick={onToggle}
        >
          <Sparkles size={18} />
          <strong>本题 AI 追问</strong>
          {messages.length > 0 ? (
            <span className="badge">{messages.length} 条记录</span>
          ) : (
            <small>{expanded ? '收起' : '点击展开提问'}</small>
          )}
        </button>
        {expanded && (
          <div className="row">
            <CopyContextButton
              build={() =>
                buildQuestionContext({
                  question: q,
                  pages: bank.pages,
                  submitted: !!entry.result,
                  answers: entry.result?.values ?? entry.draft ?? [],
                  messages,
                  pendingQuestion: pendingText,
                  inputQuestion: input,
                })
              }
            />
            {!!messages.length && (
              <button
                type="button"
                disabled={busy}
                className="link"
                onClick={() => {
                  task.clear()
                  change({ messages: [] })
                }}
              >
                清空对话
              </button>
            )}
          </div>
        )}
      </div>

      {expanded && (
        <>
          {!keys.ready && <KeyForm keys={keys} />}

          {(messages.length > 0 || busy) && (
            <div className="messages inline-messages" ref={log} aria-live="polite">
              {messages.map((m, i) => (
                <div key={i} className={`msg ${m.role}`}>
                  <div className="between msg-head">
                    <small>{m.role === 'user' ? '我的提问' : 'AI 老师'}</small>
                    {m.role === 'assistant' && <CopyButton text={m.content} label="复制回复" />}
                  </div>
                  <div className="msg-body">
                    <ChatImages images={m.images} />
                    <MarkdownText text={m.content} prose={m.role === 'assistant'} />
                  </div>
                  {m.role === 'assistant' && <ReplyCost row={data.usage?.find((r) => r.id === m.usageId)} />}
                </div>
              ))}
              {busy && pendingText && (
                <div className="msg user pending-message">
                  <small>我的提问</small>
                  <ChatImages images={imageDraft.images} />
                  <p>{pendingText}</p>
                </div>
              )}
              {busy && (
                <div className="msg assistant waiting-message" role="status">
                  <small>AI 老师</small>
                  <p>
                    <span className="waiting-dots" aria-hidden="true">
                      <i />
                      <i />
                      <i />
                    </span>
                    正在等待 AI 回复…
                  </p>
                </div>
              )}
            </div>
          )}

          <div className="row tutor-chips">
            {(data.tutorTemplates ?? DEFAULT_TUTOR_TEMPLATES)
              .filter(
                (t) =>
                  t.label.trim() &&
                  t.prompt.trim() &&
                  (t.phase === 'all' || t.phase === (entry.result ? 'after' : 'before')),
              )
              .map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className="outline"
                  disabled={busy}
                  onClick={() => {
                    setInput(t.prompt)
                    inputRef?.current?.focus()
                  }}
                >
                  {t.label}
                </button>
              ))}
          </div>

          {error && <p role="alert">{error}</p>}

          {(busy || error) && <RequestCost row={lastAsk} />}
          <ChatImagePicker draft={imageDraft} disabled={busy} history />
          <form
            className="row tutor-form"
            onSubmit={(e) => {
              e.preventDefault()
              send()
            }}
          >
            <input
              ref={inputRef}
              aria-label="提问内容"
              placeholder={entry.result ? '针对本题继续追问…' : '提问（提交前仅提示思路，不给最终答案）…'}
              maxLength={1500}
              value={input}
              disabled={busy}
              onChange={(e) => setInput(e.target.value)}
            />
            <button
              data-pose="chat"
              className="solid"
              aria-label="发送问题"
              disabled={
                (!input.trim() && !imageDraft.images.length) || !keys.ready || busy || imageDraft.loading
              }
            >
              <Send size={18} />
              发送
            </button>
          </form>
        </>
      )}
    </section>
  )
}
