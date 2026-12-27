import type { Diagnostic } from './diagnostics.ts'

// Only application-defined descriptions may be persisted. Never copy provider errors,
// prompts, URLs, response bodies or arbitrary finish reasons into a diagnostic.
export class CompletionError extends Error {
  readonly status?: number
  constructor(message: string, status?: number) {
    super(message)
    this.status = status
  }
}

export class LengthLimitError extends CompletionError {}

export function httpFailure(status: number, body = '') {
  const messages: Record<number, string> = {
    400: '接口拒绝了请求参数，请检查模型、输入长度与输出上限。',
    401: '请在设置中检查 API Key 是否正确。',
    402: 'AI 账号余额不足。',
    403: '当前账号无权使用该接口或模型。',
    404: '接口地址或模型名称不存在，请在设置中检查。',
    408: 'AI 请求超时，请稍后重试。',
    413: '发送的资料超出接口大小限制，请缩减输入。',
    422: '模型不支持当前请求参数，请检查模型和长度限制。',
    429: '请求较多，请稍后重试。',
    504: 'AI 接口响应超时，请稍后重试。',
  }
  const contextLimit =
    (status === 400 || status === 422) &&
    /context_length_exceeded|maximum context length|context window|上下文长度/i.test(body.slice(0, 4096))
  const reason = contextLimit
      ? '输入与预留回复超出模型上下文限制，请缩减输入。'
      : messages[status] || '请求未完成，请检查接口配置与网络后重试。'
  const Failure = contextLimit || status === 413 ? LengthLimitError : CompletionError
  return new Failure(reason + '（HTTP ' + status + '）', status)
}

export function diagnosticModel(name: string) {
  return /^[\w.:-]{1,80}$/.test(name) && !/^(?:sk-|key-|bearer|token-)/i.test(name) ? name : '自定义模型'
}

export function readCompletion(body: string, log: Diagnostic, onUsage: (usage: unknown) => void) {
  let result
  try {
    result = JSON.parse(body)
  } catch {
    throw new CompletionError(
      body.trim()
        ? '接口返回的内容不是有效 JSON，请检查接口地址和响应格式。'
        : '接口返回了空响应，请稍后重试。',
    )
  }
  onUsage(result?.usage)
  const choice = result?.choices?.[0]
  if (!choice)
    throw new CompletionError(
      result?.error ? '接口返回错误，未提供 AI 回复。' : '接口响应中缺少回复选项，请检查模型兼容性。',
    )
  const reason = choice.finish_reason
  if (reason != null)
    log.finishReason = [
      'stop',
      'length',
      'max_tokens',
      'content_filter',
      'tool_calls',
      'function_call',
    ].includes(reason)
      ? reason
      : 'other'
  if (reason === 'content_filter' || choice.message?.refusal)
    throw new CompletionError('模型拒绝回答或回复被内容过滤。')
  const content = choice.message?.content
  let text =
    typeof content === 'string'
      ? content.trim()
      : Array.isArray(content)
        ? content
            .map((p) => (typeof p?.text === 'string' ? p.text : ''))
            .join('')
            .trim()
        : ''
  const truncated = reason === 'length' || reason === 'max_tokens'
  if (truncated) {
    // A stop in the middle of the optional memory suffix must not expose internal text.
    const marker = '<EXAMPASS_MEMORY>'
    const start = text.indexOf(marker)
    if (start >= 0) text = text.slice(0, start).trimEnd()
    else {
      const tail = text.lastIndexOf('<')
      if (tail >= 0 && marker.startsWith(text.slice(tail))) text = text.slice(0, tail).trimEnd()
    }
  }
  log.outputChars = text.length
  if (truncated && !text)
    throw new LengthLimitError('模型达到输出上限，未返回可显示的正文。请缩短问题或切换模型。')
  if (!text)
    throw new CompletionError(
      choice.message?.reasoning_content
        ? '模型仅返回推理过程，没有可显示的答案。'
        : '模型未返回正文，请检查模型设置或重试。',
    )
  if (truncated && log.purpose !== '资料问答')
    throw new LengthLimitError('模型达到输出上限，未能生成完整结果。请缩小任务范围。')
  return { text, truncated }
}
