import type { Question, Entry } from './quiz.ts'
import type { repairBank } from '../features/import/recovery.ts'
import type { mergeTarget } from '../features/banks/merge.ts'

export type BankQuestionItem = {
  q: Question
  i: number
  e: Entry | undefined
  section: string
}

export type BankFilterTypeOption = {
  key: Question['type']
  label: string
  count: number
}

export type ManageTab = 'chapters' | 'wrong' | 'types'

export type PracticeScope = {
  bankId: string
  ids?: number[]
  section?: string
  type?: Question['type']
  origin?: 'original' | 'derived'
  onlyWrong?: boolean
  label: string
}

export type BankRepairResult = ReturnType<typeof repairBank>

export type BankTypeStat = {
  key: Question['type']
  label: string
  count: number
  done: number
  wrong: number
}

export type BankStructureItem = {
  q: Question
  i: number
  e: Entry | undefined
  section: string
}

export type BankWrongItem = {
  q: Question
  i: number
  e: Entry | undefined
  section: string
}

export type Pair = { index: number; old: number; score: number }

export type MergeTarget = ReturnType<typeof mergeTarget>

export type SectionRename = { section: string; draft: string }
