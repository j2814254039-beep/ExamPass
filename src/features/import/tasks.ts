import { generateChapterNotes, inferSyllabus, organizeSections, processJob, requestMissingAnswers } from '../ai/ai.ts'
import { fillMissingAnswers, type AnswerProgress, type AnswerRequest } from './answers.ts'
import { LengthLimitError } from '../ai/completion.ts'
import { combine, originalPages, splitTruncatedJob, type Job, type Mode, type Plan, type Result } from './batch.ts'
import type { Bank, ChapterNote, Page, Question } from '../../core/quiz.ts'

export const DEFAULT_CONCURRENCY = 3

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
  requestKey?:string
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

/**
 * Lightweight async coroutine pool: runs up to `concurrency` async workers
 * pulling from a shared queue without blocking the UI thread.
 */
export async function runConcurrent(
  indices: number[],
  concurrency: number,
  isStopped: () => boolean,
  worker: (index: number) => Promise<void>,
) {
  let cursor = 0
  const limit = Math.max(1, Math.min(concurrency, indices.length))
  const coroutines = Array.from({ length: limit }, async () => {
    while (!isStopped()) {
      const pos = cursor++
      if (pos >= indices.length) break
      await worker(indices[pos])
    }
  })
  await Promise.all(coroutines)
}

function combineTaskResults(task: Pick<BackgroundTask, 'jobs' | 'states' | 'plan'>) {
  const results = new Map<number, Result>()
  task.states.forEach((s, i) => {
    if (s.status === 'done') results.set(i, s.result)
  })
  // Retrying a file must never widen the user's source permissions.
  return combine(task.jobs, results, task.plan)
}

export function buildBankFromTask(task: BackgroundTask): { bank: Bank; notice: string } {
  const combined = task.compiled ?? combineTaskResults(task)
  if (!combined.questions.length) {
    throw Error(
      task.missedFiles.length
        ? `以下文件未提取到内容：${task.missedFiles.join('、')}`
        : '没有生成可练习的题目。请检查资料内容、模板或放宽要求后重试。',
    )
  }
  const questions =
    task.sections && task.sections.length === combined.questions.length
      ? combined.questions.map((q, i) => ({ ...q, section: task.sections![i] }))
      : combined.questions
  return {
    bank: {
      id: task.id,
      name: task.name,
      file: task.file,
      entries: {},
      index: 0,
      pages: combined.pages,
      questions,
      notes: task.notes,
      review: combined.review,
    },
    notice: combined.notice,
  }
}

export type ImportRequest={name:string;file:string;plan:Plan;jobs:Job[]}
export function importRequestKey(input:ImportRequest) {
  return JSON.stringify([input.name,input.file,input.plan,originalPages(input.jobs)])
}
export function isImportRunning(t: BackgroundTask) {
  return ['planning','running','retrying','answering','organizing'].includes(t.status)
}

export function activeImport(tasks:BackgroundTask[],input:ImportRequest) {
  const key=importRequestKey(input)
  return tasks.find(t=>isImportRunning(t)&&t.requestKey===key)
}

