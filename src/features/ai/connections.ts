import type { Usage } from '../../type/usage.ts'

export class AiCancelled extends Error {
  constructor() {
    super('已停止本次请求。')
  }
}

// Controllers are local to the current session and never enter backups or diagnostics.
const active = new Map<string, { row: Usage; controller: AbortController }>()
const imports = new Map<string, AbortController>()
const listeners = new Set<() => void>()
let snapshot: { row: Usage; count: number }[] = []

function publish() {
  const groups = new Map<AbortController, { row: Usage; count: number }>()
  for (const { row, controller } of active.values()) {
    if (controller.signal.aborted) continue
    const entry = groups.get(controller)
    if (entry) entry.count++
    else groups.set(controller, { row, count: 1 })
  }
  snapshot = [...groups.values()]
  listeners.forEach(fn => fn())
}

export const activeConnections = () => snapshot

export function subscribeConnections(listener: () => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

export function stopConnection(id: string) {
  active.get(id)?.controller.abort()
}

export function stopAllConnections() {
  for (const { row } of snapshot) stopConnection(row.id)
}

// The import manager already assigns a unique billing ID to each task. Its
// planning, parallel jobs, answer batches and chapter workers share one stop.
export async function runImportConnections(id: string, onStop: () => void, run: () => Promise<void>) {
  const controller = new AbortController()
  imports.set(id, controller)
  controller.signal.addEventListener('abort', onStop, { once: true })
  try {
    await run()
  } finally {
    if (imports.get(id) === controller) imports.delete(id)
  }
}

export function stopImportConnections(id: string) {
  imports.get(id)?.abort()
}

export function trackConnection(row: Usage, group?: AbortController) {
  const controller = (row.bankId && imports.get(row.bankId)) || group || new AbortController()
  active.set(row.id, { row, controller })
  publish()
  return {
    signal: controller.signal,
    close() {
      active.delete(row.id)
      publish()
    },
  }
}
