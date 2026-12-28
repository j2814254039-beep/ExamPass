import CFB from 'cfb'
import { unzlibSync } from 'fflate'
import { equationTex } from './equation.ts'

export type PptRecord = { type: number; instance: number; start: number; end: number }
type Children = (parent: PptRecord) => Iterable<PptRecord>

const unreadable = '【公式未识别，请核对原页】'

// Match ExObjRefAtom → ExOleObjAtom → persisted ExOleObjStg. Only open equation
// streams, on demand. A bad object must not discard the rest of the presentation.
export function pptEquations(
  doc: PptRecord,
  data: Uint8Array,
  children: Children,
  storage: (id: number) => PptRecord,
) {
  const view = new DataView(data.buffer, data.byteOffset, data.length)
  const refs = new Map<number, number>()
  const cache = new Map<number, string>()
  let budget = 32 * 1024 * 1024
  for (const list of children(doc)) {
    if (list.type !== 1033) continue
    for (const object of children(list)) {
      if (object.type !== 4044) continue
      const atoms = Array.from(children(object))
      const ole = atoms.find((a) => a.type === 4035)
      const program = atoms.find((a) => a.type === 4026 && a.instance === 2)
      if (!ole || ole.end - ole.start < 20) continue
      if (
        program &&
        !/equation|mathtype|dsmt/i.test(
          new TextDecoder('utf-16le').decode(data.subarray(program.start, program.end)),
        )
      )
        continue
      refs.set(view.getUint32(ole.start + 8, true), view.getUint32(ole.start + 16, true))
    }
  }
  return (ref: PptRecord) => {
    if (ref.end - ref.start < 4) return ''
    const id = refs.get(view.getUint32(ref.start, true))
    if (id === undefined) return ''
    if (cache.has(id)) return cache.get(id)!
    let result = unreadable
    try {
      const { type, start, end, instance } = storage(id)
      if (type !== 4113 || instance > 1) throw Error()
      const size = instance ? view.getUint32(start, true) : end - start
      if (size < 512 || size > 1024 * 1024 || size > budget) throw Error()
      budget -= size
      const bytes = instance
        ? unzlibSync(data.subarray(start + 4, end), { out: new Uint8Array(size) })
        : data.subarray(start, end)
      if (bytes.length !== size || bytes[0] !== 0xd0 || bytes[1] !== 0xcf) throw Error()
      const raw = CFB.find(CFB.parse(bytes), '/Equation Native')?.content
      if (!raw || raw.length < 28 || raw.length > 131072) throw Error()
      const stream = Uint8Array.from(raw)
      const header = new DataView(stream.buffer)
      const offset = header.getUint16(0, true),
        length = header.getUint32(8, true)
      if (offset < 28 || offset + length > stream.length) throw Error()
      const tex = equationTex(stream.subarray(offset, offset + length))
      result = tex ? '\\(' + tex + '\\)' : ''
    } catch {
      // Keep an explicit review marker instead of an apparently complete exercise.
    }
    cache.set(id, result)
    return result
  }
}

type Box = { x: number; y: number; h: number; text: string }

// In old PowerPoint files the drawing order follows layering and animations.
// Use the slide coordinates to put a separate equation back between its text boxes.
export function drawingText(
  slide: PptRecord,
  view: DataView,
  children: Children,
  text: (a: PptRecord, style?: PptRecord) => string,
  equation: (a: PptRecord) => string,
) {
  const boxes: Box[] = []
  let hasMath = false
  // Grouped shapes use an internal coordinate space. Map child anchors to their parent slide.
  type Transform = { x: number; y: number; sx: number; sy: number }
  function walk(parent: PptRecord, depth: number, space: Transform) {
    if (depth > 64) throw Error('Invalid group nesting')
    for (const child of children(parent)) {
      if ([1036, 0xf002, 0xf003].includes(child.type)) {
        walk(child, depth + 1, space)
        continue
      }
      if (child.type !== 0xf004) continue
      const box: Box = { x: 0, y: 0, h: 0, text: '' }
      let bounds: number[] | undefined
      let w = 0
      for (const part of children(child)) {
        const { type, start, end } = part
        if (type === 0xf010 && end - start === 8) {
          const top = view.getInt16(start, true)
          box.x = view.getInt16(start + 2, true)
          w = view.getInt16(start + 4, true) - box.x
          box.h = view.getInt16(start + 6, true) - top
          box.y = top
        } else if ((type === 0xf00f || type === 0xf009) && end - start === 16) {
          const rect = [0, 4, 8, 12].map((i) => view.getInt32(start + i, true))
          const [l, t, r, b] = rect
          if (type === 0xf009) bounds = rect
          else {
            box.x = space.x + space.sx * l
            box.y = space.y + space.sy * t
            w = space.sx * (r - l)
            box.h = space.sy * (b - t)
          }
        } else if (type === 0xf011) {
          for (const ref of children(part)) {
            if (ref.type !== 3009) continue
            const value = equation(ref)
            if (value) {
              hasMath = true
              box.text += value
            }
          }
        } else if (type === 0xf00d) {
          const atoms = Array.from(children(part))
          for (const [i, atom] of atoms.entries()) {
            if (atom.type !== 4000 && atom.type !== 4008) continue
            const style = atoms[i + 1]
            const value = text(atom, style?.type === 4001 ? style : undefined)
            if (value) box.text += (box.text ? '\n' : '') + value
          }
        }
      }
      if (bounds && w && box.h) {
        const [l, t, r, b] = bounds
        if (r !== l && b !== t) {
          const sx = w / (r - l),
            sy = box.h / (b - t)
          space = { x: box.x - l * sx, y: box.y - t * sy, sx, sy }
        }
      }
      box.y += box.h / 2
      if (box.text) boxes.push(box)
    }
  }
  walk(slide, 0, { x: 0, y: 0, sx: 1, sy: 1 })
  if (!hasMath) return boxes.map((b) => b.text)
  const rows: Box[][] = []
  for (const box of boxes.sort((a, b) => a.y - b.y)) {
    const row = rows.at(-1)
    if (row && box.y - row[0].y < 0.48 * Math.min(row[0].h, box.h)) row.push(box)
    else rows.push([box])
  }
  return rows.map((row) =>
    row
      .sort((a, b) => a.x - b.x)
      .map((b) => b.text)
      .join(' '),
  )
}
