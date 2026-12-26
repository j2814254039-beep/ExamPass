import type { ReplyLimit } from './replyLimit.ts'

export type Diagnostic = {
  id: string
  at: number
  purpose: string
  model: string
  durationMs: number
  outcome: 'success' | 'partial' | 'error'
  reason: string
  status?: number
  inputChars: number
  outputChars: number
  maxTokens: ReplyLimit
  finishReason?: string
  promptTokens?: number
  completionTokens?: number
  contextChars?: number
  sentContextChars?: number
  personaSource?: 'theme' | 'custom' | 'none'
}

const STORAGE_KEY = 'exampass.ai.diagnostics.v1'
const LIMIT = 100
const OUTCOMES = new Set<Diagnostic['outcome']>(['success', 'partial', 'error'])

let memory: Diagnostic[] = []
let memoryOnly = false

function localStorageOrUndefined(): Storage | undefined {
  try {
    return typeof globalThis.localStorage === 'undefined' ? undefined : globalThis.localStorage
  } catch {
    return undefined
  }
}

function finite(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function normalize(value: unknown): Diagnostic | undefined {
  if (!value || typeof value !== 'object') return
  const raw = value as Record<string, unknown>
  if (
    typeof raw.id !== 'string' ||
    !raw.id ||
    !finite(raw.at) ||
    typeof raw.purpose !== 'string' ||
    typeof raw.model !== 'string' ||
    !finite(raw.durationMs) ||
    !OUTCOMES.has(raw.outcome as Diagnostic['outcome']) ||
    typeof raw.reason !== 'string' ||
    !finite(raw.inputChars) ||
    !finite(raw.outputChars) ||
    (raw.maxTokens !== 'auto' && !finite(raw.maxTokens))
  )
    return

  const item: Diagnostic = {
    id: raw.id,
    at: raw.at,
    purpose: raw.purpose,
    model: raw.model,
    durationMs: raw.durationMs,
    outcome: raw.outcome as Diagnostic['outcome'],
    reason: raw.reason,
    inputChars: raw.inputChars,
    outputChars: raw.outputChars,
    maxTokens: raw.maxTokens,
  }
  if (finite(raw.status)) item.status = raw.status
  if (typeof raw.finishReason === 'string') item.finishReason = raw.finishReason
  if (finite(raw.promptTokens)) item.promptTokens = raw.promptTokens
  if (finite(raw.completionTokens)) item.completionTokens = raw.completionTokens
  if (finite(raw.contextChars)) item.contextChars = raw.contextChars
  if (finite(raw.sentContextChars)) item.sentContextChars = raw.sentContextChars
  if (raw.personaSource === 'theme' || raw.personaSource === 'custom' || raw.personaSource === 'none') item.personaSource = raw.personaSource
  return item
}

function clone(items: Diagnostic[]) {
  return items.map(item => ({ ...item }))
}

function readStored(): Diagnostic[] | undefined {
  const storage = localStorageOrUndefined()
  if (!storage) return
  try {
    const raw = storage.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return
    return parsed
      .flatMap(value => {
        const item = normalize(value)
        return item ? [item] : []
      })
      .slice(0, LIMIT)
  } catch {
    return
  }
}

function loadForWrite() {
  if (memoryOnly) return memory
  const stored = readStored()
  if (stored === undefined) {
    memoryOnly = true
    return memory
  }
  memory = stored
  return stored
}

export function readDiagnostics(): Diagnostic[] {
  if (memoryOnly) return clone(memory)
  const stored = readStored()
  if (stored === undefined) {
    memoryOnly = true
    return clone(memory)
  }
  memory = stored
  return clone(stored)
}

export function recordDiagnostic(entry: Diagnostic): void {
  const item = normalize(entry)
  if (!item) return
  const next = [item, ...loadForWrite()].slice(0, LIMIT)
  memory = next
  if (memoryOnly) return

  const storage = localStorageOrUndefined()
  if (!storage) {
    memoryOnly = true
    return
  }
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(next))
  } catch {
    memoryOnly = true
  }
}

export function clearDiagnostics(): void {
  memory = []
  memoryOnly = false
  const storage = localStorageOrUndefined()
  if (!storage) {
    memoryOnly = true
    return
  }
  try {
    storage.removeItem(STORAGE_KEY)
  } catch {
    memoryOnly = true
  }
}
