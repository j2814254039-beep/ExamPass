import { test } from 'node:test'
import assert from 'node:assert/strict'
import { pdfText } from '../src/features/import/files.ts'

function run(str, x, width, options = {}) {
  const { y = 100, height = 10, dir = 'ltr', eol = false } = options
  return {
    str,
    dir,
    transform: [height, 0, 0, height, x, y],
    width,
    height,
    hasEOL: eol,
  }
}

test('PDF text restores spaces for clear word and option gaps', () => {
  const items = [
    run('PDF', 10, 18),
    run('words', 32, 27),
    run('stick', 64, 23, { eol: true }),
    run('A.', 10, 10, { y: 80 }),
    { type: 'beginMarkedContent' },
    run('Option', 24, 40, { y: 80 }),
  ]
  const snapshot = structuredClone(items)
  assert.equal(pdfText(items), 'PDF words stick\nA. Option')
  assert.deepEqual(items, snapshot)
})

test('PDF text preserves existing whitespace, tabs and newlines', () => {
  assert.equal(pdfText([run('One ', 0, 25), run('two', 30, 20), run('  three', 52, 40)]), 'One two  three')
  assert.equal(pdfText([run('a\tb  c\n', 0, 40)]), 'a\tb  c\n')
  assert.equal(pdfText([run('line', 0, 20, { eol: true }), run('next', 30, 20)]), 'line\nnext')
})

test('PDF text keeps CJK boundaries joined instead of guessing spaces', () => {
  assert.equal(
    pdfText([
      run('栈的', 0, 18),
      run('特点', 20.6, 18, { eol: true }),
      run('答案：', 0, 25),
      run('A', 28, 5),
    ]),
    '栈的特点\n答案：A',
  )
})

test('PDF text keeps tightly set code and sub-space gaps unchanged', () => {
  assert.equal(
    pdfText([
      run('x', 0, 5),
      run('=', 5, 6),
      run('foo', 11, 15),
      run('(', 26, 3),
      run('1', 29, 5),
      run(')', 34, 3),
    ]),
    'x=foo(1)',
  )
  assert.equal(pdfText([run('re', 0, 8), run('turn', 8.5, 15)]), 'return')
})

test('PDF text skips oversized gaps, changed baselines, RTL and vertical runs', () => {
  assert.equal(pdfText([run('Left', 0, 20), run('Right', 40, 25)]), 'LeftRight')
  assert.equal(pdfText([run('top', 0, 18, { y: 100 }), run('bottom', 22, 30, { y: 88 })]), 'topbottom')
  assert.equal(pdfText([run('A', 0, 7, { dir: 'rtl' }), run('B', 11, 7)]), 'AB')
  assert.equal(
    pdfText([
      { str: 'V', dir: 'ltr', transform: [0, 10, -10, 0, 20, 100], width: 7, height: 10, hasEOL: false },
      run('H', 30, 7, { y: 100 }),
    ]),
    'VH',
  )
})
