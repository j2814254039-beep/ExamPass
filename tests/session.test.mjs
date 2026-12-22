import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DEFAULT_SESSION_CONFIG, filterPool, pickSessionIds } from '../src/session.ts'
import { example } from '../src/example.ts'

test('filterPool respects skip_correct, unseen, wrong_only, and all repeat modes', () => {
  const bank = example()
  // Mark Q0 as correct, Q1 as wrong, Q2 as never attempted
  bank.entries[0] = { result: { values: ['B'], correct: true }, history: [{ values: ['B'], correct: true }] }
  bank.entries[1] = {
    result: { values: ['A'], correct: false },
    wrong: true,
    history: [{ values: ['A'], correct: false }],
  }

  const skipCorrect = filterPool(bank, { ...DEFAULT_SESSION_CONFIG, repeat: 'skip_correct' })
  assert.ok(!skipCorrect.includes(0))
  assert.ok(skipCorrect.includes(1) && skipCorrect.includes(2))

  const unseen = filterPool(bank, { ...DEFAULT_SESSION_CONFIG, repeat: 'unseen' })
  assert.ok(!unseen.includes(0) && !unseen.includes(1) && unseen.includes(2))

  const wrongOnly = filterPool(bank, { ...DEFAULT_SESSION_CONFIG, repeat: 'wrong_only' })
  assert.deepEqual(wrongOnly, [1])

  const all = filterPool(bank, { ...DEFAULT_SESSION_CONFIG, repeat: 'all' })
  assert.equal(all.length, bank.questions.length)
})

test('pickSessionIds limits batch size and balances across chapters', () => {
  const bank = example()
  const ordered = pickSessionIds(bank, {
    ...DEFAULT_SESSION_CONFIG,
    repeat: 'all',
    order: 'ordered',
    count: 5,
  })
  assert.deepEqual(ordered, [0, 1, 2, 3, 4])

  const balanced = pickSessionIds(
    bank,
    { ...DEFAULT_SESSION_CONFIG, repeat: 'all', order: 'balanced', count: 6 },
    () => 0.42,
  )
  assert.equal(balanced.length, 6)
  assert.equal(new Set(balanced).size, 6)
  const sections = new Set(balanced.map((i) => bank.questions[i].section))
  assert.equal(sections.size, 3)
})
