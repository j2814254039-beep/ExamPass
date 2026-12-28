import type { ChatSession, AssistantState, DialogMessage } from '../type/assistant.ts'
import type { Data } from '../type/data.ts'
import type { KeyProps } from '../type/settings.ts'
import type { useAssistantRequests } from './useAssistantRequests.ts'
import { useState, useEffect } from 'react'
import { createSession } from '../features/ai/assistant.ts'
import { useChatImages } from './useChatImages.ts'
import type { RequestOverride } from '../type/api.ts'
import { DEFAULT_AI_CONFIG } from '../core/defaults.ts'
import { useAiRequest } from './useAiRequest.ts'
import { hasKey } from '../api/config.ts'
import { organizeGlobalMemory } from '../api/memory.ts'
import { message } from '../shared/message.ts'
import { chatWithAssistant } from '../api/assistant.ts'

export function useAssistantChat({
  data,
  keys,
  requests,
  updateAssistant,
}: {
  data: Data
  keys: KeyProps
  requests: ReturnType<typeof useAssistantRequests>
  updateAssistant: (
    patch: Partial<AssistantState> | ((current: AssistantState) => Partial<AssistantState> | null),
  ) => void
}) {
  const st: AssistantState = data.assistant || {}
  const [initialSession] = useState(() => createSession('默认对话'))
  const sessions: ChatSession[] = st.sessions?.length ? st.sessions : [initialSession]
  const activeId = sessions.some((s) => s.id === st.activeSessionId) ? st.activeSessionId! : sessions[0].id
  const active = sessions.find((s) => s.id === activeId) || sessions[0]
  const imageDraft = useChatImages('assistant:' + active.id)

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
  const memoryTask = useAiRequest<string>('global-memory')
  const reflecting = memoryTask.state.busy
  const status = memoryTask.state.error || memoryTask.state.value || ''
  const setStatus = (_: string) => memoryTask.clear()
  useEffect(() => {
    let current = true
    setSlotReady(!customProfile && keys.ready)
    hasKey(activeSlot)
      .then((ok) => {
        if (current) setSlotReady(ok)
      })
      .catch(() => {})
    return () => {
      current = false
    }
  }, [activeSlot, keys.ready, customProfile])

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

  async function runReflect() {
    if (reflecting) return
    await memoryTask.run(async () => {
      await organizeGlobalMemory(true, override)
      return '全局记忆整理完成。'
    }, message)
  }

  async function send(preset?: string) {
    const images = imageDraft.images
    const q = (preset ?? input).trim() || (images.length ? '请帮我检查图片中的内容并讲解。' : '')
    if (!q || busy || !slotReady || imageDraft.loading) return
    if (!requests.start(active.id)) return
    setStatus('')
    const now = Date.now()
    const nextTitle =
      active.messages.length === 0 && /^(默认对话|新会话|会话 \d+)$/.test(active.title)
        ? q.slice(0, 18)
        : active.title
    const userMsg: DialogMessage = { role: 'user', content: q, ...(images.length ? { images } : {}) }
    const optimistic: ChatSession = {
      ...active,
      title: nextTitle,
      messages: [...active.messages, userMsg],
      updatedAt: now,
    }
    saveSessions(
      sessions.map((s) => (s.id === active.id ? optimistic : s)),
      active.id,
    )
    if (!preset) setInput('')
    imageDraft.clear()

    try {
      let usageId: string | undefined
      const reply = await chatWithAssistant(data, active, q, override, (r) => (usageId = r.id), images)
      const completedMessages: DialogMessage[] = [
        ...optimistic.messages,
        { role: 'assistant', content: reply, usageId },
      ]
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
    } catch (e) {
      requests.finish(active.id, message(e))
    }
  }

  return {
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
  }
}
