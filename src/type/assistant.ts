import type { Rate } from './usage.ts'
import type { USER_PROFILE_LABELS } from '../features/ai/assistant.ts'
import type { GlobalMemory } from './memory.ts'
import type { ThemeId } from './settings.ts'

export type DialogMessage = {
  role: 'user' | 'assistant'
  content: string
  usageId?: string
  images?: ChatImage[]
}

export type AiProfile = {
  id: string
  name: string
  apiUrl: string
  model: string
  temperature?: number
  frequencyPenalty?: number
  presencePenalty?: number
  rate?: Rate
}

export type MemoryItem = {
  id: string
  content: string
  source: 'assistant' | 'tutor' | 'manual'
  sessionId?: string
  at: number
  vector?: number[]
}

export type UserProfileField = keyof typeof USER_PROFILE_LABELS

export type UserProfile = {
  summary: string
  style?: string
  weaknesses?: string
  questionStyle?: string
  habits?: string
  interests?: string
  manualFields?: UserProfileField[]
  updatedAt?: number
}

export type ChatSession = {
  id: string
  title: string
  messages: DialogMessage[]
  summary?: string
  createdAt: number
  updatedAt: number
}

export type AssistantState = {
  globalMemory?: GlobalMemory
  globalPersonaEnabled?: boolean
  globalPersona?: string
  profiles?: AiProfile[]
  activeProfileId?: string
  assistantProfileId?: string
  separatePersona?: boolean
  assistantPersona?: string
  vectorEnabled?: boolean
  embeddingApiUrl?: string
  embeddingModel?: string
  embeddingDimensions?: number
  embeddingProfileId?: string
  memories?: MemoryItem[]
  userProfile?: UserProfile
  sessions?: ChatSession[]
  activeSessionId?: string
}

export type ThemeScope = 'global' | ThemeId

export type ChatImage = { name: string; dataUrl: string; width: number; height: number }

export type ThemePersona = { label: string; prompt: string }
