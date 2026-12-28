import type { types } from '../core/defaults.ts'
import type { Annotation, Annotations } from './reading.ts'
import type { DialogMessage } from './assistant.ts'
import type { SessionConfig, Round, Run } from './practice.ts'
import type { ChapterNote } from './materials.ts'

/** Formatting is optional presentation metadata, never part of the source or answer. */
export type QuestionDisplay = {
  stem?: string
  options?: Record<string, string>
  left?: Record<string, string>
}

export type Page = { id: string; label: string; text: string; file?: string }

export type Item = { id: string; text: string }

export type Evidence = { refs: string[]; origin: 'ai' | 'material' }

export type Question = {
  section?: string
  type: keyof typeof types
  stem: string
  display?: QuestionDisplay
  options: Item[]
  left?: Item[]
  source: { kind: 'original' | 'derived'; refs: string[] }
  answer: { origin: Evidence['origin'] | 'missing' | 'user'; refs: string[]; values: string[] }
  explanation: Evidence & { text: string; comparison?: boolean; usageId?: string }
  rubric: null | (Evidence & { criteria: { criterion: string; points: number }[] })
}

export type Attempt = {
  at?: number
  ms?: number
  values: string[]
  correct: boolean | null
  feedback?: string
  usageId?: string
}

export type Entry = {
  uid?: string
  annotations?: Annotation[]
  draft?: string[]
  result?: Attempt
  history?: Attempt[]
  saved?: boolean
  wrong?: boolean
  messages?: DialogMessage[]
}

export type Review = { refs: string[]; reason: string }

export type Bank = {
  practice?: SessionConfig
  rounds?: Round[]
  run?: Run
  annotations?: Annotations
  usageId?: string
  id: string
  name: string
  file: string
  pages: Page[]
  questions: Question[]
  notes?: ChapterNote[]
  review: Review[]
  entries: Record<number, Entry>
  index: number
  onlyOriginal?: boolean
}
