import type { Data } from './data.ts'
import type { Usage, Source } from './usage.ts'
import type { AiConfig, ReplyLimit } from './settings.ts'
import type { ChatImage, DialogMessage } from './assistant.ts'
import type { Question, Page } from './quiz.ts'

export type CostObserver = (row: Usage) => void

export type RequestOverride = { config?: Partial<AiConfig>; slot?: string }

export type StudyOptions = {
  compact?: boolean
  continuation?: string
  images?: ChatImage[]
  userCue?: string
  onDiagnostic?: (entry: Diagnostic) => void
}

export type Diagnostic = {
  id: string
  at: number
  purpose: string
  model: string
  durationMs: number
  outcome: 'success' | 'partial' | 'error' | 'cancelled'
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

export type QuestionContextInput = {
  question: Question
  pages?: Page[]
  submitted?: boolean
  answers?: readonly string[]
  messages?: readonly Pick<DialogMessage, 'role' | 'content'>[]
  pendingQuestion?: string
  inputQuestion?: string
}

/** UI-independent request snapshots. Pending work survives component unmounts.
 * This is session memory only: never serialize active requests or API keys. */
export type AiRequestState<T> = {
  busy: boolean
  value?: T
  error?: string
  pending?: string
  progress?: string
}

export type AiRequest = {
  group?: AbortController
  source: Source
  system: string
  messages: DialogMessage[]
  structured: boolean
  override?: RequestOverride
  memoryQuery?: string
  contextData?: Data
  onCost?: CostObserver
  study?: StudyOptions & { contextChars: number; sentContextChars: number }
  checkResult?: (answer: string, log: Diagnostic) => Diagnostic['outcome']
}
