import type { Rate } from './usage.ts'
import type { ANSWER_MATCHES } from '../core/defaults.ts'

export type ThemeId =
  | 'anime'
  | 'sakura'
  | 'night'
  | 'manga'
  | 'minimal-light'
  | 'minimal-dark'
  | 'steins-gate'
  | 'steins-gate-light'

export type AiConfig = {
  materialReplyTokens?: ReplyLimit
  rate?: Rate
  apiUrl: string
  model: string
  temperature?: number
  frequencyPenalty?: number
  presencePenalty?: number
  systemPrompt?: string
}

export type AnswerMatch = keyof typeof ANSWER_MATCHES

export type TutorTemplate = { id: string; label: string; prompt: string; phase: 'before' | 'after' | 'all' }

export type KeyProps = { ready: boolean; onKey: (value: boolean) => void; apiUrl?: string }

export type ReplyLimitControl = {
  value?: ReplyLimit
  onChange: (limit: ReplyLimit) => void
}

export type ReplyLimit = number | 'auto'
