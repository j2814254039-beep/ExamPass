import type { DialogMessage } from '../type/assistant.ts'
import type { Page } from '../type/quiz.ts'

export function parse(text: string) {
  try {
    return JSON.parse(text) as unknown
  } catch {
    throw Error('DeepSeek 回复格式不完整，请重试。')
  }
}

export const user = (content: string): DialogMessage => ({ role: 'user', content })

export function material(pages: Page[]) {
  return pages.map((p) => `[${p.id}] ${p.text}`).join('\n')
}
