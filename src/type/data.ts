import type { DictionaryAdditions, ReadingPrefs } from './reading.ts'
import type { TutorTemplate, AnswerMatch, ThemeId, AiConfig } from './settings.ts'
import type { Usage } from './usage.ts'
import type { Bank } from './quiz.ts'
import type { MaterialDoc } from './materials.ts'
import type { AssistantState } from './assistant.ts'

export type BackupSaveResult = { status: 'saved' | 'requested' | 'cancelled'; fileName: string }

export type Data = {
  dictionaryAdditions?: DictionaryAdditions
  dictionaryUsageIds?: Record<string, string>
  tutorTemplates?: TutorTemplate[]
  answerMatch?: AnswerMatch
  instant?: boolean
  schemaVersion?: number
  reading?: ReadingPrefs
  usage?: Usage[]
  banks: Bank[]
  active: string
  persona: string
  memory: string
  remember: boolean
  materials?: MaterialDoc[]
  theme?: ThemeId
  steinsGateUnlocked?: boolean
  decorations?: boolean
  introDismissed?: boolean
  introPage?: string
  ai?: Partial<AiConfig>
  assistant?: AssistantState
}

export type UserConfigSnapshot = Pick<
  Data,
  | 'theme'
  | 'steinsGateUnlocked'
  | 'decorations'
  | 'tutorTemplates'
  | 'answerMatch'
  | 'reading'
  | 'ai'
  | 'persona'
  | 'memory'
  | 'remember'
  | 'introDismissed'
  | 'introPage'
> & {
  assistantConfig?: {
    profiles?: NonNullable<Data['assistant']>['profiles']
    activeProfileId?: string
    assistantProfileId?: string
    globalPersonaEnabled?: boolean
    personaDefaultVersion?: 1
    globalPersona?: string
    separatePersona?: boolean
    assistantPersona?: string
    vectorEnabled?: boolean
    embeddingApiUrl?: string
    embeddingModel?: string
    embeddingDimensions?: number
    embeddingProfileId?: string
  }
}

export type StoredFont = { id: string; name: string; data: ArrayBuffer }
