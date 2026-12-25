import { test } from 'node:test'
import assert from 'node:assert/strict'
import { prepare, checkBatch, combine, instruction, extractSkeleton, snapSection } from '../src/features/import/batch.ts'
import { example } from '../src/features/banks/example.ts'
const pages = [
  { file: 'a/notes.docx', id: 'P1', label: '1', text: 'stack LIFO' },
  { file: 'b/notes.docx', id: 'P2', label: '1', text: 'queue FIFO' },
]
const plan = { mode: 'original', strategy: 'combined', count: 5, templates: [], notes: '', split: true }
test('combined request is one call even for long files, per-file mode never mixes sources', () => {
  const jobs = prepare(pages, plan)
  assert.equal(jobs.length, 1)
  const { input } = instruction(jobs[0], 'original', 2, '')
  assert.ok(input.includes('[P2]') && input.includes('[P1]') && !input.includes('notes.docx'))
  const byFile = prepare(pages, { ...plan, strategy: 'separate' })
  assert.equal(byFile.length, 2)
  assert.ok(!instruction(byFile[0], 'original', 2, '').input.includes('FIFO'))
  const dense = Array.from({ length: 25 }, (_, i) => ({ ...pages[0], id: 'P' + i, text: 'Q\nAnswer: A' }))
  assert.equal(prepare(dense, plan).length, 1)
  assert.equal(prepare(dense, { ...plan, strategy: 'separate', split: false }).length, 1)
  assert.equal(prepare(dense, { ...plan, strategy: 'separate' }).length, 3)
})
function derived(id, stem) {
  const q = example().questions[2]
  for (const obj of [q.answer, q.explanation, q.source]) obj.refs = [id]
  return { ...q, stem }
}
const batch = (...questions) => ({ questions, review: [], notice: '' })
test('style spaces are distinct, template references and direct copies are rejected', () => {
  const templates = [
    { ...pages[0], text: 'Sample stem' },
    { ...pages[1], text: 'Example two' },
  ]
  const [job] = prepare(pages, { ...plan, mode: 'style', templates })
  const { input } = instruction(job, 'style', 2, '')
  assert.match(input, /\[T1\] Sample stem/)
  assert.match(input, /\[T2\] Example two/)
  const filtered = checkBatch(
    batch(derived('T1', 'wrong ref'), derived('P1', 'Sample stem'), derived('P2', 'new')),
    job,
    'style',
    3,
  )
  assert.equal(filtered.questions.length, 1)
  assert.equal(filtered.review.length, 2)
  assert.equal(prepare([], { ...plan, mode: 'style', templates })[0].templateOnly, true)
  assert.equal(prepare(pages, { ...plan, mode: 'style' }).length, 0)
})
test('combine keeps unique references and one overall target', () => {
  const config = { ...plan, mode: 'extend', strategy: 'separate', count: 1 }
  const jobs = prepare(pages, config)
  const result = combine(
    jobs,
    new Map([
      [0, batch(derived('P1', 'a'))],
      [1, batch(derived('P2', 'b'))],
    ]),
    config,
  )
  assert.equal(result.questions.length, 1)
  assert.equal(result.pages.length, 2)
})
test('module context is passed without extensions and questions inherit section fallback', () => {
  const multi = [
    { file: '数据结构/第一章_栈.docx', id: 'P1', label: '1', text: 'stack LIFO' },
    { file: '数据结构/第二章_队列.docx', id: 'P2', label: '1', text: 'queue FIFO' },
  ]
  const [job] = prepare(multi, plan)
  const { input } = instruction(job, 'original', 5, '')
  assert.ok(input.includes('模块：数据结构 · 第一章_栈'))
  assert.ok(input.includes('模块：数据结构 · 第二章_队列'))
  assert.ok(!input.includes('.docx'))
  const out = checkBatch(batch({ ...derived('P2', '队列特性'), section: undefined }), job, 'extend', 5)
  assert.equal(out.questions[0].section, '数据结构 · 第二章_队列')
})
test('split chunks inherit previous heading, tail overlap, and global outline', () => {
  const longDoc = Array.from({ length: 15 }, (_, i) => ({
    file: '操作系统.pdf',
    id: 'P' + (i + 1),
    label: `第 ${i + 1} 页`,
    text: (i === 0 ? '第一章 进程管理\n' : '') + `题 ${i + 1}\nAnswer: A\n重点概念_${i + 1}`,
  }))
  const parts = prepare(longDoc, { ...plan, strategy: 'separate', split: true })
  assert.equal(parts.length, 2)
  const secondPrompt = instruction(parts[1], 'original', 5, '').input
  assert.ok(secondPrompt.includes('【全局目录'))
  assert.ok(secondPrompt.includes('【前文所属章节】第一章 进程管理'))
  assert.ok(secondPrompt.includes('【前文末尾衔接'))
  assert.ok(secondPrompt.includes('重点概念_13'))
})
test('extractSkeleton summarizes covers and snapSection enforces canonical syllabus', () => {
  const pages = [
    { file: 'Flutter/CH01.pptx', id: 'P1', label: '第 1 页', text: 'Chapter 1\nIntroduction to Flutter' },
    { file: 'Flutter/CH02_A.pptx', id: 'P2', label: '第 1 页', text: 'Chapter 2\nDart Fundamentals' },
  ]
  const skeleton = extractSkeleton(pages)
  assert.ok(skeleton.includes('Flutter · CH01') && skeleton.includes('Introduction to Flutter'))
  const syllabus = ['Ch 1 · Flutter 与 Dart 简介', 'Ch 2 · Dart 基础语法', 'Ch 3 · 面向对象与集合']
  assert.equal(snapSection('Chapter 2: Dart Basics', syllabus), 'Ch 2 · Dart 基础语法')
  assert.equal(snapSection('第3章 面向对象', syllabus), 'Ch 3 · 面向对象与集合')
  assert.equal(snapSection('Flutter 简介', syllabus), 'Ch 1 · Flutter 与 Dart 简介')
})
test('missing-answer opt-out preserves originals even when model tries to supply AI keys', () => {
  const b=example()
  const q=structuredClone(b.questions.find(q=>q.source.kind==='original'))
  q.answer.origin='ai'
  const [job]=prepare(b.pages,{...plan,generateMissingAnswers:false})
  const result=checkBatch(batch(q),job,'original',10)
  assert.equal(result.questions.length,1)
  assert.equal(result.questions[0].answer.origin,'missing')
  assert.deepEqual(result.questions[0].answer.values,[])
  assert.equal(result.questions[0].explanation.text,'')
})
