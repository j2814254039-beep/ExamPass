import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile, textPages } from '../src/files.ts'
import { isImageFile, readDocuments } from '../src/picker.ts'
test('plain text keeps page numbers and blank pages', async () => {
  assert.deepEqual(
    textPages('甲\r\n---\r\n乙').map((p) => p.text),
    ['甲', '乙'],
  )
  const pages = await readFile(new File(['a\f\fc'], '课程.txt'))
  assert.equal(pages[2].id, 'P3')
  await assert.rejects(readFile(new File([''], '空白.txt')))
  await assert.rejects(readFile(new File(['x'], 'binary.exe')))
})

test('image files are skipped by default and converted to text pages when OCR is enabled', async () => {
  assert.equal(isImageFile('notes/board.png'), true)
  assert.equal(isImageFile('notes/slides.pptx'), false)
  const imgPick = { path: 'board.png', file: async () => new File([new Uint8Array([1, 2, 3])], 'board.png', { type: 'image/png' }) }

  const skipped = await readDocuments([imgPick], [], () => {}, () => false)
  assert.equal(skipped.docs.length, 0)
  assert.equal(skipped.skippedImages, 1)

  const recognized = await readDocuments([imgPick], [], () => {}, () => false, {
    ocrImage: async () => '1. 栈的特点是后进先出。\n答案：正确',
  })
  assert.equal(recognized.skippedImages, 0)
  assert.equal(recognized.docs.length, 1)
  assert.match(recognized.docs[0].pages[0].text, /后进先出/)
})
