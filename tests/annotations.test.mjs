import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  colorLabel,
  fragments,
  isHexColor,
  isPresetColor,
  resolveCustomColor,
  saveAnnotation,
  visibleCustomColors,
} from '../src/features/reading/annotations.ts'

test('saveAnnotation creates records with timestamps and appends revision history on edit', () => {
  const anchor = { field: 'stem', start: 2, quote: '后进先出' }
  const createdList = saveAnnotation([], '  核心概念  ', 'mint', anchor)
  assert.equal(createdList.length, 1)
  const first = createdList[0]
  assert.equal(first.text, '核心概念')
  assert.equal(first.color, 'mint')
  assert.deepEqual(first.anchor, anchor)
  assert.equal(first.created, first.at)
  assert.deepEqual(first.history, [])

  const editedList = saveAnnotation(createdList, '考前必背', 'rose', anchor, first)
  assert.equal(editedList.length, 1)
  const updated = editedList[0]
  assert.equal(updated.id, first.id)
  assert.equal(updated.created, first.created)
  assert.ok(updated.at >= first.at)
  assert.equal(updated.text, '考前必背')
  assert.equal(updated.color, 'rose')
  assert.equal(updated.history.length, 1)
  assert.equal(updated.history[0].text, '核心概念')
  assert.equal(updated.history[0].color, 'mint')
  assert.equal(updated.history[0].at, first.at)
})

test('fragments splits overlapping AI keywords and user highlights, re-anchors shifted quotes, and ignores ambiguous quotes', () => {
  const baseText = '栈是一种后进先出的线性表。'
  const items = saveAnnotation([], '重点', 'gold', { field: 'summary', start: 4, quote: '后进先出' })
  const parts = fragments(baseText, 'summary', items, [{ term: '进先', kind: 'concept' }])
  assert.ok(parts)
  assert.equal(parts.map((p) => p.text).join(''), baseText)
  const overlapped = parts.find((p) => p.text === '进先')
  assert.equal(overlapped?.kind, 'concept')
  assert.equal(overlapped?.color, 'gold')

  // Field isolation: other fields are unaffected
  assert.equal(fragments(baseText, 'code', items), undefined)

  // Re-anchoring when text shifts after regeneration (unambiguous quote)
  const shifted = '补充说明：栈是一种后进先出的线性表。'
  const reanchored = fragments(shifted, 'summary', items)
  assert.ok(reanchored?.some((p) => p.text === '后进先出' && p.color === 'gold'))

  // Custom color palette (named, global vs theme-scoped) + legacy hex support
  assert.equal(isPresetColor('mint'), true)
  assert.equal(isPresetColor('#7dd3fc'), false)
  assert.equal(isHexColor('#7dd3fc'), true)
  const palette = [
    { id: 'c1', name: '核心公式', hex: '#7dd3fc', scope: 'global' },
    { id: 'c2', name: '樱花标记', hex: '#f9a8d4', scope: 'sakura' },
  ]
  assert.equal(visibleCustomColors(palette, 'anime').length, 1)
  assert.equal(visibleCustomColors(palette, 'sakura').length, 2)
  assert.equal(resolveCustomColor('custom:c1', palette)?.hex, '#7dd3fc')
  assert.equal(colorLabel('mint', palette), '薄荷')
  assert.equal(colorLabel('custom:c1', palette), '核心公式')
  assert.equal(colorLabel('#7dd3fc', palette), '自定义 #7dd3fc')
  const customItems = saveAnnotation(
    [],
    '自选色',
    'custom:c1',
    { field: 'summary', start: 4, quote: '后进先出' },
    undefined,
    'underline',
  )
  const customParts = fragments(baseText, 'summary', customItems)
  assert.ok(customParts?.some((p) => p.text === '后进先出' && p.color === 'custom:c1' && p.style === 'underline'))

  // Ambiguous repeated quote does not mis-highlight
  const ambiguous = '后进先出和后进先出重复出现'
  assert.equal(fragments(ambiguous, 'summary', items), undefined)
})
