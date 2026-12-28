import type { currentQuestion } from '../features/practice/currentQuestion.ts'
import type { Attempt, Question } from './quiz.ts'
import type { usePractice } from '../hooks/usePractice.ts'

export type CurrentQuestion = ReturnType<typeof currentQuestion>

export type ChartDay = {
  date: string
  count: number
  correct: number
  wrong: number
  pending: number
  rate: number | null
  ms: number
}

export type PagePosition = { key: string; page: number }

export type ResponseRecord = { uid: string; stem: string; attempt: Attempt; at: number; ms: number }

export type Round = {
  id: string
  label: string
  section: string
  at: number
  total: number
  items: ResponseRecord[]
  uids?: string[]
  ended?: number
  config?: SessionConfig
  batchUsed?: string[]
}

export type Run = {
  id: string
  section: string
  label: string
  ids: number[]
  cursor: number
  at?: number
  config?: SessionConfig
  batchUsed?: string[]
}

export type ReimportResult = { candidate: Question; usageId?: string }

export type SessionOrder = 'balanced' | 'random' | 'ordered'

export type SessionRepeat = 'skip_correct' | 'unseen' | 'wrong_only' | 'all'

export type SessionConfig = {
  section: string
  type: 'all' | Question['type']
  origin: 'all' | 'original' | 'derived'
  count: number | 'all'
  order: SessionOrder
  repeat: SessionRepeat
}

export type Practice = ReturnType<typeof usePractice>
