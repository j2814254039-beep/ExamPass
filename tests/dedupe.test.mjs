import { test } from 'node:test'
import assert from 'node:assert/strict'
import { additions, similar, planChecks, checkedPairs, maxChars, maxPairs } from '../src/features/banks/dedupe.ts'
import { example } from '../src/features/banks/example.ts'

test('local matching avoids entire bank and ignores exact duplicates and unrelated stems', () => {
  const a = example().questions[0]
  const bank = Array.from({ length: 3000 }, (_, i) => ({ ...a, stem: '不相关题库' + i }))
  const old = { ...a, stem: '新资料中的栈顶是哪一项？', explanation: { text: 'PRIVATE' } }
  const incoming = [old, { ...old, stem: '新资料中的栈顶是哪一项呢？' }, { ...old, stem: '其他知识' }]
  bank.push(old)
  const indices = additions(bank, incoming)
  assert.deepEqual(indices, [1, 2])
  const pairs = similar(bank, incoming, indices)
  assert.equal(pairs.length, 1)
  assert.equal(pairs[0].old, 3000)
  const { batches } = planChecks(pairs, bank, incoming)
  assert.doesNotMatch(batches[0].content, /PRIVATE|不相关|explanation|refs/)
  assert.deepEqual(checkedPairs({ duplicates: [2] }, pairs), pairs)
  for (const bad of [null, {}, { duplicates: [1] }, { duplicates: ['2'] }])
    assert.throws(() => checkedPairs(bad, pairs))
})
test('manual batches stay under both limits, never truncate conditions, never send long questions', () => {
  const base = example().questions[0]
  const list = Array.from({ length: 53 }, (_, i) => ({
    ...base,
    stem: '测试'.repeat(i < 50 ? 5 : i === 50 ? 6000 : 1500),
  }))
  const groups = list.map((q, i) => ({ index: i, old: 0, score: 1 }))
  const { batches, tooLong } = planChecks(groups, [base], list)
  assert.equal(tooLong, 1)
  assert.equal(batches[0].pairs.length, maxPairs)
  assert.ok(batches.every((batch) => batch.content.length <= maxChars && batch.pairs.length <= maxPairs))
  assert.equal(batches.flatMap((b) => JSON.parse(b.content)).length, 52)
})
