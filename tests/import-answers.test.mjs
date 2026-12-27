import test from 'node:test'
import assert from 'node:assert/strict'
import { prepare, checkBatch, combine } from '../src/features/import/batch.ts'
import { createTaskManager, buildBankFromTask, activeImport } from '../src/features/import/tasks.ts'
import { fillMissingAnswers } from '../src/features/import/answers.ts'
import { saveKey } from '../src/features/ai/ai.ts'
import { readDiagnostics, clearDiagnostics } from '../src/features/ai/diagnostics.ts'
import { LengthLimitError } from '../src/features/ai/completion.ts'

const makePages = (withAnswer = true) => [
  { file: 'quiz', label: '试题', id: 'P1', text: '1. 2 加 2 等于几？\nA. 3\nB. 4' },
  ...(withAnswer ? [{ file: 'quiz', label: '答案', id: 'P2', text: '参考答案\n1. B' }] : []),
]

const makeQuestion = () => ({
  type: 'single_choice',
  stem: '2 加 2 等于几？',
  options: [
    { id: 'A', text: '3' },
    { id: 'B', text: '4' },
  ],
  source: { kind: 'original', refs: ['P1'] },
  answer: { origin: 'ai', refs: ['P1'], values: ['A'] },
  explanation: { origin: 'ai', text: '错误推导', refs: ['P1'] },
  rubric: null,
})

const runPipeline = (pages, generateMissingAnswers) => {
  const plan = {
    mode: 'original',
    generateMissingAnswers,
    count: 10,
    notes: '',
    templates: [],
  }
  const jobs = prepare(pages, plan)
  const r = checkBatch({ questions: [makeQuestion()], review: [], notice: '' }, jobs[0], 'original', 10)
  return combine(jobs, new Map([[0, r]]), plan)
}

test('模型错误补答 A 但文末有 B 时必须采用 material B、保留 P2 引用并移除错误解释', () => {
  const result = runPipeline(makePages(true), true)
  assert.equal(result.questions.length, 1)
  const [question] = result.questions
  assert.equal(question.answer.origin, 'material')
  assert.deepEqual(question.answer.values, ['B'])
  assert.ok(question.answer.refs.includes('P2'))
  assert.ok(!question.explanation?.text)
})

test('移除答案页后即使开启补答，提取阶段也必须仅保留 missing', () => {
  const result = runPipeline(makePages(false), true)
  assert.equal(result.questions.length, 1)
  const [question] = result.questions
  assert.equal(question.answer.origin, 'missing')
  assert.deepEqual(question.answer.values, [])
  assert.ok(!question.explanation?.text)
})

test('移除答案页且关闭补答时同样不准补答', () => {
  const result = runPipeline(makePages(false), false)
  assert.equal(result.questions.length, 1)
  const [question] = result.questions
  assert.equal(question.answer.origin, 'missing')
  assert.deepEqual(question.answer.values, [])
  assert.ok(!question.explanation?.text)
})

const plan = { mode: 'original', generateMissingAnswers: true, notes: '', count: 10, templates: [] }
const missing = () => ({
  ...makeQuestion(),
  answer: { origin: 'missing', refs: [], values: [] },
  explanation: { origin: 'material', text: '', refs: ['P1'] },
})
const raw = (questions) => ({ questions, notice: '', review: [] })
const tick = () => new Promise((r) => setImmediate(r))

test('only unanswered originals are sent on a second request; no question rewrites or extraneous citations', async (t) => {
  globalThis.__EXTRACTION_RULES__ = 'test'
  await saveKey('mock-key')
  clearDiagnostics()
  t.after(async () => {
    await saveKey('')
    clearDiagnostics()
    delete globalThis.__EXTRACTION_RULES__
  })
  const pages = makePages(true)
  pages[0].text += '\n2. 3 加 3 等于几？\nA. 6\nB. 4\n解析：原文提示'
  const q = {
    ...missing(),
    stem: '3 加 3 等于几？',
    options: [
      { id: 'A', text: '6' },
      { id: 'B', text: '4' },
    ],
    explanation: { origin: 'material', text: '原文提示', refs: ['P1'] },
  }
  const requests = []
  t.mock.method(globalThis, 'fetch', async (_, init) => {
    requests.push(JSON.parse(init.body).messages)
    const content =
      requests.length === 1
        ? raw([makeQuestion(), q])
        : {
            answers: [
              { id: 'Q1', values: ['A'] },
              {
                id: 'Q2',
                values: ['A'],
                stem: 'fake',
                refs: ['P99'],
                origin: 'material',
                explanation: 'not allowed',
              },
            ],
          }
    return Response.json({
      choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(content) } }],
    })
  })
  const input = { name: 'exam', file: 'quiz', jobs: prepare(pages, plan), plan }
  const manager = createTaskManager(() => {})
  manager.enqueue(input)
  await tick()
  assert.equal(requests.length, 2)
  assert.match(requests[0][0].content, /禁止 AI 补答/)
  const sent = JSON.parse(requests[1][1].content)
  assert.deepEqual(
    sent.questions.map((q) => q.id),
    ['Q2'],
  )
  assert.doesNotMatch(requests[1][1].content, /2 加 2|参考答案/)
  const [task] = manager.list()
  const { bank } = buildBankFromTask(task)
  assert.equal(task.status, 'done')
  assert.equal(task.answerProgress.filled, 1)
  assert.deepEqual(bank.questions[0].answer, { origin: 'material', refs: ['P2'], values: ['B'] })
  assert.deepEqual(bank.questions[1].answer, { origin: 'ai', refs: ['P1'], values: ['A'] })
  assert.equal(bank.questions[1].stem, q.stem)
  assert.equal(bank.questions[1].explanation.text, '原文提示')
  assert.deepEqual(
    readDiagnostics()
      .map((d) => d.purpose)
      .sort(),
    ['出题', '补充答案'],
  )
})

