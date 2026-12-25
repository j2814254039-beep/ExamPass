import { test } from 'node:test'
import assert from 'node:assert/strict'
import { example } from '../src/features/banks/example.ts'
import { mergeBank, mergeTarget } from '../src/features/banks/merge.ts'
import { instruction, prepare } from '../src/features/import/batch.ts'

test('merges append, keep progress, deduplicate, and relocate every reference even across conflicting file and page names', () => {
  const old = example()
  old.entries[0] = { saved: true, wrong: true, messages: [{ role: 'user', content: 'private' }] }
  old.index = 3
  old.pages[0].file = 'a.txt'
  const q = old.questions[0]
  const incoming = {
    ...example(),
    name: 'new',
    id: 'new',
    file: 'a.txt',
    pages: [{ id: 'P1', label: '1', text: 'new page', file: 'a.txt' }],
    questions: [
      q,
      {
        ...q,
        stem: '新题',
        source: { ...q.source, refs: ['P1'] },
        answer: { ...q.answer, refs: ['P1'] },
        explanation: { ...q.explanation, refs: ['P1'] },
      },
    ],
    review: [{ refs: ['P1'], reason: '检查' }],
    notes: [
      {
        section: old.notes[0].section,
        topics: [{ title: '补充', content: '内容', refs:['P1'], points:[{title:'细节',content:'资料',refs:['P1']}] }],
        summary: '新增',
        refs: ['P1'],
      },
    ],
  }
  const merged = mergeBank(old, incoming)
  assert.equal(merged.questions.length, old.questions.length + 1)
  assert.equal(merged.id, old.id)
  assert.equal(merged.index, old.index)
  assert.deepEqual(merged.entries, old.entries)
  assert.equal(merged.pages.at(-1).file, 'a (2).txt')
  const id = merged.pages.at(-1).id
  assert.notEqual(id, 'P1')
  for (const part of ['source', 'answer', 'explanation'])
    assert.deepEqual(merged.questions.at(-1)[part].refs, [id])
  assert.deepEqual(merged.review.at(-1).refs, [id])
  assert.ok(merged.notes[0].refs.includes(id))
  const topic = merged.notes[0].topics.find(t=>t.title==='补充')
  assert.deepEqual(topic.refs,[id])
  assert.deepEqual(topic.points[0].refs,[id])
  assert.match(merged.notes[0].summary, /新增/)
  assert.equal(mergeBank(merged, incoming).questions.length, merged.questions.length)
})
test('every new job gets only the chosen bank outline, never the old study data', () => {
  const b = example()
  b.usageId = 'private'
  b.questions[0].stem = 'private'
  b.entries[0] = { draft: ['private'] }
  const pages = [
    { file: 'one.txt', id: 'P1', text: 'abc' },
    { file: 'two.txt', id: 'P2', text: 'def' },
  ]
  for (const strategy of ['combined', 'separate']) {
    const plan = { mode: 'original', strategy, templates: [], notes: '', split: true, count: 10 }
    for (const job of prepare(pages, { ...plan, merge: mergeTarget(b) })) {
      const { input } = instruction(job, 'original', 10, '')
      assert.ok(input.includes(b.questions[0].section))
      assert.match(input, /题型与题数/)
      assert.doesNotMatch(input, /private/)
    }
    assert.doesNotMatch(instruction(prepare(pages, plan)[0], 'original', 10, '').input, /已有题库结构/)
  }
})
