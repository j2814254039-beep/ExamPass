import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { MessageCircle, Plus, Send, Settings as Gear, Sparkles, Trash2, UserRound } from 'lucide-react'
import {
  chatWithAssistant,
  createEmbedding,
  hasKey,
  reflectProfileAndMemory,
  type RequestOverride,
} from './ai.ts'
import {
  createSession,
  type AssistantState,
  type ChatSession,
  type MemoryItem,
} from './assistant.ts'
import { KeyForm, message, type KeyProps } from '../../shared/Panels.tsx'
import { DEFAULT_AI_CONFIG, type Data, type DialogMessage } from '../../core/quiz.ts'

const STARTERS = [
  '介绍一下 ExamPass 有哪些核心功能？',
  '怎么把新资料合并到已有题库并控制去重费用？',
  '怎么使用划词标注、自定义色板和导入字体？',
  '帮我制定一份期末刷题与错题复盘计划',
]

// Keep requests alive across page changes, without saving transient state in backups.
export function useAssistantRequests(assistant?: AssistantState) {
  const latest = useRef(assistant)
  useLayoutEffect(() => { latest.current = assistant }, [assistant])
  const [pending, setPending] = useState<Record<string, 'busy' | { error: string }>>({})
  function finish(id: string, error?: string) {
    setPending((previous) => {
      const next = { ...previous }
      if (error) next[id] = { error }
      else delete next[id]
      return next
    })
  }
  return {
    latest,
    pending,
    start: (id: string) => setPending((previous) => ({ ...previous, [id]: 'busy' })),
    finish,
  }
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
  updateAssistant: (patch: Partial<AssistantState> | ((current: AssistantState) => Partial<AssistantState> | null)) => void
  onOpenSettings: () => void
}) {
  const st: AssistantState = data.assistant || {}
  const [initialSession] = useState(() => createSession('默认对话'))
  const sessions: ChatSession[] = st.sessions?.length ? st.sessions : [initialSession]
  const activeId = sessions.some((s) => s.id === st.activeSessionId) ? st.activeSessionId! : sessions[0].id
  const active = sessions.find((s) => s.id === activeId) || sessions[0]

  const customProfile = st.assistantProfileId
    ? (st.profiles || []).find((p) => p.id === st.assistantProfileId)
    : undefined
  const activeSlot = customProfile?.id || st.activeProfileId || 'default'
  const override: RequestOverride = customProfile
    ? {
        slot: customProfile.id,
        config: {
          apiUrl: customProfile.apiUrl,
          model: customProfile.model,
          temperature: customProfile.temperature,
          frequencyPenalty: customProfile.frequencyPenalty,
          presencePenalty: customProfile.presencePenalty,
          rate: customProfile.rate,
        },
      }
    : { slot: activeSlot, config: data.ai || DEFAULT_AI_CONFIG }

  const [slotReady, setSlotReady] = useState(!customProfile && keys.ready)
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const input = drafts[active.id] || ''
  const setInput = (text: string) => setDrafts((all) => ({ ...all, [active.id]: text }))
  const request = requests.pending[active.id]
  const busy = request === 'busy'
  const error = !busy && request?.error
  const [reflecting, setReflecting] = useState(false)
  const [status, setStatus] = useState('')
  const logRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let current = true
    setSlotReady(!customProfile && keys.ready)
    hasKey(activeSlot).then(ok => { if (current) setSlotReady(ok) }).catch(() => {})
    return () => { current = false }
  }, [activeSlot, keys.ready, customProfile])

  useEffect(() => {
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight
  }, [active.id, active.messages.length, busy])

  function saveSessions(next: ChatSession[], nextActiveId = active.id) {
    updateAssistant({ sessions: next, activeSessionId: nextActiveId })
  }

  function newSession() {
    const s = createSession(`会话 ${sessions.length + 1}`)
    saveSessions([s, ...sessions], s.id)
    setStatus('')
  }

  function deleteSession(id: string) {
    setDrafts((all) => {
      const next = { ...all }
      delete next[id]
      return next
    })
    requests.finish(id)
    const rest = sessions.filter((s) => s.id !== id)
    if (!rest.length) {
      const fresh = createSession('默认对话')
      saveSessions([fresh], fresh.id)
      return
    }
    saveSessions(rest, active.id === id ? rest[0].id : active.id)
  }

  async function runReflect(recent: DialogMessage[]) {
    if (reflecting || recent.length < 2) return
    setReflecting(true)
    setStatus('')
    try {
      const { profile, newMemories } = await reflectProfileAndMemory(data, recent, override)
      if (!requests.latest.current?.sessions?.some((s) => s.id === active.id)) return
      const existing = requests.latest.current.memories || []
      const added: MemoryItem[] = []
      for (const content of newMemories) {
        if (existing.some((m) => m.content === content)) continue
        const vector = st.vectorEnabled
          ? await createEmbedding(
              content,
              {
                model: st.embeddingModel || 'text-embedding-3-small',
                apiUrl: st.embeddingApiUrl,
                dimensions: st.embeddingDimensions,
                slot: st.embeddingProfileId || 'embedding',
              },
              override,
            )
          : undefined
        added.push({
          id: crypto.randomUUID().slice(0, 8),
          content,
          source: 'assistant',
          sessionId: active.id,
          at: Date.now(),
          ...(vector ? { vector } : {}),
        })
      }
      updateAssistant((current) => {
        if (!current.sessions?.some((s) => s.id === active.id)) return null
        const kept = current.memories || []
        const fresh = added.filter((item) => !kept.some((m) => m.content === item.content))
        return {
          ...(current.userProfile === st.userProfile ? { userProfile: profile } : {}),
          memories: [...fresh, ...kept].slice(0, 80),
        }
      })
      setStatus(added.length ? `已更新用户画像并存入 ${added.length} 条新记忆` : '已更新用户画像')
    } catch {
      // Silent best-effort when auto-reflecting
    } finally {
      setReflecting(false)
    }
  }

  async function send(preset?: string) {
    const q = (preset ?? input).trim()
    if (!q || busy) return
    requests.start(active.id)
    setStatus('')
    const now = Date.now()
    const nextTitle =
      active.messages.length === 0 && /^(默认对话|新会话|会话 \d+)$/.test(active.title)
        ? q.slice(0, 18)
        : active.title
    const userMsg: DialogMessage = { role: 'user', content: q }
    const optimistic: ChatSession = {
      ...active,
      title: nextTitle,
      messages: [...active.messages, userMsg],
      updatedAt: now,
    }
    saveSessions(sessions.map((s) => (s.id === active.id ? optimistic : s)), active.id)
    if (!preset) setInput('')

    try {
      const reply = await chatWithAssistant(data, active, q, override)
      const completedMessages: DialogMessage[] = [...optimistic.messages, { role: 'assistant', content: reply }]
      const updatedSession: ChatSession = {
        ...optimistic,
        messages: completedMessages,
        summary: completedMessages
          .slice(-4)
          .map((m) => `${m.role === 'user' ? '问' : '答'}: ${m.content.slice(0, 80)}`)
          .join(' | '),
        updatedAt: Date.now(),
      }
      // Only the exact turn we sent can receive the reply. Never reactivate a deleted chat.
      updateAssistant((current) => {
        if (!current.sessions?.includes(optimistic)) return null
        return { sessions: current.sessions.map((s) => (s === optimistic ? updatedSession : s)) }
      })
      requests.finish(active.id)
      const userTurns = completedMessages.filter((m) => m.role === 'user').length
      if (userTurns % 3 === 0 && requests.latest.current?.sessions?.includes(optimistic)) {
        runReflect(completedMessages)
      }
    } catch (e) {
      requests.finish(active.id, message(e))
    }
  }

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
            disabled={reflecting || active.messages.length < 2 || !slotReady}
            onClick={() => runReflect(active.messages)}
          >
            <UserRound size={16} />
            {reflecting ? '提炼中…' : '更新画像与记忆'}
          </button>
          <button type="button" className="outline" onClick={onOpenSettings}>
            <Gear size={16} />
            人设与渠道设置
          </button>
        </div>
      </div>

      {st.userProfile?.summary && (
        <div className="soft-note between">
          <small>
            <b>当前适配画像：</b>
            {st.userProfile.summary}
            {st.userProfile.style ? ` · 风格：${st.userProfile.style}` : ''}
          </small>
          <small className="muted">共享记忆 {(st.memories || []).length} 条</small>
        </div>
      )}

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
              <div
                key={s.id}
                className={s.id === active.id ? 'session-item active' : 'session-item'}
              >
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
                  <span>{s.title}</span>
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
                      <Sparkles size={16} /> 你好！你可以问我 ExamPass 任何功能的用法，也可以直接聊复习规划、概念难点；我会记住你的学习习惯并逐步调整讲解方式。
                    </div>
                    <div className="row tutor-chips">
                      {STARTERS.map((q) => (
                        <button key={q} type="button" className="outline" disabled={busy} onClick={() => send(q)}>
                          {q}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  active.messages.map((m, i) => (
                    <div key={i} className={m.role === 'user' ? 'msg user' : 'msg assistant'}>
                      <small>{m.role === 'user' ? '我' : 'AI 助手'}</small>
                      <p>{m.content}</p>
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
                <button className="solid" disabled={busy || !input.trim()}>
                  <Send size={16} />
                  发送
                </button>
              </form>
            </>
          )}
        </section>
      </div>
    </div>
  )
}
