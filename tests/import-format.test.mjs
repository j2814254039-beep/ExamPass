import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile, sections } from '../src/features/import/files.ts'
import { localExtract } from '../src/features/import/localExtract.ts'
import { textCut } from '../src/features/import/cut.ts'
import { markdownParts } from '../src/shared/markdown.ts'
import { recognizeImageToText } from '../src/api/images.ts'
import { saveKey, setAiConfig } from '../src/api/config.ts'
import { validate } from '../src/core/quiz.ts'

test('decimal lines and decimal answers are not new question numbers', () => {
  const text = '1. 已知\n3.14 是 π 的近似值，请填 ____\n2）另一题 ____\n参考答案\n1. 3.14 2. 2.71'
  assert.equal(sections(text.split('参考答案')[0]).length, 2)
  const { questions } = localExtract([{ text, id: 'P1', label: '第1页' }])
  assert.equal(questions.length, 2)
  assert.match(questions[0].stem, /3\.14/)
  assert.deepEqual(
    questions.map((q) => q.answer.values[0]),
    ['3.14', '2.71'],
  )
  for (const field of ['answer', 'left', 'options']) {
    const q = structuredClone(questions[0])
    if (field === 'answer') q.answer.values = ['【公式未识别，请核对原页】']
    else q[field] = [{ id: 'A', text: '\ufffd' }]
    const checked = validate({ questions: [q], review: [], notice: '' }, [{ text, id: 'P1' }])
    assert.match(checked.review[0].reason, /公式或乱码/)
  }
})
test('UTF-16 text keeps symbols, unreadable bytes are reported', async () => {
  const pages = await readFile(new File([Buffer.from('\uFEFF根号 √π', 'utf16le')], 'a.txt'))
  assert.equal(pages[0].text, '根号 √π')
  await assert.rejects(readFile(new File([Uint8Array.of(0xc3, 0x28)], 'bad.md')), /编码/)
})
test('absolute value bars do not split a formula into table columns', () => {
  const text = '| 式子 | 结果 |\n|---|---|\n| $|x|$ | \\(P(A|B)\\) |'
  const cells = markdownParts(text)[0].rows[1]
  assert.equal(cells.length, 2)
  assert.ok(cells.every((c) => c.children[0].kind === 'formula'))
  assert.deepEqual(
    cells.map((c) => text.slice(c.start, c.end)),
    ['$|x|$', '\\(P(A|B)\\)'],
  )
})
test('cuts keep a bounded formula and unicode pairs intact', () => {
  const eq = '\\(\\frac{1}{x}\\)'
  assert.equal(textCut('0'.repeat(89) + eq, 96), 89)
  assert.equal(textCut('aa🐱x', 3), 2)
  assert.equal(sections('x'.repeat(17998) + eq)[1], eq)
})
test('an incomplete OCR response never becomes a successful import', async (t) => {
  setAiConfig()
  await saveKey('test-token')
  t.after(async () => {
    await saveKey('')
    setAiConfig()
  })
  let finish_reason = 'length'
  t.mock.method(globalThis, 'fetch', async (_, init) => {
    assert.match(JSON.parse(init.body).messages[0].content, /积分上下限/)
    return Response.json({ choices: [{ finish_reason, message: { content: '截断内容' } }] })
  })
  for (const reason of ['length', 'max_tokens', 'content_filter']) {
    finish_reason = reason
    await assert.rejects(recognizeImageToText('data:,', 'test.png'), /截断|未正常完成/)
  }
  finish_reason = 'stop'
  assert.equal(await recognizeImageToText('data:,', 'test.png'), '截断内容')
})
