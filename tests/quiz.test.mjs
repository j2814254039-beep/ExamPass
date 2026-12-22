import { test } from 'node:test'
import assert from 'node:assert/strict'
import { validate, correctAnswer, localExtract, gradeResult } from '../src/quiz.ts'
import { example } from '../src/example.ts'
const { questions, pages } = example()
const raw = () => ({ questions: structuredClone(questions), review: [], notice: '' })
test('only originals and mixed stay distinct', () => {
  assert.equal(validate(raw(), pages, true).questions.length, 15)
  const { questions: accepted, review } = validate(raw(), pages)
  assert.equal(accepted.length, 13)
  assert.equal(review.length, 2)
  assert.ok(accepted.every((q) => q.source.kind === 'original'))
})
test('rejects edited questions, wrong order, absent references and missing explanations', () => {
  const data = raw()
  data.questions[0].stem = '这是改写的题目吗？'
  data.questions[1].options.reverse()
  data.questions[4].source.refs = ['bogus']
  data.questions[5].explanation.text = ''
  data.questions[6].answer.values = ['Z']
  assert.equal(validate(data, pages, true).review.length, 5)
  assert.throws(() => validate(null, pages))
})
test('deduplicate and handle malformed responses', () => {
  const q = questions[0]
  const result = validate({ ...raw(), questions: [q, q, null, {}] }, pages)
  assert.equal(result.questions.length, 1)
  assert.equal(result.review.length, 2)
})
test('offline format and scoring', () => {
  const { questions: found } = localExtract([
    { id: 'P1', label: '1', text: '1. 什么是栈？\nA. 线性表\nB. 树\n答案：A\n解析：栈是线性表。' },
  ])
  assert.ok(correctAnswer(found[0], ['A']))
  assert.ok(!correctAnswer(questions[0], ['C']))
  assert.ok(correctAnswer(questions[3], ['B', 'D', 'A']))
})
test('rubric bounds and partial scores', () => {
  const items = [
    { earned: 2, comment: '正确' },
    { earned: 0, comment: '漏答' },
  ]
  const grade = gradeResult(questions[5], { items })
  assert.match(grade.feedback, /2 \/ 4/)
  assert.equal(grade.correct, false)
  items[1].earned = 9
  assert.throws(() => gradeResult(questions[5], { items }))
})