test('global reconciliation finds a key on a later page before any paid supplement', async () => {
  const pages = makePages()
  const jobs = pages.map((p) => ({ pages: [p], label: p.label, templates: [], templateOnly: false }))
  const result = combine(
    jobs,
    new Map([
      [0, raw([missing()])],
      [1, raw([])],
    ]),
    plan,
  )
  assert.deepEqual(result.questions[0].answer, { origin: 'material', refs: ['P2'], values: ['B'] })
  let calls = 0
  await fillMissingAnswers(
    result,
    'bank',
    async () => {
      calls++
      return []
    },
    () => false,
    () => {},
  )
  assert.equal(calls, 0)
})

test('failure, invalid choices and duplicate ids leave originals intact. Retry pays only for remaining questions', async () => {
  const pages = makePages(false)
  const qs = [missing(), { ...missing(), stem: '第二题？' }, { ...missing(), stem: '第三题？' }]
  pages[0].text += '\n2. 第二题？\nA. 3\nB. 4\n3. 第三题？\nA. 3\nB. 4'
  let extracts = 0
  const calls = []
  const manager = createTaskManager(
    () => {},
    async () => {
      extracts++
      return raw(qs)
    },
    1,
    null,
    false,
    null,
    null,
    async (items) => {
      calls.push(items.map((i) => i.id))
      if (calls.length === 1)
        return [
          { id: 'Q2', values: ['Z'] },
          { id: 'Q1', values: ['B'] },
          { id: 'Q3', values: ['A'] },
          { id: 'Q3', values: ['B'] },
        ]
      if (calls.length === 2) throw Error('network')
      return items.map((i) => ({ id: i.id, values: ['A'] }))
    },
  )
  const input = { name: 'exam', file: 'quiz', jobs: prepare(pages, plan), plan }
  const id = manager.enqueue(input)
  await tick()
  const bank = () => buildBankFromTask(manager.list()[0]).bank
  assert.deepEqual(
    bank().questions.map((q) => q.answer.origin),
    ['ai', 'missing', 'missing'],
  )
  manager.retryAnswers(id)
  assert.equal(activeImport(manager.list(), input)?.id, id)
  manager.retryAnswers(id)
  await tick()
  assert.equal(bank().questions.length, 3)
  assert.equal(manager.list()[0].status, 'done')
  manager.retryAnswers(id)
  await tick()
  assert.deepEqual(
    bank().questions.map((q) => q.answer.values[0]),
    ['B', 'A', 'A'],
  )
  assert.equal(manager.list()[0].answerProgress.filled, 3)
  assert.equal(extracts, 1)
  assert.deepEqual(calls, [
    ['Q1', 'Q2', 'Q3'],
    ['Q2', 'Q3'],
    ['Q2', 'Q3'],
  ])
})

test('disable, ambiguous, incomplete or already keyed imports never request AI answers', async () => {
  let calls = 0
  for (const scenario of ['disabled', 'ambiguous', 'key', 'partial']) {
    const pages = makePages(scenario === 'key')
    if (scenario === 'partial') pages.push({ file: 'other', label: 'other', text: 'x', id: 'P2' })
    const options = { ...plan, generateMissingAnswers: scenario !== 'disabled' }
    const jobs = prepare(pages, options)
    const manager = createTaskManager(
      () => {},
      async (job) => {
        if (job.label === 'other') throw Error('failed')
        const result = checkBatch(raw([missing()]), job, 'original', 10)
        if (scenario === 'ambiguous') result.review.push({ refs: ['P1'], reason: '答案冲突' })
        return result
      },
      1,
      null,
      false,
      null,
      null,
      async () => {
        calls++
        return []
      },
    )
    manager.enqueue({ name: 'test', file: 'quiz', jobs, plan: options })
    await tick()
    assert.equal(calls, 0, scenario)
    assert.equal(buildBankFromTask(manager.list()[0]).bank.questions.length, 1)
  }
})

