import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildBankFromTask, createTaskManager, runConcurrent } from '../src/features/import/tasks.ts'
import { example } from '../src/features/banks/example.ts'

test('runConcurrent executes tasks in parallel up to concurrency limit', async () => {
  let active = 0
  let peak = 0
  const finished = []
  await runConcurrent(
    [0, 1, 2, 3, 4, 5],
    3,
    () => false,
    async (i) => {
      active++
      peak = Math.max(peak, active)
      await new Promise((r) => setTimeout(r, 15))
      finished.push(i)
      active--
    },
  )
  assert.equal(peak, 3)
  assert.equal(finished.length, 6)
})

test('createTaskManager runs jobs concurrently, supports partial failure retry and stop', async () => {
  const sample = example()
  const q1 = {
    ...sample.questions[0],
    source: { kind: 'original', refs: ['P1'] },
    answer: { ...sample.questions[0].answer, refs: ['P1'] },
    explanation: { ...sample.questions[0].explanation, refs: ['P1'] },
  }
  const q2 = {
    ...sample.questions[1],
    source: { kind: 'original', refs: ['P2'] },
    answer: { ...sample.questions[1].answer, refs: ['P2'] },
    explanation: { ...sample.questions[1].explanation, refs: ['P2'] },
  }
  const p1 = sample.pages.find((p) => sample.questions[0].source.refs.includes(p.id))
  const p2 = sample.pages.find((p) => sample.questions[1].source.refs.includes(p.id))
  const jobs = [
    { pages: [{ ...p1, id: 'P1', file: 'a.txt' }], label: 'a.txt', templates: [], templateOnly: false },
    { pages: [{ ...p2, id: 'P2', file: 'b.txt' }], label: 'b.txt', templates: [], templateOnly: false },
  ]
  const plan = { mode: 'original', strategy: 'separate', split: true, count: 5, notes: '', templates: [] }

  let failSecondOnce = true
  let inFlight = 0
  let maxInFlight = 0
  let latest = []
  let organizedCount = 0
  const manager = createTaskManager(
    (tasks) => {
      latest = tasks
    },
    async (job) => {
      inFlight++
      maxInFlight = Math.max(maxInFlight, inFlight)
      await new Promise((r) => setTimeout(r, 15))
      inFlight--
      if (job.label === 'b.txt' && failSecondOnce) {
        failSecondOnce = false
        throw Error('临时网络波动')
      }
      return {
        questions: [job.label === 'a.txt' ? q1 : q2],
        review: [],
        notice: '',
      }
    },
    2,
    async (qs) => {
      organizedCount++
      return qs.map((_, idx) => (idx === 0 ? '统一章节一 · 栈' : '统一章节二 · 队列'))
    },
    true,
    null,
    async (qs) => [
      {
        section: qs[0].section || '统一章节一 · 栈',
        summary: '同步生成的章节资料',
        topics: [{ title: '核心定义', content: '栈遵循后进先出。' }],
        refs: ['P1'],
      },
    ],
  )

  const id = manager.enqueue({ name: '并发测试', file: '2 份资料', plan, jobs })
  await new Promise((r) => setTimeout(r, 60))
  assert.equal(maxInFlight, 2)
  assert.equal(latest[0].status, 'partial')
  assert.equal(latest[0].questionCount, 1)

  manager.retry(id)
  await new Promise((r) => setTimeout(r, 80))
  assert.equal(latest[0].status, 'done')
  assert.equal(latest[0].questionCount, 2)
  assert.equal(organizedCount, 1)
  const { bank } = buildBankFromTask(latest[0])
  assert.deepEqual(
    bank.questions.map((q) => q.section),
    ['统一章节一 · 栈', '统一章节二 · 队列'],
  )
  assert.equal(bank.notes?.[0]?.summary, '同步生成的章节资料')
})

test('original-only retries cannot request or save derived questions even when a runner returns them', async () => {
  const sample = example()
  const p1 = sample.pages.find((p) => sample.questions[0].source.refs.includes(p.id))
  const p2 = sample.pages.find((p) => sample.questions[2].source.refs.includes(p.id))
  const q1 = {
    ...sample.questions[0],
    source: { kind: 'original', refs: ['P1'] },
    answer: { ...sample.questions[0].answer, refs: ['P1'] },
    explanation: { ...sample.questions[0].explanation, refs: ['P1'] },
  }
  const q2Derived = {
    ...sample.questions[2],
    source: { kind: 'derived', refs: ['P2'] },
    answer: { ...sample.questions[2].answer, refs: ['P2'] },
    explanation: { ...sample.questions[2].explanation, refs: ['P2'] },
  }
  const jobs = [
    {
      pages: [{ ...p1, id: 'P1', file: '有原题.docx' }],
      label: '有原题.docx',
      templates: [],
      templateOnly: false,
    },
    {
      pages: [{ ...p2, id: 'P2', file: '纯讲义.docx' }],
      label: '纯讲义.docx',
      templates: [],
      templateOnly: false,
    },
  ]
  const plan = { mode: 'original', strategy: 'separate', split: true, count: 5, notes: '', templates: [] }

  const calls = []
  let latest = []
  const manager = createTaskManager(
    (tasks) => {
      latest = tasks
    },
    async (job, mode, count, notes) => {
      calls.push({ label: job.label, mode, count, notes })
      if (job.label === '有原题.docx') return { questions: [q1], review: [], notice: '' }
      // Simulate an out-of-scope result bypassing the usual per-response validation.
      return { questions: notes ? [q2Derived] : [], review: [], notice: '' }
    },
    2,
    null,
    true,
    null,
    null,
  )

  manager.enqueue({ name: '二次补提测试', file: '2 份资料', plan, jobs })
  await new Promise((r) => setImmediate(r))
  assert.equal(latest[0].status, 'done')
  assert.deepEqual(latest[0].retriedFiles, ['纯讲义.docx'])
  assert.equal(calls.length, 3)
  assert.ok(calls.every((c) => c.mode === 'original' && c.count === plan.count))
  assert.match(calls[2].notes, /禁止改写或新编/)
  assert.equal(latest[0].questionCount, 1)
  const { bank } = buildBankFromTask(latest[0])
  assert.deepEqual(
    bank.questions.map((q) => q.source.kind),
    ['original'],
  )
  assert.match(bank.review[0].reason, /题目来源/)
})

test('empty original-only results remain empty on automatic and manual retries', async () => {
  const plan = { mode: 'original', strategy: 'separate', split: false, count: 1, notes: '', templates: [] }
  const jobs = [{ pages: example().pages, label: '讲义', templates: [], templateOnly: false }]
  const modes = []
  const manager = createTaskManager(
    () => {},
    async (_, mode) => {
      modes.push(mode)
      return { questions: [], review: [], notice: '无原题' }
    },
    1,
    null,
    true,
    null,
    null,
  )
  const id = manager.enqueue({ name: '复查', file: '讲义', plan, jobs })
  await new Promise((r) => setImmediate(r))
  manager.retry(id)
  await new Promise((r) => setImmediate(r))
  assert.deepEqual(modes, Array(4).fill('original'))
  const [task] = manager.list()
  assert.equal(task.status, 'error')
  assert.equal(task.questionCount, 0)
  assert.match(task.error, /只提取原题/)
  assert.deepEqual(task.missedFiles, ['讲义'])
  assert.throws(() => buildBankFromTask(task))
})
