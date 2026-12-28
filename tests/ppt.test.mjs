import assert from 'node:assert/strict'
import test from 'node:test'
import CFB from 'cfb'
import { readFile } from '../src/features/import/files.ts'
import { accept, readDocuments, supported } from '../src/features/import/picker.ts'

function uint(...values) {
  const bytes = Buffer.alloc(values.length * 4)
  values.forEach((value, i) => bytes.writeUInt32LE(value, i * 4))
  return bytes
}

function record(type, payload, instance = 0) {
  const header = uint(instance << 4, payload.length)
  header.writeUInt16LE(type, 2)
  return Buffer.concat([header, payload])
}

// A minimal compound file. Presentation order differs from physical order and
// the first slide has been replaced by a later incremental save.
function fixture({ empty = false, encrypted = false, broken = false } = {}) {
  const persist = (id) => record(1011, uint(id, 0, 0, 255 + id, 0))
  const notes = record(4080, Buffer.concat([persist(4), record(4008, Buffer.from('notes'))]), 2)
  const list = record(
    4080,
    Buffer.concat([
      persist(3),
      persist(4),
      persist(2),
      record(3999, uint(0)),
      record(4008, Buffer.from(empty ? '' : 'Café', 'latin1')),
    ]),
  )
  const doc = record(1000, Buffer.concat([list, notes]))
  const slide = (text) =>
    record(
      1006,
      record(
        1036,
        record(
          0xf002,
          record(0xf003, record(0xf004, record(0xf00d, record(4000, Buffer.from(text, 'utf16le'))))),
        ),
      ),
    )
  const blank = record(1006, Buffer.alloc(0))
  const old = slide('旧稿')
  const first = slide(empty ? '' : '第 1 题\r答案：甲')
  const directory = record(
    6002,
    uint((4 << 20) + 1, 0, doc.length, doc.length + blank.length, doc.length + blank.length + old.length),
  )
  const content = Buffer.concat([doc, blank, old, blank])
  const edit = (prev, dir) => record(4085, uint(0, 0, prev, dir, 1, 5, 0))
  const prev = content.length + directory.length
  const history = Buffer.concat([content, directory, edit(0, content.length)])
  const latest = record(6002, uint((1 << 20) + 3, history.length))
  const dir = history.length + first.length
  const pos = dir + latest.length
  const body = Buffer.concat([history, first, latest, edit(broken ? pos : prev, dir)])
  const user = record(4086, uint(20, encrypted ? 0xf3d1c4df : 0xe391c05f, pos, 0, 0))
  const file = CFB.utils.cfb_new()
  CFB.utils.cfb_add(file, 'Current User', user)
  CFB.utils.cfb_add(file, 'PowerPoint Document', body)
  return new File([CFB.write(file, { type: 'buffer' })], '课件.PPT')
}

test('PPT keeps the current slides in presentation order, including blank pages, without notes', async () => {
  assert.ok(accept.split(',').includes('.ppt'))
  assert.ok(supported('课程/课件.PPT'))
  assert.ok(!supported('课程/~$课件.ppt'))
  const pages = await readFile(fixture())
  assert.deepEqual(
    pages.map((p) => [p.id, p.label, p.text]),
    [
      ['P1', '第 1 页', '第 1 题\n答案：甲'],
      ['P2', '第 2 页', ''],
      ['P3', '第 3 页', 'Café'],
    ],
  )
})

test('PPT reports unreadable files individually and keeps importing the folder', async () => {
  const files = [
    fixture({ encrypted: true }),
    fixture({ empty: true }),
    fixture({ broken: true }),
    new File(['bad'], '错误.ppt'),
    fixture(),
  ]
  const picked = files.map((file, i) => ({ path: '课件/' + i + '.ppt', file: async () => file }))
  const { docs, ignored } = await readDocuments(
    picked,
    [],
    () => {},
    () => false,
  )
  assert.equal(ignored, 0)
  assert.match(docs[0].error, /加密/)
  assert.match(docs[1].error, /图片/)
  assert.match(docs[2].error, /损坏/)
  assert.match(docs[3].error, /损坏/)
  assert.equal(docs[4].pages[2].file, '课件/4.ppt')
})
