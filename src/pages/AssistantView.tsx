import { useAssistantChat } from '../hooks/useAssistantChat.ts'
import type { ChatSession, AssistantState, UserProfileField } from '../type/assistant.ts'
import type { Data } from '../type/data.ts'
import type { KeyProps } from '../type/settings.ts'
import type { useAssistantRequests } from '../hooks/useAssistantRequests.ts'
import { useRef, useEffect } from 'react'
import { USER_PROFILE_LABELS } from '../features/ai/assistant.ts'
import { unreviewed, storeOf, allRecords } from '../features/ai/globalMemory.ts'
import { UserRound, Settings as Gear, Plus, MessageCircle, Trash2, Sparkles, Send } from 'lucide-react'
import { MarkdownText } from '../components/common/MarkdownText.tsx'
import { KeyForm } from '../components/settings/KeyForm.tsx'
import { ChatImages, ChatImagePicker } from '../components/ai/ChatImagePicker.tsx'
import { ReplyCost } from '../components/usage/RequestCost.tsx'
import { CopyContextButton } from '../components/ai/CopyContextButton.tsx'

const STARTERS = [
  '介绍一下 ExamPass 有哪些核心功能？',
  '怎么把新资料合并到已有题库并控制去重费用？',
  '怎么使用划词标注、自定义色板和导入字体？',
  '帮我制定一份期末刷题与错题复盘计划',
]

function assistantContext(messages: ChatSession['messages'], input: string, busy: boolean) {
  const last = messages.at(-1)
  const sending = busy && last?.role === 'user' ? last : undefined
  const draft = input.trim()
  const history = (sending ? messages.slice(0, -1) : messages).slice(-14)
  const lines = history.map((item) => `${item.role === 'user' ? '用户' : 'AI 助手'}：${item.content}`)
  if (sending) lines.push(`正在发送：${sending.content}`)
  else if (draft) lines.push(`当前输入：${draft}`)
  return lines.join('\n\n')
}

