import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile, textPages } from '../src/files.ts'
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
