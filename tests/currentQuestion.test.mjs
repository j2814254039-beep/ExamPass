import { test } from 'node:test'
import assert from 'node:assert/strict'
import { currentQuestion } from '../src/features/practice/currentQuestion.ts'

const question = (type = 'single_choice', extra = {}) => ({
  type,
  stem: '题目',
  options: [],
  answer: { values: ['A'] },
  ...extra,
})
const scope = (ids, cursor) => ({ id: 'run', section: 'all', label: '', ids, cursor })
const sample = (questions, entries = {}, overrides = {}) => ({
  questions,
  entries,
  index: 0,
  run: scope(
    questions.map((_, i) => i),
    0,
  ),
  ...overrides,
})

test('invalid cursor falls back to the first question still in the run', () => {
  const questions = [question(), question()]
  const current = currentQuestion(sample(questions, {}, { run: scope([1, 0, 2], 2) }))
  assert.equal(current.index, 1)
  assert.equal(current.q, questions[1])
  assert.equal(current.pos, 0)
})

test('last question returns to the first unanswered and counts pending results as done', () => {
  const questions = [question(), question(), question()]
  const entries = {
    0: { result: { correct: true } },
    2: { result: { correct: null } },
  }
  const current = currentQuestion(sample(questions, entries, { run: scope([0, 1, 2], 2) }))
  assert.equal(current.pos, 2)
  assert.equal(current.next, 1)
  assert.equal(current.answered, true)
  assert.equal(current.done, 2)
})

test('fill blank requires every response before submit', () => {
  const q = question('fill_blank', { stem: '____ / ____', answer: { values: [] } })
  assert.equal(currentQuestion(sample([q], { 0: { draft: ['甲'] } })).canSubmit, false)
  assert.equal(currentQuestion(sample([q], { 0: { draft: ['甲', '乙'] } })).canSubmit, true)
})

test('matching requires a response for every left item', () => {
  const q = question('matching', {
    left: [
      { id: '1', text: '甲' },
      { id: '2', text: '乙' },
    ],
    options: [
      { id: 'A', text: '甲' },
      { id: 'B', text: '乙' },
    ],
  })
  assert.equal(currentQuestion(sample([q], { 0: { draft: ['A'] } })).canSubmit, false)
  assert.equal(currentQuestion(sample([q], { 0: { draft: ['A', 'B'] } })).canSubmit, true)
})
