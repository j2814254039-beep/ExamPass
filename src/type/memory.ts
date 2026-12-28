import type { AssistantState } from './assistant.ts'

export type MemoryMode = 'text' | 'hybrid' | 'vector'

export type MemoryKind = 'event' | 'preference' | 'learning' | 'manual'

export type MemoryRecord = {
  id: string
  kind: MemoryKind
  content: string
  at: number
  purpose: string
  bankId?: string
  question?: number
  section?: string
  sessionId?: string
  reviewed?: boolean
  userCue?: string
}

export type VectorRecord = MemoryRecord & { vector: number[]; indexKey: string }

export type GlobalMemory = {
  version: 2
  mode: MemoryMode
  revision: number
  text: MemoryRecord[]
  vectors: VectorRecord[]
  pending: MemoryRecord[]
  stagedVectors?: VectorRecord[]
  autoOrganize: boolean
  lastOrganizedAt?: number
  lastAttemptAt?: number
  error?: string
  undo?: {
    text: MemoryRecord[]
    vectors: VectorRecord[]
    pending: MemoryRecord[]
    mode: MemoryMode
    profile?: AssistantState['userProfile']
    expectedRevision: number
  }
}