export function AssistantView({
  data,
  keys,
  requests,
  updateAssistant,
  onOpenSettings,
}: {
  data: Data
  keys: KeyProps
  requests: ReturnType<typeof useAssistantRequests>
  updateAssistant: (
    patch: Partial<AssistantState> | ((current: AssistantState) => Partial<AssistantState> | null),
  ) => void
  onOpenSettings: () => void
}) {
  const {
    st,
    setStatus,
    active,
    sessions,
    activeSlot,
    customProfile,
    slotReady,
    setSlotReady,
    input,
    setInput,
    busy,
    error,
    reflecting,
    status,
    imageDraft,
    saveSessions,
    newSession,
    deleteSession,
    runReflect,
    send,
  } = useAssistantChat({ data, keys, requests, updateAssistant })
  const logRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight
  }, [active.id, active.messages.length, busy])

  return (
    <div className="page-view assistant-view">
      <div className="page-head between">
        <div>
          <h1 data-pose="chat">站内 AI 助手</h1>
          <p className="muted">
            内置完整功能指南 · 多会话隔离（主动询问可跨会话回忆） · 当前渠道：
            <b>{customProfile ? `${customProfile.name} (${customProfile.model})` : '跟随主 AI 配置'}</b>
          </p>
        </div>
        <div className="row">
          <button
            type="button"
            className="outline"
            disabled={reflecting || !unreviewed(storeOf(st, data.ai?.apiUrl)).length || !slotReady}
            onClick={runReflect}
          >
            <UserRound size={16} />
            {reflecting ? '记忆处理中…' : '整理全局记忆'}
          </button>
          <button type="button" className="outline" onClick={onOpenSettings}>
            <Gear size={16} />
            全局记忆、人设与设置
          </button>
        </div>
      </div>

      <div className="soft-note between">
        <small>
          <b>全局记忆：</b>
          {allRecords(storeOf(st, data.ai?.apiUrl)).length} 条 · 待整理{' '}
          {unreviewed(storeOf(st, data.ai?.apiUrl)).length} 条
        </small>
        {st.userProfile &&
          Object.keys(USER_PROFILE_LABELS).some((key) => st.userProfile?.[key as UserProfileField]) && (
            <details className="muted">
              <summary>查看当前用户画像</summary>
              {(Object.keys(USER_PROFILE_LABELS) as UserProfileField[])
                .filter((key) => st.userProfile?.[key])
                .map((key) => (
                  <p key={key}>
                    <b>{USER_PROFILE_LABELS[key]}：</b>
                    <MarkdownText text={st.userProfile![key] || ''} />
                  </p>
                ))}
            </details>
          )}
      </div>

      <div className="assistant-layout">
        <aside className="card stack session-list" aria-label="会话列表">
          <div className="between">
            <strong>会话列表</strong>
            <button type="button" className="solid" onClick={newSession}>
              <Plus size={15} />
              新建
            </button>
          </div>
          <div className="stack">
            {sessions.map((s) => (
              <div key={s.id} className={s.id === active.id ? 'session-item active' : 'session-item'}>
                <button
                  type="button"
                  className="session-select"
                  aria-current={s.id === active.id ? 'true' : undefined}
                  onClick={() => {
                    saveSessions(sessions, s.id)
                    setStatus('')
                  }}
                >
                  <MessageCircle size={15} />
                  <span>
                    <MarkdownText text={s.title} copy={false} />
                  </span>
                </button>
                <button
                  type="button"
                  className="icon"
                  aria-label={`删除会话 ${s.title}`}
                  onClick={() => deleteSession(s.id)}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>
          <small className="muted">各会话互不主动干涉；若想回看其他会话，直接问「我之前聊过…」即可。</small>
        </aside>

        <section className="card stack assistant-chat">
          {!slotReady ? (
            <div className="stack">
              <p className="muted">请先为当前渠道保存 API Key，即可开始与站内 AI 助手对话。</p>
              <KeyForm
                slot={activeSlot}
                keys={{
                  ready: slotReady,
                  apiUrl: customProfile?.apiUrl || keys.apiUrl,
                  onKey: (v) => {
                    setSlotReady(v)
                    if (!customProfile) keys.onKey(v)
                  },
                }}
              />
            </div>
          ) : (
            <>
              <div className="messages inline-messages assistant-messages" ref={logRef}>
                {active.messages.length === 0 ? (
                  <div className="stack">
                    <div className="tutor-empty">
                      <Sparkles size={16} /> 你好！你可以问我 ExamPass
                      任何功能的用法，也可以直接聊复习规划、概念难点；我会记住你的学习习惯并逐步调整讲解方式。
                    </div>
                    <div className="row tutor-chips">
                      {STARTERS.map((q) => (
                        <button
                          key={q}
                          type="button"
                          className="outline"
                          disabled={busy}
                          onClick={() => send(q)}
                        >
                          {q}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  active.messages.map((m, i) => (
                    <div key={i} className={m.role === 'user' ? 'msg user' : 'msg assistant'}>
                      <small>{m.role === 'user' ? '我' : 'AI 助手'}</small>
                      <ChatImages images={m.images} />
                      <p>
                        <MarkdownText text={m.content} />
                      </p>
                      {m.role === 'assistant' && (
                        <ReplyCost row={data.usage?.find((r) => r.id === m.usageId)} />
                      )}
                    </div>
                  ))
                )}
                {busy && (
                  <div className="msg assistant">
                    <small>AI 助手</small>
                    <p>正在思考…</p>
                  </div>
                )}
              </div>
              {status && <small className="good">{status}</small>}
              {error && <p role="alert">{error}</p>}
            </>
          )}
          <ChatImagePicker draft={imageDraft} disabled={busy} history />
          <form
            className="row tutor-form"
            onSubmit={(e) => {
              e.preventDefault()
              send()
            }}
          >
            <input
              type="text"
              aria-label="向站内 AI 助手提问"
              placeholder="问功能用法、复习规划，或主动询问「上次聊过什么」…"
              value={input}
              disabled={busy}
              onChange={(e) => setInput(e.target.value)}
            />
            <CopyContextButton
              build={() => assistantContext(active.messages, input, busy)}
              disabled={!active.messages.length && !input.trim()}
            />
            <button
              className="solid"
              disabled={
                !slotReady || busy || imageDraft.loading || (!input.trim() && !imageDraft.images.length)
              }
            >
              <Send size={16} />
              发送
            </button>
          </form>
        </section>
      </div>
    </div>
  )
}
