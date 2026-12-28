import type { Data } from '../type/data.ts'
import type { ChatSession, ChatImage } from '../type/assistant.ts'
import type { RequestOverride, CostObserver } from '../type/api.ts'
import { retrieveCrossSessionContext, APP_MANUAL_PROMPT } from '../features/ai/assistant.ts'
import { request } from './request.ts'
import { user } from './messages.ts'

export async function chatWithAssistant(
  data: Data,
  session: ChatSession,
  query: string,
  override?: RequestOverride,
  onCost?: CostObserver,
  images?: ChatImage[],
): Promise<string> {
  const st = data.assistant || {}
  const cross = retrieveCrossSessionContext(query, st.sessions, session.id, 4)
  const system = [
    APP_MANUAL_PROMPT,
    '会话规则：不同会话默认独立；只在提供跨会话参考时结合回答。全局记忆只作偏好及学习线索。',
    cross.length
      ? `跨会话历史参考（用户主动提及）：\n${cross.map((c) => `[${c.title}]\n${c.excerpt}`).join('\n---\n')}`
      : '',
  ]
    .filter(Boolean)
    .join('\n\n')
  return request({
    source: { purpose: 'AI 助手', sessionId: session.id },
    system,
    messages: [...session.messages.slice(-14), { ...user(query), images }],
    structured: false,
    override,
    memoryQuery: query,
    contextData: data,
    onCost,
  })
}
