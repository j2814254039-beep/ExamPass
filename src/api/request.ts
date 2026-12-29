import { AiCancelled } from '../features/ai/connections.ts'
import type { AiRequest, Diagnostic } from '../type/api.ts'
import type { AiConfig } from '../type/settings.ts'
import { getAiConfig, getActiveKeySlot, normalizeApiUrl, keyFor } from './config.ts'
import { DEFAULT_AI_CONFIG } from '../core/defaults.ts'
import { validChatImages, messagePayload } from '../features/ai/chatImages.ts'
import { CompletionError, diagnosticModel, readCompletion } from './completion.ts'
import {
  memoryRuntimeData,
  isBusinessRequest,
  summaryInstruction,
  unpackMemoryReply,
  recordBusinessMemory,
} from '../features/ai/memoryRuntime.ts'
import { native } from './device.ts'
import { memoryInstruction, personaInstruction } from './context.ts'
import { materialReplyLimit } from '../features/ai/replyLimit.ts'
import { structuredReplyTokens } from '../features/import/budget.ts'
import { beginUsage } from '../features/usage/usage.ts'
import { resolvePersona } from '../features/ai/themePersona.ts'
import { sendCompletion } from './transport.ts'
import { embedForState } from './embedding.ts'
import { recordDiagnostic } from '../features/ai/diagnostics.ts'

export async function request({
  group,
  source,
  system,
  messages,
  structured,
  override,
  memoryQuery = '',
  contextData,
  onCost,
  study,
  checkResult,
}: AiRequest) {
  const active = getAiConfig()
  const cfg: AiConfig = {
    ...active,
    ...(override?.config || {}),
    apiUrl: (override?.config?.apiUrl || active.apiUrl || '').trim() || DEFAULT_AI_CONFIG.apiUrl,
    model: (override?.config?.model || active.model || '').trim() || DEFAULT_AI_CONFIG.model,
  }
  const useSlot = override?.slot || getActiveKeySlot()
  const endpoint = normalizeApiUrl(cfg.apiUrl)
  const model = (cfg.model || '').trim() || DEFAULT_AI_CONFIG.model
  const isDeepSeek = new URL(endpoint).origin === 'https://api.deepseek.com'
  const currentImages = validChatImages(messages.at(-1)?.images)
  const knownTextOnly = isDeepSeek && /^(?:deepseek-v4-pro|deepseek-reasoner)$/i.test(model)
  if (knownTextOnly && currentImages.length)
    throw new CompletionError('当前 DeepSeek 模型不支持图片，请切换为 deepseek-flash 后发送。')
  const payloadMessages = messagePayload(messages, !knownTextOnly)
  const hasImages = payloadMessages.some((m) => Array.isArray(m.content))
  const memoryData = memoryRuntimeData() || contextData
  if (!native && !keyFor(useSlot)) throw Error('请先在设置中填写 API Key。')
  const contextualMemory = await memoryInstruction(source, memoryQuery, memoryData)
  const capture = Boolean(memoryRuntimeData() && isBusinessRequest(source))
  const persona = personaInstruction(memoryData)
  const instructions = [
    system,
    persona,
    contextualMemory,
    capture ? summaryInstruction(structured, source) : '',
  ]
    .filter(Boolean)
    .join('\n\n')
  const maxTokens =
    source.purpose === '资料问答'
      ? materialReplyLimit(cfg.materialReplyTokens)
      : source.purpose === 'AI 去重'
        ? 512
        : source.purpose === '单词查询'
          ? 1600
          : structured
            ? structuredReplyTokens
            : 1600
  const bodyObj: Record<string, unknown> = {
    model,
    stream: false,
    ...(isDeepSeek ? { thinking: { type: 'disabled' } } : {}),
    ...(maxTokens === 'auto' ? {} : { max_tokens: maxTokens }),
    ...(structured ? { response_format: { type: 'json_object' } } : {}),
    messages: [{ role: 'system', content: instructions }, ...payloadMessages],
  }
  if (typeof cfg.temperature === 'number' && Number.isFinite(cfg.temperature)) {
    bodyObj.temperature = Math.min(2, Math.max(0, cfg.temperature))
  }
  if (typeof cfg.frequencyPenalty === 'number' && Number.isFinite(cfg.frequencyPenalty)) {
    bodyObj.frequency_penalty = Math.min(2, Math.max(-2, cfg.frequencyPenalty))
  }
  if (typeof cfg.presencePenalty === 'number' && Number.isFinite(cfg.presencePenalty)) {
    bodyObj.presence_penalty = Math.min(2, Math.max(-2, cfg.presencePenalty))
  }
  const payload = JSON.stringify(bodyObj)
  if (!native && !keyFor(useSlot)) throw Error('请先在设置中填写 API Key。')
  const finish = beginUsage(source, model, endpoint, cfg.rate, group)
  const log: Diagnostic = {
    id: crypto.randomUUID().slice(0, 6),
    at: Date.now(),
    purpose: source.purpose,
    model: diagnosticModel(model),
    inputChars: instructions.length + messages.reduce((n, m) => n + m.content.length, 0),
    contextChars: study?.contextChars,
    sentContextChars: study?.sentContextChars,
    personaSource: persona ? resolvePersona(memoryData).source : 'none',
    outputChars: 0,
    maxTokens,
    durationMs: 0,
    outcome: 'error',
    reason: 'AI 请求处理失败。',
  }
  let usage: unknown
  try {
    const body = await sendCompletion(endpoint, payload, useSlot, finish.signal)
    log.status = 200
    const { text, truncated } = readCompletion(body, log, (value) => {
      usage = value
    })
    let answer = text
    const processed =
      capture && !truncated ? unpackMemoryReply(text, structured, source, memoryQuery) : undefined
    if (processed) answer = processed.content
    log.outcome = truncated ? 'partial' : 'success'
    log.reason = truncated ? '达到输出上限，已保留部分正文。' : '已收到回复。'
    if (checkResult) {
      // Receiving an HTTP response does not mean its business result is usable.
      try {
        log.outcome = checkResult(answer, log)
      } catch (error) {
        log.outcome = 'error'
        throw error
      }
    }
    if (processed && log.outcome !== 'error') {
      const cue =
        source.purpose === '资料问答'
          ? study?.userCue
          : ['AI 助手', '题目追问'].includes(source.purpose) && messages.at(-1)?.role === 'user'
            ? messages.at(-1)?.content
            : undefined
      recordBusinessMemory(source, processed.summary, memoryQuery, embedForState, cue)
    }
    return answer
  } catch (error) {
    if (error instanceof AiCancelled) {
      log.outcome = 'cancelled'
      log.reason = error.message
      throw error
    }
    if (error instanceof CompletionError) {
      log.status = error.status ?? log.status
      log.reason = error.message
      if (hasImages && (error.status === 400 || error.status === 422))
        log.reason += ' 本次包含图片，请确认所选模型和兼容接口支持 image_url 图像输入。'
    }
    if (
      hasImages &&
      error instanceof CompletionError &&
      (error.status === 400 || error.status === 422) &&
      !study
    )
      throw new CompletionError(log.reason, error.status)
    if (study) throw Error(log.reason + '（诊断编号 ' + log.id + '）')
    throw error
  } finally {
    const row = finish(log.outcome === 'success' || log.outcome === 'partial', usage)
    log.durationMs = Date.now() - log.at
    log.promptTokens = row.input
    log.completionTokens = row.output
    try {
      recordDiagnostic(log)
    } catch {}
    try {
      study?.onDiagnostic?.(log)
    } catch {}
    try {
      onCost?.(row)
    } catch {}
  }
}
