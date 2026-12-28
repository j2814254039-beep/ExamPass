import assert from 'node:assert/strict'
import test from 'node:test'
import { buildCatalog, planMaterialImport, fileContent } from '../src/features/materials/catalog.ts'

const page = (file, text, id = 'P1') => ({ file, text, id, label: '正文' })
const doc = (id, addedAt, text, extra = {}) => ({ id, addedAt, name: id, pages: [page(id, text)], ...extra })
const bank = {
  id: 'bank',
  name: '课程',
  file: '讲义',
  questions: [],
  pages: [page('1.txt', 'A'), page('2.txt', 'B', 'P2')],
}

test('group by identity, even when names repeat, and infer only continuous legacy runs before filtering', () => {
  const docs = [
    doc('目录/1', 999, '首'),
    doc('目录/2', 1000, 'A'),
    doc('目录/3', 1001, '尾'),
    doc('单篇', 950, '独立'),
    doc('独立1', 949, '其一', { batchId: 'first' }),
    doc('独立2', 948, '其二', { batchId: 'second' }),
    doc('独立3', 123, '其三', { batchId: 'first' }),
  ]
  const groups = buildCatalog([bank, { ...bank, id: 'other' }], docs)
  assert.equal(groups.length, 6)
  assert.notEqual(groups[0].id, groups[1].id)
  assert.equal(groups[2].name, '目录')
  assert.deepEqual(
    groups.slice(2).map((g) => g.sources.map((d) => d.id)),
    [['目录/1', '目录/3'], ['单篇'], ['独立1', '独立3'], ['独立2']],
  )
  assert.equal(buildCatalog([], docs)[0].files.length, 3)
})

test('preserve annotated sources, chapter results and transient Q&A even when duplicated', () => {
  const original = doc('笔记', 10, 'A', { annotations: { 'page:P1': [{ text: '保留' }] } })
  const notes = doc('章节', 8, 'B', { notes: [{ section: '第一章' }] })
  const qa = doc('提问', 6, 'A')
  const docs = [doc('副本', 15, 'A'), original, notes, qa]
  const groups = buildCatalog([bank], docs, (m) => m.id === qa.id)
  assert.deepEqual(
    groups.slice(1).flatMap((g) => g.sources),
    [original, notes, qa],
  )
  assert.equal(groups[1].files[0].annotations, original.annotations)
  assert.equal(groups[1].files[0].pages[0].id, 'P1')
  assert.equal(docs.length, 4)
})

test('compare full content in order, ignore renames and empty scan pages omitted by bank import', () => {
  assert.notEqual(fileContent(bank.pages), fileContent([...bank.pages].reverse()))
  assert.equal(fileContent([page('x', 'A\r\nB'), page('x', '')]), fileContent([page('y', 'A\nB')]))
  const input = [page('重复', 'B'), page('2.txt', '不同正文', 'P2'), page('副本', '不同正文', 'P3')]
  assert.deepEqual(planMaterialImport([bank], [], input, false).pages, [input[1]])
  assert.equal(planMaterialImport([bank], [], [input[0]], false).duplicate.key, 'bank::bank::2.txt')
})

test('keep all unique files of a combined AI request and reuse its matching notes on repeat import', () => {
  const input = [page('甲', 'A'), page('乙', 'B', 'P2'), page('副本', 'B', 'P3')]
  const plan = planMaterialImport([bank], [], input, true)
  assert.deepEqual(plan.pages, input.slice(0, 2))
  const result = { ...doc('整理', 123, ''), pages: plan.pages, notes: [{ section: '第一章' }] }
  assert.equal(planMaterialImport([bank], [result], input, true).existing, result)
  const group = buildCatalog([bank], [result])[1]
  assert.deepEqual(group.files.map((f) => f.pages[0].id).sort(), ['P1', 'P2'])
  assert.equal(new Set(group.files.map((f) => f.key)).size, 2)
  assert.equal(buildCatalog([bank], [{ ...result, notes: [] }]).length, 1)
})
