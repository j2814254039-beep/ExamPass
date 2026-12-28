import { getAiConfig, normalizeApiUrl, keyFor, getActiveKeySlot } from './config.ts'
import type { Source } from '../type/usage.ts'
import {
  memoryRuntimeData,
  isBusinessRequest,
  summaryInstruction,
  unpackMemoryReply,
  recordBusinessMemory,
} from '../features/ai/memoryRuntime.ts'
import { DEFAULT_AI_CONFIG } from '../core/defaults.ts'
import { personaInstruction } from './context.ts'
import { native } from './device.ts'
import { beginUsage } from '../features/usage/usage.ts'
import { sendCompletion } from './transport.ts'
import { embedForState } from './embedding.ts'

export async function recognizeImageToText(
  dataUrl: string,
  fileName: string,
  meta?: { bankId?: string },
): Promise<string> {
  const cfg = getAiConfig()
  const source: Source = { purpose: '图片识别', bankId: meta?.bankId }
  const capture = Boolean(memoryRuntimeData() && isBusinessRequest(source))
  const endpoint = normalizeApiUrl(cfg.apiUrl)
  const model = (cfg.model || '').trim() || DEFAULT_AI_CONFIG.model
  const isDeepSeek = new URL(endpoint).origin === 'https://api.deepseek.com'
  const bodyObj: Record<string, unknown> = {
    model,
    stream: false,
    ...(isDeepSeek ? { thinking: { type: 'disabled' } } : {}),
    max_tokens: 4000,
    messages: [
      {
        role: 'system',
        content:
          '你是精准的课件与试卷文字识别助手。请忠实提取图片中的全部文字、选项、答案、公式（用简洁纯文本或 LaTeX 表示）和图表要点，不要编造不存在的内容，直接输出纯文本。' +
          personaInstruction(memoryRuntimeData()) +
          (capture ? '\n' + summaryInstruction(false, source) : ''),
      },
      {
        role: 'user',
        content: [
          { type: 'text', text: `请识别并提取图片「${fileName}」中的全部文字与题目内容：` },
          { type: 'image_url', image_url: { url: dataUrl } },
        ],
      },
    ],
  }
  const payload = JSON.stringify(bodyObj)
  if (!native && !keyFor()) throw Error('识别图片前请先在设置中填写 API Key。')
  const finish = beginUsage({ purpose: '图片识别', bankId: meta?.bankId }, model, endpoint, cfg.rate)
  let usage: unknown
  let ok = false
  try {
    const body = await sendCompletion(endpoint, payload, getActiveKeySlot())
    try {
      const result = JSON.parse(body)
      usage = result.usage
      const text = result.choices?.[0]?.message?.content?.trim()
      if (!text) throw Error()
      ok = true
      if (capture) {
        const processed = unpackMemoryReply(text as string, false, source)
        recordBusinessMemory(source, processed.summary, '', embedForState)
        return processed.content
      }
      return text as string
    } catch {
      throw Error('未能从图片识别出有效文字，请确认当前模型支持图片输入。')
    }
  } finally {
    finish(ok, usage)
  }
}
