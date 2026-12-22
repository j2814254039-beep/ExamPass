import { organizeSections, processJob } from './ai.ts'
import { combine, type Job, type Mode, type Plan, type Result } from './batch.ts'
import type { Bank, Page, Question } from './quiz.ts'

export const DEFAULT_CONCURRENCY = 3

export type JobState =
  | { status: 'pending' }
  | { status: 'running' }
  | { status: 'done'; result: Result }
  | { status: 'error'; error: string }

export type TaskStatus = 'running' | 'organizing' | 'done' | 'partial' | 'error' | 'stopped'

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
  sections?: string[]
  createdAt: number
}

export type JobRunner = (job: Job, mode: Mode, count: number, notes: string) => Promise<Result>
export type SectionOrganizer = (questions: Question[], pages: Page[], bankName: string) => Promise<string[]>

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

export function buildBankFromTask(task: BackgroundTask): { bank: Bank; notice: string } {
  const results = new Map<number, Result>()
  task.states.forEach((s, i) => {
    if (s.status === 'done') results.set(i, s.result)
  })
  const combined = combine(task.jobs, results, task.plan)
  if (!combined.questions.length) {
    const reasons = [
      combined.notice,
      ...combined.review.slice(0, 4).map((r) => r.refs.join('、') + ' ' + r.reason),
    ]
      .filter(Boolean)
      .join(' ')
    throw Error(reasons || '没有生成可练习的题目。请检查资料内容、模板或放宽要求后重试。')
  }
  const questions =
    task.sections && task.sections.length === combined.questions.length
      ? combined.questions.map((q, i) => ({ ...q, section: task.sections![i] }))
      : combined.questions
  return {
    bank: {
      id: crypto.randomUUID(),
      name: task.name,
      file: task.file,
      entries: {},
      index: 0,
      pages: combined.pages,
      questions,
      review: combined.review,
    },
    notice: combined.notice,
  }
}

export function createTaskManager(
  onChange: (tasks: BackgroundTask[]) => void,
  runner: JobRunner = processJob,
  concurrency = DEFAULT_CONCURRENCY,
  organizer: SectionOrganizer | null = organizeSections,
) {
  let tasks: BackgroundTask[] = []
  const stops = new Map<string, boolean>()

  const emit = () => onChange(tasks.map((t) => ({ ...t, states: [...t.states] })))

  function updateTask(id: string, fn: (t: BackgroundTask) => BackgroundTask) {
    tasks = tasks.map((t) => (t.id === id ? fn(t) : t))
    emit()
  }

  async function execute(id: string, targetIndices: number[]) {
    const current = tasks.find((t) => t.id === id)
    if (!current) return
    stops.set(id, false)
    const { plan, jobs } = current
    const perJobCount =
      plan.strategy === 'separate' && plan.mode === 'style'
        ? Math.max(1, Math.ceil(plan.count / jobs.length))
        : plan.count

    await runConcurrent(
      targetIndices,
      concurrency,
      () => !!stops.get(id),
      async (i) => {
        updateTask(id, (t) => {
          const states = [...t.states]
          states[i] = { status: 'running' }
          return { ...t, states, status: 'running', error: '' }
        })
        try {
          const result = await runner(jobs[i], plan.mode, perJobCount, plan.notes)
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
          const err = e instanceof Error ? e.message : '请求失败，请重试。'
          updateTask(id, (t) => {
            const states = [...t.states]
            states[i] = { status: 'error', error: err }
            return { ...t, states }
          })
        }
      },
    )

    updateTask(id, (t) => {
      const done = t.states.filter((s) => s.status === 'done').length
      const failed = t.states.filter((s) => s.status === 'error').length
      const stopped = !!stops.get(id)
      const results = new Map<number, Result>()
      t.states.forEach((s, i) => {
        if (s.status === 'done') results.set(i, s.result)
      })
      let questionCount = 0
      let notice = ''
      let error = ''
      if (done > 0) {
        try {
          const combined = combine(t.jobs, results, t.plan)
          questionCount = combined.questions.length
          notice = combined.notice
          if (done === t.jobs.length && questionCount === 0) {
            error =
              [
                combined.notice,
                ...combined.review.slice(0, 4).map((r) => r.refs.join('、') + ' ' + r.reason),
              ]
                .filter(Boolean)
                .join(' ') || '没有生成可练习的题目，请检查资料或调整出题设置。'
          }
        } catch (e) {
          error = e instanceof Error ? e.message : '合并结果失败。'
        }
      } else if (failed > 0) {
        const first = t.states.find((s) => s.status === 'error')
        error = first && first.status === 'error' ? first.error : '任务执行失败。'
      } else if (stopped) {
        error = '已停止任务。'
      }
      const status: TaskStatus =
        done === t.jobs.length && !error
          ? 'done'
          : done > 0
            ? 'partial'
            : stopped
              ? 'stopped'
              : 'error'
      return { ...t, status, questionCount, notice, error, sections: undefined }
    })

    // Reduce phase: when multiple batches finished with >= 2 questions, run one lightweight global section pass.
    const latest = tasks.find((t) => t.id === id)
    if (
      organizer &&
      latest &&
      !stops.get(id) &&
      (latest.status === 'done' || latest.status === 'partial') &&
      latest.jobs.length > 1 &&
      latest.questionCount >= 2
    ) {
      const finalStatus = latest.status
      updateTask(id, (t) => ({ ...t, status: 'organizing' }))
      try {
        const results = new Map<number, Result>()
        latest.states.forEach((s, i) => {
          if (s.status === 'done') results.set(i, s.result)
        })
        const combined = combine(latest.jobs, results, latest.plan)
        const sections = await organizer(combined.questions, combined.pages, latest.name)
        updateTask(id, (t) => ({ ...t, status: finalStatus, sections }))
      } catch {
        // Fallback gracefully to per-job / module sections without losing extracted questions.
        updateTask(id, (t) => ({ ...t, status: finalStatus }))
      }
    }
  }

  return {
    enqueue(input: { name: string; file: string; plan: Plan; jobs: Job[] }) {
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
        createdAt: Date.now(),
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
    retry(id: string) {
      const task = tasks.find((t) => t.id === id)
      if (!task || task.status === 'running') return
      const pending = task.states
        .map((s, i) => (s.status !== 'done' ? i : -1))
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
