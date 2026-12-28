import assert from 'node:assert/strict'
import test from 'node:test'
import { localExtract } from '../src/features/import/localExtract.ts'
import { checkBatch, combine, prepare } from '../src/features/import/batch.ts'
import { repairBank } from '../src/features/import/recovery.ts'

const pages = [
  {
    id: 'P1',
    file: 'exam.docx',
    label: '1',
    text: '1. Result? (Easy)\nint x = 1;\n  print(x++);\nA. 1\nB. 2\nAnswer: A\nExplanation: The old value is used.\nThen x changes.',
  },
  {
    id: 'P2',
    file: 'exam.docx',
    label: '2',
    text: '2. Result? (Easy)\nint x = 1;\n  print(++x);\nA. 1\nB. 2\nAnswer: B\nExplanation: First increment x.\nSection B: Fill in',
  },
  { id: 'P3', file: 'exam.docx', label: '3', text: '3. Language ____\nAnswer: Dart' },
]
const plan = { mode: 'original', strategy: 'combined', count: 1, templates: [], notes: '', split: true }
const [job] = prepare(pages, plan)
const [first, second, last] = localExtract(pages).questions
const raw = (...questions) => ({ questions, review: [], notice: '' })

test('retains AI metadata, restores verified explanations and repairs rejected code and unreported omissions', () => {
  const source = raw(
    { ...first, section: 'Operators', explanation: null },
    { ...second, stem: second.stem.replace(' (Easy)', '') },
  )
  const result = checkBatch(source, job, 'original', 1)
  assert.deepEqual(result.recovery, { added: 2, explanations: 1 })
  assert.equal(result.review.length, 0)
  assert.equal(result.questions[0].section, 'Operators')
  assert.equal(result.questions[0].explanation.text, 'The old value is used.\nThen x changes.')
  assert.equal(result.questions[1].explanation.text, 'First increment x.')
  assert.match(result.questions[1].stem, /\n  print\(\+\+x\);/)
  assert.equal(result.questions[2].explanation.text, '')
  assert.deepEqual(combine([job], new Map([[0, result]]), plan).questions, result.questions)
})

test('old bank recovery is idempotent and doesn’t reorder or rewrite previous work', () => {
  const bank = {
    questions: [
      last,
      { ...first, explanation: { ...first.explanation, text: '已生成的解析', origin: 'ai' } },
    ],
    pages,
    review: [
      { refs: ['P2'], reason: '原文中未找到完整题干' },
      { refs: ['P8'], reason: '核对图表' },
    ],
  }
  const result = repairBank(bank)
  assert.equal(result.added.length, 1)
  assert.equal(result.review.length, 1)
  assert.equal(result.questions[1], bank.questions[1])
  assert.equal(result.questions[0], bank.questions[0])
  assert.equal(result.questions[2].stem, second.stem)
  assert.equal(repairBank({ ...bank, ...result }).added.length, 0)
  assert.equal(bank.questions.length, 2)
})

test('no local originals for templates, conflicts, missing keys, or deliberately restricted scope', () => {
  const [scoped] = prepare(pages, { ...plan, notes: '只要第 1 题' })
  const result = checkBatch(raw(first), scoped, 'original', 2)
  assert.equal(result.questions.length, 1)
  assert.equal(result.review.length, 2)
  assert.equal(checkBatch(raw(), job, 'style', 3).questions.length, 0)
  const custom = { ...job, pages: [pages[0], { ...pages[2], text: '3. A ____' }] }
  assert.equal(
    checkBatch({ ...raw(), review: [{ refs: ['P1'], reason: '答案冲突' }] }, custom, 'original', 5).questions
      .length,
    0,
  )
})

test('one source may have several exercises and a repeat must not create duplicates', () => {
  const mixed = [{ ...pages[0], text: pages.map((p) => p.text).join('\n') }]
  const originals = localExtract(mixed).questions
  assert.equal(originals.length, 3)
  const result = checkBatch(raw(originals[0]), { ...job, pages: mixed }, 'original', 1)
  assert.equal(result.questions.length, 3)
  assert.equal(result.questions[1].explanation.text, 'First increment x.')
  assert.equal(repairBank({ ...result, pages: mixed }).added.length, 0)
})

test('AI extraction keeps a labelled explanation for a question with no available key', () => {
  const question = { ...last, answer: { origin: 'missing', values: [], refs: [] }, explanation: null }
  const result = checkBatch(
    raw(question),
    { ...job, pages: [{ ...pages[2], text: '3. Language ____\n详解：可从运行环境入手。' }] },
    'original',
    10,
  )
  assert.equal(result.questions.length, 1)
  assert.equal(result.questions[0].explanation.text, '可从运行环境入手。')
  assert.equal(result.questions[0].answer.origin, 'missing')
})