export function createTaskManager(
  onChange: (tasks: BackgroundTask[]) => void,
  runner: JobRunner = processJob,
  concurrency = DEFAULT_CONCURRENCY,
  organizer: SectionOrganizer | null = organizeSections,
  autoSecondPass = true,
  planner: SyllabusPlanner | null = inferSyllabus,
  synthesizer: NoteSynthesizer | null = generateChapterNotes,
  answerRequest: AnswerRequest = requestMissingAnswers,
) {
  let tasks: BackgroundTask[] = []
  const stops = new Map<string, boolean>()

  const emit = () => onChange(tasks.map((t) => ({ ...t, states: [...t.states] })))

  function updateTask(id: string, fn: (t: BackgroundTask) => BackgroundTask) {
    tasks = tasks.map((t) => (t.id === id ? fn(t) : t))
    emit()
  }

  async function supplement(task: BackgroundTask) {
    if (!task.compiled || !task.plan.generateMissingAnswers) return
    const { id, compiled } = task
    const {questions, progress} = await fillMissingAnswers(
      compiled, id, answerRequest, () => !!stops.get(id),
      answerProgress => updateTask(id, t => ({ ...t, status:'answering', answerProgress })),
    )
    updateTask(id, t => ({
      ...t, compiled: { ...compiled, questions }, answerProgress: progress, status: 'done',
    }))
  }

  async function execute(id: string, targetIndices: number[]) {
    const current = tasks.find((t) => t.id === id)
    if (!current) return
    stops.set(id, false)
    const { plan } = current
    let jobs = current.jobs
    let separate = jobs.length > 1 || !jobs[0].includeNotes
    let syllabus = current.syllabus || []

    // Step 0: Before fanning out multiple concurrent jobs, infer one canonical chapter syllabus.
    if (separate && !plan.merge && planner && !syllabus.length && jobs.length > 1 && !stops.get(id)) {
      updateTask(id, (t) => ({ ...t, status: 'planning' }))
      try {
        const allPages = originalPages(jobs)
        const inferred = await planner(allPages, current.name, id)
        if (inferred.length >= 2) {
          syllabus = inferred
          jobs = jobs.map((j) => ({ ...j, syllabus }))
          updateTask(id, (t) => ({ ...t, jobs, syllabus }))
        }
      } catch {
        // Proceed without preset syllabus if planning call fails.
      }
    }

    async function runBatch(indices: number[], notes: string, statusWhileRunning: 'running' | 'retrying') {
      const splits = new Map<number, Job[]>()
      const perJobCount = plan.mode === 'original' ? plan.count : Math.max(1, Math.ceil(plan.count / jobs.length))
      await runConcurrent(
        indices,
        concurrency,
        () => !!stops.get(id),
        async (i) => {
          updateTask(id, (t) => {
            const states = [...t.states]
            states[i] = { status: 'running' }
            return { ...t, states, status: statusWhileRunning, error: '' }
          })
          try {
            const result = await runner(
              jobs[i],
              plan.mode,
              perJobCount,
              notes,
              id,
              statusWhileRunning === 'retrying',
            )
            updateTask(id, (t) => {
              const states = [...t.states]
              states[i] = { status: 'done', result }
              const questionCount = states.reduce(
                (sum, s) => sum + (s.status === 'done' ? s.result.questions.length : 0),
                0,
              )
              return { ...t, states, questionCount }
            })
          } catch (e) {
            if (e instanceof LengthLimitError && !stops.get(id)) {
              const children = splitTruncatedJob(jobs[i])
              if (children.length) splits.set(i, children)
            }
            const err = e instanceof Error ? e.message : '请求失败，请重试。'
            updateTask(id, (t) => {
              const states = [...t.states]
              states[i] = { status: 'error', error: err }
              return { ...t, states }
            })
          }
        },
      )
      if (!splits.size || stops.get(id)) return
      // Replace failed slots only after all concurrent writers have stopped using the old indices.
      const retry: number[] = []
      const targeted = new Set(targetIndices)
      targetIndices = []
      updateTask(id, t => {
        const states: JobState[] = []
        jobs = t.jobs.flatMap((job, i) => {
          const children = splits.get(i)
          for (let part = 0; part < (children?.length ?? 1); part++) {
            if (targeted.has(i)) targetIndices.push(states.length)
            if (children) retry.push(states.length)
            states.push(children ? { status: 'pending' } : t.states[i])
          }
          return children ?? [job]
        })
        return { ...t, jobs, states, splitCount: (t.splitCount || 0) + splits.size }
      })
      separate = true
      await runBatch(retry, notes, statusWhileRunning)
    }

    await runBatch(targetIndices, plan.notes, 'running')

    // Second pass: do not drop files that yielded 0 questions in round 1; give them one focused AI pass.
    const afterRound1 = tasks.find((t) => t.id === id)
    let retriedFiles: string[] = afterRound1?.retriedFiles || []
    if (separate && autoSecondPass && afterRound1 && !stops.get(id)) {
      const zeroIndices = targetIndices.filter((i) => {
        const s = afterRound1.states[i]
        return s?.status === 'done' && s.result.questions.length === 0 && !s.result.materialOnly
      })
      if (zeroIndices.length > 0) {
        retriedFiles = Array.from(new Set([...retriedFiles, ...zeroIndices.map((i) => jobs[i].label)]))
        updateTask(id, (t) => ({ ...t, status: 'retrying', retriedFiles }))
        const retryInstructions: Record<Mode, string> = {
          original:
            '请复查遗漏的原题和跨页题。只提取原题，禁止改写或新编。没有完整原题时返回空列表并说明原因。',
          extend: '请复查遗漏的原题，再按本次目标用有资料依据的非原题补齐。依据不足时说明原因。',
          style: '请重新核对模板风格和资料范围，仅生成有依据的仿题，不得照搬样题。依据不足时说明原因。',
        }
        const fallbackNotes = [plan.notes, retryInstructions[plan.mode]].filter(Boolean).join(' ')
        await runBatch(zeroIndices, fallbackNotes, 'retrying')
      }
    }

    updateTask(id, (t) => {
      const done = t.states.filter((s) => s.status === 'done').length
      const failed = t.states.filter((s) => s.status === 'error').length
      const stopped = !!stops.get(id)
      const missedFiles = t.jobs
        .map((job, i) => {
          const s = t.states[i]
          if (s?.status === 'error') return job.label
          if (s?.status === 'done' && s.result.questions.length === 0 && !s.result.materialOnly) return job.label
          return ''
        })
        .filter(Boolean)
      let compiled: BackgroundTask['compiled']
      let questionCount = 0
      let notice = ''
      let error = ''
      if (done > 0) {
        try {
          const combined = combineTaskResults(t)
          // A manual retry of empty files can reorder rows. Carry over successful
          // supplements by exact question identity, never by the previous index.
          if (t.compiled && plan.generateMissingAnswers) {
            const key = (q: Question) => JSON.stringify([q.type, q.stem, q.options, q.left, q.source.refs])
            const prior = new Map(t.compiled.questions.filter(q=>q.source.kind==='original' && q.answer.origin==='ai').map(q=>[key(q),q]))
            combined.questions = combined.questions.map(q => {
              const saved = q.answer.origin === 'missing' && prior.get(key(q))
              return saved ? { ...q, answer:saved.answer, rubric:saved.rubric } : q
            })
          }
          compiled = combined
          questionCount = combined.questions.length
          notice = combined.notice
          if (questionCount === 0) {
            const reasons = [...new Set(combined.review.map(r => r.reason))].slice(0, 3)
            error =
              t.plan.mode === 'original'
                ? '未找到可核对的完整原题。已保留「只提取原题」限制，没有补题。'
                : '未提取到可练习的题目，请检查资料内容或调整出题设置。'
            if (reasons.length) error += ' 核对提示：' + reasons.join('；')
            else if (combined.notice) error += ' ' + combined.notice
          }
        } catch (e) {
          error = e instanceof Error ? e.message : '合并结果失败。'
        }
      } else if (failed > 0) {
        error = missedFiles.length
          ? `以下文件处理未完成：${missedFiles.join('、')}`
          : '任务执行失败，请重试。'
      } else if (stopped) {
        error = '已停止剩余任务，尚未获得可保存的题目。'
      }
      const status: TaskStatus =
        done === t.jobs.length && !error
          ? 'done'
          : questionCount > 0
            ? 'partial'
            : stopped
              ? 'stopped'
              : 'error'
      const shouldAnswer = status === 'done' && !stopped && plan.generateMissingAnswers &&
        compiled?.questions.some(q => q.source.kind === 'original' && q.answer.origin === 'missing')
      const first = t.states[0]
      const notes = !separate && first.status === 'done' ? first.result.notes : undefined
      return {
        ...t,
        status: shouldAnswer ? 'answering' : status,
        compiled,
        answerProgress: undefined,
        questionCount,
        notice,
        error,
        sections: undefined,
        notes,
        retriedFiles,
        missedFiles,
      }
    })

    const extracted = tasks.find(t=>t.id === id)
    if (extracted?.status === 'answering') await supplement(extracted)

    // Short documents request optional notes inline.
    if (!separate) return
    const latest = tasks.find((t) => t.id === id)
    if (
      latest &&
      !stops.get(id) &&
      (latest.status === 'done' || latest.status === 'partial') &&
      latest.questionCount > 0 &&
      ((!plan.merge && organizer && latest.jobs.length > 1 && latest.questionCount >= 2) || synthesizer)
    ) {
      const finalStatus = latest.status
      updateTask(id, (t) => ({ ...t, status: 'organizing' }))
      let sections = latest.sections
      let notes = latest.notes
      try {
        const combined = latest.compiled ?? combineTaskResults(latest)
        if (!plan.merge && organizer && latest.jobs.length > 1 && latest.questionCount >= 2) {
          try {
            sections = await organizer(
              combined.questions,
              combined.pages,
              latest.name,
              latest.syllabus,
              '',
              id,
            )
          } catch {
            // Keep per-job / snapped sections
          }
        }
        if (synthesizer && !stops.get(id)) {
          try {
            const finalQuestions =
              sections && sections.length === combined.questions.length
                ? combined.questions.map((q, i) => ({ ...q, section: sections![i] }))
                : combined.questions
            notes = await synthesizer(finalQuestions, combined.pages, latest.name, id, plan.merge?.outline)
          } catch {
            // Optional structured notes failure never blocks saving extracted questions
          }
        }
      } catch {
        // Fallback gracefully
      }
      updateTask(id, (t) => ({ ...t, status: finalStatus, sections, notes }))
    }
  }

  return {
    enqueue(input: { name: string; file: string; plan: Plan; jobs: Job[] }) {
      if (!input.jobs.length) throw Error('请先选择资料。')
      const existing=activeImport(tasks,input)
      if(existing)return existing.id
      const id = crypto.randomUUID()
      const task: BackgroundTask = {
        id,
        name: input.name,
        file: input.file,
        plan: input.plan,
        jobs: input.jobs,
        states: input.jobs.map(() => ({ status: 'pending' })),
        status: 'running',
        notice: '',
        error: '',
        questionCount: 0,
        retriedFiles: [],
        missedFiles: [],
        createdAt: Date.now(),
        requestKey:importRequestKey(input),
      }
      tasks = [task, ...tasks]
      emit()
      void execute(
        id,
        input.jobs.map((_, i) => i),
      )
      return id
    },
    stop(id: string) {
      stops.set(id, true)
    },
    retryAnswers(id: string) {
      const task = tasks.find(t => t.id === id)
      if (!task || task.status !== 'done' || !task.answerProgress || task.answerProgress.total <= task.answerProgress.filled) return
      stops.set(id, false)
      void supplement(task)
    },
    retry(id: string) {
      const task = tasks.find((t) => t.id === id)
      if (!task || !['done', 'partial', 'stopped', 'error'].includes(task.status)) return
      const pending = task.states
        .map((s, i) => (s.status !== 'done' || (!s.result.questions.length && !s.result.materialOnly) ? i : -1))
        .filter((i) => i >= 0)
      if (!pending.length) return
      updateTask(id, (t) => ({
        ...t,
        status: 'running',
        error: '',
        states: t.states.map((s) => (s.status === 'error' ? { status: 'pending' } : s)),
      }))
      void execute(id, pending)
    },
    remove(id: string) {
      stops.set(id, true)
      stops.delete(id)
      tasks = tasks.filter((t) => t.id !== id)
      emit()
    },
    list() {
      return tasks
    },
  }
}
