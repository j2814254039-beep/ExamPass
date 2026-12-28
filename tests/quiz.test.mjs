import { test } from 'node:test'
import assert from 'node:assert/strict'
import { validate, correctAnswer, gradeResult } from '../src/core/quiz.ts'
import { localExtract } from '../src/features/import/localExtract.ts'
import { sortSections, compareNatural } from '../src/core/sections.ts'
import { example } from '../src/features/banks/example.ts'
const { questions, pages } = example()
const raw = () => ({ questions: structuredClone(questions), review: [], notice: '' })
test('only originals and mixed stay distinct', () => {
  assert.equal(validate(raw(), pages, true).questions.length, 15)
  const { questions: accepted, review } = validate(raw(), pages)
  assert.equal(accepted.length, 13)
  assert.equal(review.length, 2)
  assert.ok(accepted.every((q) => q.source.kind === 'original'))
})
test('rejects edited questions, wrong order, absent references and invalid answers; preserves missing explanations', () => {
  const data = raw()
  data.questions[0].stem = '这是改写的题目吗？'
  data.questions[1].options.reverse()
  data.questions[4].source.refs = ['bogus']
  data.questions[5].explanation.text = ''
  data.questions[6].answer.values = ['Z']
  assert.equal(validate(data, pages, true).review.length, 4)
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
test('detect mixed English and Chinese answer keys without guessing from the filename', () => {
  const texts = [
    '1. Prefix?\nA. pre\nB. post\nAnswer: A. pre',
    '2. 可多选\nA. a\nB. b\nC. c\n答案：A、C\n解析：两个选项成立。',
    '3. Text ____\nAnswer: word',
    '4. Yes\nAnswer: True',
    'Question 5\nColumn A\tColumn B\n1. cat\tA. 狗\n2. dog\tB. 猫\nAnswer: 1-B, 2-A',
    'Match them\nColumn A\tColumn B\nA. Red\t1. 蓝\nB. Blue\t2. 红\nSolution\nColumn A\tCorrect Match\nA. Red\t2\nB. Blue\t1',
    'Lecture content, explanation only',
  ]
  const pages = texts.map((text, i) => ({ id: 'P' + i, file: 'notes.docx', text, label: 'part' }))
  const { questions: items } = localExtract(pages)
  assert.deepEqual(
    items.map((x) => x.type),
    ['single_choice', 'multiple_choice', 'fill_blank', 'true_false', 'matching', 'matching'],
  )
  assert.ok(correctAnswer(items[4], ['B', 'A']))
  assert.ok(!correctAnswer(items[4], ['A', 'B']))
  assert.ok(correctAnswer(items[5], ['2', '1']))
  items[4].answer.values = ['B', 'B']
  assert.equal(validate({ questions: items, notice: '', review: [] }, pages).review.length, 1)
})
test('natural chapter and filename sorting orders 1, 2, ..., 10 properly', () => {
  assert.deepEqual(
    sortSections(['Ch 10 · 部署', '综合练习', 'Ch 2 · 语法', 'Ch 1 · 简介', 'Ch 3 · OOP']),
    ['Ch 1 · 简介', 'Ch 2 · 语法', 'Ch 3 · OOP', 'Ch 10 · 部署', '综合练习'],
  )
  assert.deepEqual(
    sortSections(['第十章 测试', '第二章 语法', '第一章 简介', '第三章 类']),
    ['第一章 简介', '第二章 语法', '第三章 类', '第十章 测试'],
  )
  assert.deepEqual(
    ['PPT_Flutter_CH10.pptx', 'PPT_Flutter_CH02_B.pptx', 'CN-PPT_Flutter_CH01.pptx', 'PPT_Flutter_CH02_A.pptx'].sort(
      compareNatural,
    ),
    ['CN-PPT_Flutter_CH01.pptx', 'PPT_Flutter_CH02_A.pptx', 'PPT_Flutter_CH02_B.pptx', 'PPT_Flutter_CH10.pptx'],
  )
})
test('configurable fill-blank matching preserves strict matching for choice ids', () => {
  const q = { ...questions[0], type: 'fill_blank', answer: { ...questions[0].answer, values: ['HelloWorld'] } }
  assert.equal(correctAnswer(q, ['helloWorld']), false)
  assert.equal(correctAnswer(q, ['helloWorld'], 'initial_case'), true)
  assert.equal(correctAnswer(q, ['helloworld'], 'initial_case'), false)
  assert.equal(correctAnswer(q, ['helloworld'], 'ignore_case'), true)
  assert.equal(correctAnswer(questions[0], [questions[0].answer.values[0].toLowerCase()], 'ignore_case'), false)
})
test('offline extracts a trailing answer sheet across pages and cites the answer page', () => {
  const p = [
    { id:'P1', label:'1', file:'exam.txt', text:'1. Stack?\nA. LIFO\nB. FIFO\n2. Name ____' },
    { id:'P2', label:'2', file:'exam.txt', text:'参考答案\n1. A\n2. Jane' },
  ]
  const { questions } = localExtract(p)
  assert.equal(questions.length, 2)
  assert.deepEqual(questions.map(q=>q.answer.values), [['A'],['Jane']])
  assert.deepEqual(questions[0].source.refs,['P1'])
  assert.deepEqual(questions[0].answer.refs,['P2'])
  assert.ok(localExtract([{...p[0],file:'different.txt'},p[1]]).questions.every(q=>q.answer.origin==='missing'))
  assert.ok(localExtract([p[0],{...p[1],text:'参考答案\n1. A\n1. B'}]).questions.every(q=>q.answer.origin==='missing'))
})
test('complete unanswered originals survive validation and reference answers can be manually supplied', async () => {
  const {manualAnswer,responseCount} = await import('../src/core/quiz.ts')
  const p=[{id:'P1',label:'1',text:'1. What is ____ plus ____?\n2. Choose?\nA. Yes\nB. No'}]
  const {questions} = localExtract(p)
  assert.equal(questions.length,2)
  assert.ok(questions.every(q=>q.answer.origin==='missing'))
  assert.equal(responseCount(questions[0]),2)
  assert.equal(correctAnswer(questions[0],[]),false)
  assert.throws(()=>manualAnswer(questions[1],'C'))
  const filled=manualAnswer(questions[1],'A')
  assert.equal(filled.answer.origin,'user')
  assert.equal(correctAnswer(filled,['A']),true)
  assert.equal(validate({questions:[questions[1],filled],review:[],notice:''},p).questions[0].answer.origin,'user')
})

test('optional explanations normalize missing, invalid and unverified explanations without weakening answer validation', () => {
  const q = questions[0]
  for (const explanation of [undefined, null, {text:''}, {text:'made up',origin:'ai',refs:['unknown']}]) {
    const result=validate({questions:[{...q,explanation}],review:[],notice:''},pages)
    assert.equal(result.questions.length,1)
    assert.deepEqual(result.questions[0].explanation,{origin:'material',text:'',refs:q.source.refs})
    assert.ok(correctAnswer(result.questions[0],q.answer.values))
    assert.equal(result.review.length,0)
  }
  const rejected=validate({questions:[{...q,explanation:null,answer:{...q.answer,refs:['unknown']}}],review:[],notice:''},pages)
  assert.equal(rejected.questions.length,0)
  const result=validate({questions:[{...q,explanation:null},q],review:[],notice:''},pages)
  assert.equal(result.questions[0].explanation.text,q.explanation.text)
})
