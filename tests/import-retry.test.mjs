import test from 'node:test'
import assert from 'node:assert/strict'
import { prepare, originalPages } from '../src/features/import/batch.ts'
import { createTaskManager } from '../src/features/import/tasks.ts'
import { LengthLimitError } from '../src/features/ai/completion.ts'
import { saveKey } from '../src/features/ai/ai.ts'
import { readDiagnostics, clearDiagnostics } from '../src/features/ai/diagnostics.ts'
import { httpFailure } from '../src/features/ai/completion.ts'
import { buildBankFromTask } from '../src/features/import/tasks.ts'
import { organizeMaterial } from '../src/features/materials/standalone.ts'
import { parseBackupJson, exportBackupJson } from '../src/core/storage.ts'

const plan = { mode: 'original', count: 10, notes: '', templates: [] }
const makePage = (n) => ({
  id: 'P1',
  file: 'doc',
  label: 'doc',
  text: Array.from({ length: n }, (_, i) => `${i + 1}. test ${i + 1}\nA. option\nB. other\nAnswer: A`).join(
    '\n\n',
  ),
})
const nums = (job) => job.pages.flatMap((p) => [...p.text.matchAll(/^(\d+)\./gm)].map((m) => +m[1]))

test('25题同P1仅第二批截断：成功批不重发、重试题号有序、原页可还原', async () => {
  const seen = []
  const runner = async (job) => {
    const ids = nums(job)
    seen.push(ids)
    if (ids.length === 12 && ids[0] === 13) throw new LengthLimitError('truncated')
    return { questions: [], review: [], notice: '' }
  }

  const pages = [makePage(25)]
  const manager = createTaskManager(() => {}, runner, 3, null, false, null, null)
  const id = manager.enqueue({ name: 'test', file: 'test', jobs: prepare(pages, plan), plan })
  assert.ok(id)

  await new Promise((r) => setImmediate(r))
  const task = manager.list()[0]

  assert.equal(seen.filter((ids) => ids[0] === 1).length, 1)
  assert.equal(seen.filter((ids) => ids[0] === 25).length, 1)
  assert.deepEqual(
    seen.filter((ids) => ids[0] >= 13 && ids[0] <= 24 && ids.length < 12),
    [
      [13, 14, 15, 16, 17, 18],
      [19, 20, 21, 22, 23, 24],
    ],
  )
  assert.equal(task.splitCount, 1)
  assert.deepEqual(
    originalPages(task.jobs).map((p) => p.id),
    ['P1'],
  )
})

test('8题持续截断：最多拆分2层共尝试7次', async () => {
  let calls = 0
  const runner = async () => {
    calls += 1
    throw new LengthLimitError('truncated')
  }

  const pages = [makePage(8)]
  const manager = createTaskManager(() => {}, runner, 3, null, false, null, null)
  manager.enqueue({ name: 'test', file: 'test', jobs: prepare(pages, plan), plan })

  await new Promise((r) => setImmediate(r))
  const task = manager.list()[0]

  assert.equal(calls, 7)
  assert.equal(task.splitCount, 3)
})

test('HTTP 200 with length discards incomplete JSON, recovers all questions from new smaller batches', async (t) => {
  globalThis.__EXTRACTION_RULES__ = 'test'
  await saveKey('mock-key')
  clearDiagnostics()
  t.after(async () => {
    await saveKey('')
    clearDiagnostics()
    delete globalThis.__EXTRACTION_RULES__
  })
  const pages = [makePage(8)]
  let calls = 0
  t.mock.method(globalThis, 'fetch', async (_, init) => {
    const payload = JSON.parse(init.body)
    assert.equal(payload.max_tokens, 12000)
    const content = ++calls === 1 ? '{"questions":[' : '{"questions":[]}'
    return Response.json({
      choices: [{ finish_reason: calls === 1 ? 'length' : 'stop', message: { content } }],
      usage: { prompt_tokens: 8040, completion_tokens: calls === 1 ? 12000 : 10 },
    })
  })
  const manager = createTaskManager(() => {}, undefined, 3, null, false, null, null)
  manager.enqueue({ name: 'test', file: 'doc', plan, jobs: prepare(pages, plan) })
  await new Promise((r) => setImmediate(r))
  const task = manager.list()[0]
  assert.equal(calls, 3)
  assert.equal(task.status, 'done')
  const { bank } = buildBankFromTask(task)
  assert.equal(bank.questions.length, 8)
  assert.deepEqual(bank.pages, pages)
  assert.equal(readDiagnostics().find((r) => r.finishReason === 'length').completionTokens, 12000)
  assert.ok(httpFailure(413) instanceof LengthLimitError)
  assert.ok(httpFailure(400, 'context_length_exceeded') instanceof LengthLimitError)
  assert.ok(!(httpFailure(429) instanceof LengthLimitError))
})

test('independent document notes retain existing data on a failed batch, with no fallback to questions', async (t) => {
  await saveKey('mock-key')
  t.after(async () => {
    await saveKey('')
  })
  const doc = { id: 'test-doc', name: 'lecture', pages: [makePage(25)] }
  let calls = 0
  t.mock.method(globalThis, 'fetch', async (_, init) => {
    const request = JSON.parse(init.body)
    assert.match(request.messages[0].content, /只整理当前资料/)
    if (++calls === 2) return new Response(null, { status: 429 })
    const content = JSON.stringify({
      chapterNotes: [{ section: '示例', topics: [{ title: '要点', content: '讲解' }] }],
    })
    return Response.json({ choices: [{ finish_reason: 'stop', message: { content } }] })
  })
  let saved
  assert.equal(await organizeMaterial(doc, (notes) => (saved = notes)), false)
  assert.equal(saved, undefined)
  assert.equal(calls, 2)
  assert.equal(await organizeMaterial(doc, (notes) => (saved = notes)), true)
  assert.equal(saved.length, 3)
  assert.equal(new Set(saved.map((n) => n.section)).size, 3)
})

test('an independent lecture and notes survive backup and restore without a question bank', () => {
  const materials = [
    {
      name: 'Example',
      addedAt: 100,
      id: 'mat',
      pages: [{ id: 'P1', label: 'p', text: 'test' }],
      notes: [{ section: 'ch1', summary: 'test', topics: [{ title: 'a', content: 'b' }], refs: ['P1'] }],
    },
  ]
  const restored = parseBackupJson(exportBackupJson({ active: '', banks: [], materials }))
  assert.deepEqual(restored.materials, materials)
  assert.deepEqual(restored.banks, [])
})
