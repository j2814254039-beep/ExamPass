import assert from 'node:assert/strict'
import test from 'node:test'
import CFB from 'cfb'
import { zlibSync } from 'fflate'
import { equationTex } from '../src/features/import/equation.ts'
import { styledPptText } from '../src/features/import/pptText.ts'
import { pptEquations, drawingText } from '../src/features/import/pptEquations.ts'
import { validate } from '../src/core/quiz.ts'

const ascii = (c) => [2, 131, c.charCodeAt(0), 0]
const slot = (...args) => [1, ...args.flat(), 0]
const v3 = (...args) => Uint8Array.from([3, 1, 1, 3, 0, 10, ...slot(...args), 0])
const fraction = v3([3, 14, 0, 0], slot(ascii('y')), slot([3, 13, 0, 0], slot(ascii('x')), [17, 0]), [0])

test('MTEF 3 fractions and roots and MTEF 5 definite integrals use structural slots', () => {
  assert.equal(equationTex(fraction), '\\frac{y}{\\sqrt{x}}')
  const variable = (c) => [1, 0, 2, 0, 131, c.charCodeAt(0), 0, 0]
  const definite = Uint8Array.from([
    5,
    1,
    0,
    6,
    0,
    0,
    0,
    10,
    1,
    0,
    3,
    0,
    15,
    49,
    0,
    ...variable('t'),
    ...variable('0'),
    ...variable('x'),
    0,
    0,
    0,
  ])
  assert.equal(equationTex(definite), '\\int_{0}^{x} t')
  assert.throws(() => equationTex(fraction.subarray(0, 13)))
  assert.throws(() => equationTex(v3([3, 99, 0, 0, 0])))
})

test('baseline shifts preserve powers and leave malformed styles alone', () => {
  const style = Uint8Array.of(
    4,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    1,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    2,
    0,
    0,
    0,
    0,
    0,
    8,
    0,
    30,
    0,
    1,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
  )
  assert.equal(styledPptText('ex ', style), '\\(e^{x}\\) ')
  assert.equal(styledPptText('ex ', style.slice(0, 15)), 'ex ')
})

test('an embedded OLE equation is resolved by its reference and rejoined in visual order', () => {
  const file = CFB.utils.cfb_new()
  const stream = Buffer.alloc(28 + fraction.length)
  stream.writeUInt16LE(28)
  stream.writeUInt32LE(fraction.length, 8)
  stream.set(fraction, 28)
  CFB.utils.cfb_add(file, 'Equation Native', stream)
  const bytes = CFB.write(file, { type: 'buffer' })
  const packed = zlibSync(bytes)
  const data = Buffer.alloc(100 + packed.length)
  data.writeUInt32LE(7, 8)
  data.writeUInt32LE(42, 16)
  data.writeUInt32LE(7, 24)
  data.writeUInt32LE(bytes.length, 96)
  data.set(packed, 100)
  const node = (type, ...items) => ({ type, items })
  const children = (n) => n.items
  const doc = node(1000, node(1033, node(4044, { type: 4035, start: 0, end: 24 })))
  const ref = { type: 3009, start: 24, end: 28 }
  const storage = (id) => {
    assert.equal(id, 42)
    return { type: 4113, instance: 1, start: 96, end: data.length }
  }
  const resolve = pptEquations(doc, data, children, storage)
  const shape = (start, x, part) => {
    data.writeInt16LE(x, start + 2)
    data.writeInt16LE(100, start + 6)
    return node(0xf004, { type: 0xf010, start, end: start + 8 }, part)
  }
  const text = (value) => node(0xf00d, { type: 4000, value })
  const slide = node(
    1006,
    node(
      1036,
      node(
        0xf002,
        node(
          0xf003,
          shape(32, 250, text('的值')),
          shape(40, 10, text('求')),
          shape(48, 100, node(0xf011, ref)),
        ),
      ),
    ),
  )
  assert.deepEqual(
    drawingText(slide, new DataView(data.buffer), children, (item) => item.value, resolve),
    ['求 \\(\\frac{y}{\\sqrt{x}}\\) 的值'],
  )
  data.writeUInt32LE(0xffffffff, 96)
  assert.match(pptEquations(doc, data, children, storage)(ref), /未识别/)
})

test('incomplete equation stems go to review even if they occur verbatim in a slide', () => {
  const intro = '求连续可导函数 f(x) 使其满足下列方程：'
  const stem = intro + '\\(f(x)=x\\)'
  const q = {
    type: 'short_answer',
    stem,
    source: { kind: 'original', refs: ['P1'] },
    options: [],
    answer: { origin: 'missing', refs: [], values: [] },
    rubric: null,
  }
  const result = validate({ questions: [q, { ...q, stem: intro }], review: [], notice: '' }, [
    { id: 'P1', text: stem, label: '第 1 页' },
  ])
  assert.equal(result.questions.length, 1)
  assert.match(result.review[0].reason, /方程不完整/)
})
