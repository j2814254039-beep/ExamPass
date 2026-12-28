import type { Result, Plan, Job, AnswerProgress, Mode } from './import.ts'
import type { ChapterNote } from './materials.ts'
import type { combine } from '../features/import/batch.ts'
import type { Question, Page } from './quiz.ts'

export type JobState =
  | { status: 'pending' }
  | { status: 'running' }
  | { status: 'done'; result: Result }
  | { status: 'error'; error: string }

export type TaskStatus =
  'planning' | 'running' | 'retrying' | 'answering' | 'organizing' | 'done' | 'partial' | 'error' | 'stopped'

export type BackgroundTask = {
  id: string
  name: string
  file: string
  plan: Plan
  jobs: Job[]
  states: JobState[]
  status: TaskStatus
  notice: string
  error: string
  questionCount: number
  syllabus?: string[]
  sections?: string[]
  notes?: ChapterNote[]
  compiled?: ReturnType<typeof combine>
  answerProgress?: AnswerProgress
  splitCount?: number
  retriedFiles: string[]
  missedFiles: string[]
  createdAt: number
  requestKey?: string
}

export type JobRunner = (
  job: Job,
  mode: Mode,
  count: number,
  notes: string,
  bankId?: string,
  retry?: boolean,
) => Promise<Result>

export type SectionOrganizer = (
  questions: Question[],
  pages: Page[],
  bankName: string,
  presetSyllabus?: string[],
  instruction?: string,
  bankId?: string,
) => Promise<string[]>

export type SyllabusPlanner = (pages: Page[], bankName: string, bankId?: string) => Promise<string[]>

export type NoteSynthesizer = (
  questions: Question[],
  pages: Page[],
  bankName: string,
  bankId?: string,
  existing?: Job['existing'],
) => Promise<ChapterNote[]>

export type ImportRequest = { name: string; file: string; plan: Plan; jobs: Job[] }
