import { AiCancelled } from '../features/ai/connections.ts'
type Host = {
  ExamPass?: { send: (message: string) => void; tap?: () => void }
  chrome?: {
    webview?: {
      postMessage: (message: string) => void
      addEventListener: (key: string, fn: (event: MessageEvent) => void) => void
    }
  }
  examReply?: (id: number, status: number, body: string) => void
}

const host = globalThis as Host

// Listen for completed taps so scrolling past buttons does not trigger haptics.
if (host.ExamPass?.tap && typeof document !== 'undefined') {
  document.addEventListener(
    'click',
    (event) => {
      if (!event.isTrusted || !event.detail || !(event.target instanceof Element)) return
      const button = event.target.closest('button:enabled:not([aria-disabled="true"])')
      if (button && (button.closest('.mark-selection') || !document.getSelection()?.toString())) {
        host.ExamPass?.tap?.()
      }
    },
    true,
  )
}

const webview = host.chrome?.webview

export const nativePlatform = host.ExamPass ? 'android' : webview ? 'windows' : undefined
export const native = Boolean(nativePlatform)

const waiting = new Map<number, (result: { status: number; body: string }) => void>()

let sequence = 0

host.examReply = (id, status, body) => {
  waiting.get(id)?.({ status, body })
  waiting.delete(id)
}

webview?.addEventListener('message', (event) => {
  const { id, status, body } = JSON.parse(event.data)
  host.examReply!(id, status, body)
})

export function device(
  action: 'version' | 'has' | 'save' | 'request' | 'models' | 'export_backup',
  value = '',
  url = '',
  slot = '',
  fileName = '',
  signal?: AbortSignal,
) {
  return new Promise<{ status: number; body: string }>((resolve, reject) => {
    if (signal?.aborted) return reject(new AiCancelled())
    const id = ++sequence
    const post = (message: string) => {
      if (host.ExamPass) host.ExamPass.send(message)
      else webview!.postMessage(message)
    }
    const cleanup = () => {
      clearTimeout(timer)
      waiting.delete(id)
      signal?.removeEventListener('abort', abort)
    }
    const disconnect = () => {
      cleanup()
      if (action === 'request' || action === 'models') {
        try { post(JSON.stringify({ action: 'cancel', id })) } catch {}
      }
    }
    const abort = () => {
      disconnect()
      reject(new AiCancelled())
    }
    const timer = setTimeout(
      () => {
        disconnect()
        reject(
          Error(
            action === 'export_backup'
              ? '保存操作超时，请关闭系统文件选择界面后重试。'
              : '操作超时，请检查网络并重试。',
          ),
        )
      },
      action === 'export_backup'
        ? 300000
        : action === 'request'
          ? 125000
          : action === 'models'
            ? 35000
            : action === 'version'
              ? 16000
              : 5000,
    )
    signal?.addEventListener('abort', abort, { once: true })
    waiting.set(id, (result) => {
      cleanup()
      resolve(result)
    })
    const payload: Record<string, unknown> = action === 'version' ? { id, action } : { id, action, value }
    if (url) payload.url = url
    if (slot && slot !== 'default') payload.slot = slot
    if (fileName) payload.fileName = fileName
    const message = JSON.stringify(payload)
    try {
      post(message)
    } catch (error) {
      cleanup()
      reject(error)
    }
  })
}
