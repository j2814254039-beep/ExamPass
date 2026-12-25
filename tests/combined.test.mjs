import { test } from 'node:test'
import assert from 'node:assert/strict'
import { saveKey } from '../src/features/ai/ai.ts'
import { prepare } from '../src/features/import/batch.ts'
import { example } from '../src/features/banks/example.ts'
import { buildBankFromTask, createTaskManager } from '../src/features/import/tasks.ts'

const { pages, questions } = example()
const [original, , derived] = questions
const files = pages.map((p, i) => ({ ...p, file: i ? '讲义.txt' : '习题.txt' }))
const plan = { strategy: 'combined', mode: 'original', count: 5, notes: '', split: true, templates: [] }
const sample = (mode) => {
  const config = { ...plan, mode, templates: mode === 'style' ? [{ ...files[0], text: '示例模板' }] : [] }
  return { name: '测试题库', file: '2 份资料', jobs: prepare(files, config), plan: config }
}

async function mockApi(t, reply) {
  globalThis.__EXTRACTION_RULES__ = 'test'
  await saveKey('test-key')
  t.after(async () => {
    await saveKey('')
    delete globalThis.__EXTRACTION_RULES__
  })
  const calls = []
  t.mock.method(globalThis, 'fetch', async (_, init) => {
    calls.push(JSON.parse(init.body).messages)
    const batch = reply()
    if (!batch) return new Response(null, { status: 429 })
    const content = JSON.stringify({ notice: '', review: [], ...batch })
    return Response.json({ choices: [{ message: { content } }] })
  })
  return calls
}

test('combined imports use one HTTP request including optional chapter notes in every mode', async (t) => {
  const note = { section: original.section, topics: [{ title: '栈', content: '后进先出' }], refs: ['T1'] }
  const calls = await mockApi(t, () => ({
    questions: [original, derived],
    chapterNotes: [
      null,
      { ...note, section: '无关章节' },
      { ...note, topics: [{}] },
      note,
      note,
      { section: derived.section, topics: [{ title: '队列', content: '先进先出' }] },
    ],
  }))
  for (const mode of ['original', 'extend', 'style']) {
    const manager = createTaskManager(() => {})
    const before = calls.length
    manager.enqueue(sample(mode))
    await new Promise((r) => setImmediate(r))
    const [task] = manager.list()
    assert.equal(task.status, 'done')
    assert.equal(calls.length - before, 1)
    const [system, user] = calls.at(-1)
    assert.match(system.content, /chapterNotes/)
    assert.match(user.content, /【资料 2/)
    if (mode === 'style') assert.match(user.content, /示例模板/)
    const { bank } = buildBankFromTask(task)
    assert.deepEqual(
      bank.notes.map((n) => n.section),
      bank.questions.map((q) => q.section),
    )
    for (const [i, n] of bank.notes.entries()) {
      assert.equal(n.topics.length, 1)
      assert.deepEqual(n.refs, [
        ...new Set([...bank.questions[i].source.refs, ...bank.questions[i].answer.refs]),
      ])
    }
    assert.deepEqual(
      bank.questions.map((q) => q.source.kind),
      mode === 'original' ? ['original'] : mode === 'style' ? ['derived'] : ['original', 'derived'],
    )
  }
})

test('combined imports never auto-retry empty, rejected or failed results or fetch missing notes', async (t) => {
  const replies = [{ questions: [] }, { questions: [derived] }, null, { questions: [original] }]
  const calls = await mockApi(t, () => replies.shift())
  const manager = createTaskManager(() => {})
  const id = manager.enqueue(sample('original'))
  for (let attempt = 1; attempt <= 4; attempt++) {
    if (attempt > 1) manager.retry(id)
    manager.retry(id) // Repeated clicks while busy must not start another request.
    await new Promise((r) => setImmediate(r))
    const [task] = manager.list()
    assert.equal(calls.length, attempt)
    assert.equal(task.status, attempt === 4 ? 'done' : 'error')
    assert.equal(task.questionCount, attempt === 4 ? 1 : 0)
    assert.deepEqual(task.retriedFiles, [])
    assert.equal(task.notes, undefined)
    assert.match(calls.at(-1)[1].content, /只提取原题/)
  }
  const input = sample('original')
  assert.throws(() => manager.enqueue({ ...input, jobs: [...input.jobs, ...input.jobs] }), /合并模式/)
  assert.equal(calls.length, 4)
})
