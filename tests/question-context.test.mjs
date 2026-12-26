import test from 'node:test'
import assert from 'node:assert/strict'
import { buildQuestionContext } from '../src/features/ai/questionContext.ts'

const question = (patch = {}) => ({
  type: 'single_choice',
  stem: '栈的核心规则是什么？',
  options: [
    { id: 'A', text: '后进先出' },
    { id: 'B', text: '先进先出' },
  ],
  source: { kind: 'derived', refs: ['P1'] },
  answer: { origin: 'ai', refs: ['P1'], values: ['A'] },
  explanation: { origin: 'ai', refs: ['P1'], text: '栈顶元素最先离开。' },
  rubric: null,
  ...patch,
})

test('unsubmitted context includes draft, dialogue and input without touching answers or sources', () => {
  const guarded = {
    type: 'single_choice',
    stem: '请判断哪个选项正确。',
    options: [
      { id: 'A', text: '先取最早进入的元素' },
      { id: 'B', text: '先取最后进入的元素' },
    ],
    get source() { throw Error('source accessed before submit') },
    get answer() { throw Error('answer accessed before submit') },
    get explanation() { throw Error('explanation accessed before submit') },
    rubric: null,
    privateNote: 'PRIVATE-NOTE',
    otherQuestions: ['OTHER-QUESTION-SECRET'],
  }
  const output = buildQuestionContext({
    question: guarded,
    pages: [{ id: 'P1', label: '第 1 页', text: 'SECRET-SOURCE-PAGE' }],
    submitted: false,
    answers: ['B'],
    messages: [
      { role: 'user', content: '为什么不是先进先出？', usageId: 'PRIVATE-USAGE' },
      { role: 'assistant', content: '先看栈的开口位置。', usageId: 'PRIVATE-USAGE-2' },
    ],
    pendingQuestion: '请再举一个例子',
    inputQuestion: '我应该记住什么？',
  })

  assert.match(output, /^# 题目上下文/m)
  assert.match(output, /## 题干\n\n请判断哪个选项正确。/)
  assert.match(output, /## 选项\n\n- \*\*A\.\*\* 先取最早进入的元素\n- \*\*B\.\*\* 先取最后进入的元素/)
  assert.match(output, /## 我的作答\n\n- \*\*B\.\*\* 先取最后进入的元素/)
  assert.match(output, /\*\*我的提问：\*\*\n\n为什么不是先进先出？/)
  assert.match(output, /\*\*AI 老师：\*\*\n\n先看栈的开口位置。/)
  assert.match(output, /\*\*待发送问题：\*\*\n\n请再举一个例子/)
  assert.match(output, /\*\*输入框中的问题：\*\*\n\n我应该记住什么？/)
  assert.doesNotMatch(output, /参考答案|^## 解析|^## 出处/m)
  assert.doesNotMatch(output, /SECRET-SOURCE-PAGE|PRIVATE-NOTE|OTHER-QUESTION-SECRET|PRIVATE-USAGE/)
})

test('submitted context adds reference answer, explanation and three mobile-friendly source excerpts', () => {
  const q = question({
    source: { kind: 'derived', refs: ['P1', 'P2', 'P3', 'P4'] },
    answer: { origin: 'ai', refs: ['P1'], values: ['A'] },
    explanation: { origin: 'ai', refs: ['P2'], text: '**后进先出**：最后压入的栈顶元素先弹出。' },
    rubric: { origin: 'ai', refs: ['P4'], criteria: [] },
  })
  const longText = '栈是一种后进先出的线性结构。'.repeat(30) + 'TAIL-MUST-NOT-COPY'
  const pages = [
    { id: 'P1', label: '第 1 页', file: '/Users/private/course/slides.pdf', text: longText },
    { id: 'P2', label: '第 2 页', file: 'notes/chapter2.md', text: '第二条出处。' },
    { id: 'P3', label: '第 3 页', file: 'notes/chapter3.md', text: '第三条出处。' },
    { id: 'P4', label: '第 4 页', file: 'notes/private.md', text: 'FOURTH-SOURCE-MUST-NOT-COPY' },
  ]
  const output = buildQuestionContext({ question: q, pages, submitted: true, answers: ['B'] })

  assert.match(output, /## 参考答案\n\n- \*\*A\.\*\* 后进先出/)
  assert.match(output, /## 解析\n\n\*\*后进先出\*\*：最后压入的栈顶元素先弹出。/)
  assert.match(output, /## 出处/)
  assert.match(output, /\*\*出处 1：slides\.pdf · 第 1 页\*\*/)
  assert.match(output, /> 栈是一种后进先出的线性结构。.*…/)
  assert.doesNotMatch(output, /TAIL-MUST-NOT-COPY|FOURTH-SOURCE-MUST-NOT-COPY/)
  assert.doesNotMatch(output, /\/Users\/private|notes\/private/)
  assert.match(output, /\*\*出处 3：chapter3\.md · 第 3 页\*\*/)
  assert.doesNotMatch(output, /\|\s*-{3,}/)
})

test('matching questions list both columns and format the draft as readable pairs', () => {
  const q = question({
    type: 'matching',
    stem: '将数据结构与特点配对。',
    left: [{ id: '1', text: '栈' }, { id: '2', text: '队列' }],
    options: [{ id: 'A', text: '后进先出' }, { id: 'B', text: '先进先出' }],
    answer: { origin: 'ai', refs: ['P1'], values: ['A', 'B'] },
  })
  const output = buildQuestionContext({ question: q, submitted: false, answers: ['A', 'B'] })

  assert.match(output, /## 配对信息\n\n### 配对左列\n\n- \*\*1\.\*\* 栈\n- \*\*2\.\*\* 队列/)
  assert.match(output, /### 配对右列\n\n- \*\*A\.\*\* 后进先出\n- \*\*B\.\*\* 先进先出/)
  assert.match(output, /## 我的作答\n\n- \*\*1\.\*\* 栈 → \*\*A\.\*\* 后进先出\n- \*\*2\.\*\* 队列 → \*\*B\.\*\* 先进先出/)
  assert.doesNotMatch(output, /参考答案/)
})

test('only recent current-question messages are copied and identical pending input is not duplicated', () => {
  const messages = Array.from({ length: 10 }, (_, index) => ({
    role: index % 2 ? 'assistant' : 'user',
    content: `MESSAGE-${index + 1}`,
    usageId: `private-${index}`,
  }))
  const output = buildQuestionContext({
    question: question(),
    submitted: false,
    answers: [],
    messages,
    pendingQuestion: '同一个问题',
    inputQuestion: '同一个问题',
  })

  assert.match(output, /## 我的作答\n\n（未作答）/)
  assert.doesNotMatch(output, /MESSAGE-1\b|MESSAGE-2\b|private-/)
  assert.match(output, /MESSAGE-3\b/)
  assert.match(output, /MESSAGE-10\b/)
  assert.equal((output.match(/同一个问题/g) || []).length, 1)
  assert.match(output, /\*\*待发送问题：\*\*/)
})

test('fill blanks render numbered user answers', () => {
  const q = question({
    type: 'fill_blank',
    stem: '栈遵循 ____，队列遵循 ____。',
    options: [],
    answer: { origin: 'ai', refs: ['P1'], values: ['后进先出', '先进先出'] },
  })
  const output = buildQuestionContext({ question: q, submitted: false, answers: ['后进先出', '先进先出'] })
  assert.match(output, /## 我的作答\n\n- 第 1 空：后进先出\n- 第 2 空：先进先出/)
})