test('separate answer batches shrink on truncation, preserve IDs, and validate short answers and blanks', async () => {
  const stems = ['1. 问什么？', '2. ____和____', '3. 单答____', '4. 简答？']
  const questions = stems.map((stem, i) => ({
    ...missing(),
    stem,
    type: i === 0 || i === 3 ? 'short_answer' : 'fill_blank',
    options: [],
  }))
  const pages = [{ file: 'exam', id: 'P1', label: '1', text: stems.join('\n') }]
  const calls = []
  const result = await fillMissingAnswers(
    { questions, pages, review: [] },
    'bank',
    async (items) => {
      calls.push(items.map((i) => i.id))
      if (items.length > 2) throw new LengthLimitError('length')
      return items.map((i) => ({
        id: i.id,
        values: ['内容'],
        criteria: i.id === 'Q1' ? [{ criterion: '关键点', points: 1 }] : [],
      }))
    },
    () => false,
    () => {},
  )
  assert.deepEqual(calls, [
    ['Q1', 'Q2', 'Q3', 'Q4'],
    ['Q1', 'Q2'],
    ['Q3', 'Q4'],
  ])
  assert.deepEqual(
    result.questions.map((q) => q.answer.origin),
    ['ai', 'missing', 'ai', 'missing'],
  )
  assert.equal(result.questions[0].rubric.origin, 'ai')
  assert.equal(result.progress.filled, 2)
})

test('an unanswered stem that is a substring of a keyed question never inherits its key', () => {
  const pages = [
    { id: 'P1', file: 'quiz', label: 'quiz', text: '1. 首都是____\n2. 法国的首都是____\n答案：巴黎' },
  ]
  const [job] = prepare(pages, plan)
  const q = { ...missing(), type: 'fill_blank', stem: '首都是____', options: [] }
  const r = checkBatch(raw([q]), job, 'original', 10)
  assert.equal(r.questions[0].answer.origin, 'missing')
  assert.deepEqual(r.questions.find((q) => q.stem.includes('法国'))?.answer.values, ['巴黎'])
})

test('manual file retry never re-extracts a confirmed lecture', async () => {
  const pages = [...makePages(false), { id: 'P2', file: 'lecture', label: 'lecture', text: '讲义' }]
  const calls = []
  const manager = createTaskManager(
    () => {},
    async (job) => {
      calls.push(job.label)
      return job.label === 'lecture' ? { ...raw([]), materialOnly: true } : raw([missing()])
    },
    1,
    null,
    true,
    null,
    null,
    async () => [],
  )
  const id = manager.enqueue({ name: 'mix', file: 'mix', jobs: prepare(pages, plan), plan })
  await tick()
  manager.retry(id)
  await tick()
  assert.deepEqual(calls, ['quiz', 'lecture'])
  assert.deepEqual(manager.list()[0].missedFiles, [])
})

test('tabular keys on a short single-page quiz take precedence and do not change stored page text', () => {
  const pages = makePages(false)
  pages[0].text += '\n2. 第二题？\nA. 3\nB. 4\n题号\t1\t2\n答案\tB\tA'
  const jobs = prepare(pages, plan)
  assert.equal(jobs.length, 1)
  const second = { ...missing(), stem: '第二题？' }
  const result = checkBatch(raw([missing(), second]), jobs[0], 'original', 10)
  const bank = combine(jobs, new Map([[0, result]]), plan)
  assert.deepEqual(
    bank.questions.map((q) => q.answer.values[0]),
    ['B', 'A'],
  )
  assert.deepEqual(bank.pages, pages)
})

test('stopping an answer pass keeps completed answers and does not dispatch further batches', async () => {
  const questions = Array.from({ length: 25 }, (_, i) => ({ ...missing(), stem: '题干 ' + i + '？' }))
  const pages = [{ ...makePages(false)[0], text: questions.map((q) => q.stem + '\nA. 3\nB. 4').join('\n') }]
  let stopped = false,
    calls = 0
  const { questions: final, progress } = await fillMissingAnswers(
    { questions, pages, review: [] },
    'test',
    async (items) => {
      calls++
      stopped = true
      return items.map((i) => ({ id: i.id, values: ['A'] }))
    },
    () => stopped,
    () => {},
  )
  assert.equal(calls, 1)
  assert.equal(progress.filled, 12)
  assert.equal(final.filter((q) => q.answer.origin === 'missing').length, 13)
})
