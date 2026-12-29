import { AiCancelled } from '../features/ai/connections.ts'
import { downloadPage } from '../features/updates/updates.ts'
import { native, device } from './device.ts'
import { keyFor } from './config.ts'
import { CompletionError, httpFailure } from './completion.ts'

function guardAiEndpoint(endpoint: string) {
  if (new URL(endpoint).origin === new URL(downloadPage).origin) throw Error('下载站不能用作 AI 接口。')
}

// Keep cancellation active through response body reads, including on older WebViews.
async function transfer(endpoint: string, payload: string | undefined, slot?: string, signal?: AbortSignal) {
  if (signal?.aborted) throw new AiCancelled()
  const models = payload === undefined
  if (native) return device(models ? 'models' : 'request', payload, endpoint, slot, '', signal)

  const controller = new AbortController()
  const abort = () => controller.abort()
  signal?.addEventListener('abort', abort, { once: true })
  const timer = setTimeout(abort, models ? 20000 : 120000)
  try {
    const res = await fetch(endpoint, {
      method: models ? 'GET' : 'POST',
      body: payload,
      headers: {
        Authorization: 'Bearer ' + keyFor(slot),
        ...(!models ? { 'Content-Type': 'application/json' } : {}),
      },
      redirect: 'error',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      signal: controller.signal,
    })
    const body = res.ok || (!models && (res.status === 400 || res.status === 422)) ? await res.text() : ''
    if (signal?.aborted) throw new AiCancelled()
    return { status: res.status, body }
  } catch (error) {
    if (signal?.aborted) throw new AiCancelled()
    if (controller.signal.aborted) throw Error('AI 请求超时。')
    throw error
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', abort)
  }
}

export async function fetchModels(endpoint: string, slot?: string, signal?: AbortSignal) {
  guardAiEndpoint(endpoint)
  const { status, body } = await transfer(endpoint, undefined, slot, signal).catch(error => {
    if (error instanceof AiCancelled) throw error
    throw Error('未连接到 AI 接口，请检查接口地址与网络。')
  })
  if (status === 401 || status === 403) throw Error('API Key 无效或无权限，请检查密钥。')
  if (status === 404) throw Error('未找到模型列表接口（404），请检查接口地址。')
  if (status !== 200) throw Error(`连接校验失败（HTTP ${status}），请检查接口地址与网络。`)
  try {
    const json = JSON.parse(body) as { data?: unknown; models?: unknown } | unknown[]
    const list = Array.isArray(json)
      ? json
      : Array.isArray(json?.data)
        ? json.data
        : Array.isArray(json?.models)
          ? json.models
          : []
    const ids = list
      .map((item) => {
        if (typeof item === 'string') return item.trim()
        if (item && typeof item === 'object') {
          const rec = item as { id?: unknown; name?: unknown }
          if (typeof rec.id === 'string') return rec.id.trim()
          if (typeof rec.name === 'string') return rec.name.trim()
        }
        return ''
      })
      .filter(Boolean)
    return Array.from(new Set(ids)).sort((a, b) => a.localeCompare(b))
  } catch {
    return []
  }
}

export async function sendCompletion(endpoint: string, payload: string, slot?: string, signal?: AbortSignal) {
  guardAiEndpoint(endpoint)
  let status = 0, body = ''
  try {
    ;({ status, body } = await transfer(endpoint, payload, slot, signal))
  } catch (error) {
    if (error instanceof AiCancelled) throw error
    const timeout =
      error instanceof Error && (error.name === 'TimeoutError' || error.message.includes('超时'))
    throw new CompletionError(
      timeout
        ? 'AI 请求超时，请稍后重试。'
        : '未连接到 AI 接口。请检查接口地址与网络，若浏览器限制跨域请求，请使用安装版。',
    )
  }
  if (!status) {
    if (body === 'timeout') throw new CompletionError('AI 请求超时，请稍后重试。')
    if (body === 'tls') throw new CompletionError('AI 接口安全连接失败，请检查服务器证书。')
    throw new CompletionError('未连接到 AI 接口，请检查网络与接口地址。')
  }
  if (status !== 200) throw httpFailure(status, body)
  return body
}
