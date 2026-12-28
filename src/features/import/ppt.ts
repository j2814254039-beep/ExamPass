import CFB from 'cfb'

// [MS-PPT] PowerPoint 97–2003. All offsets below refer to the PowerPoint Document stream.
type RecordRange = { type: number; instance: number; start: number; end: number }

const invalid = '无法读取旧版 PPT。请检查文件是否损坏，或另存为 PPTX 后重试。'
const encrypted = '此 PPT 已加密，请移除密码后重新导入。'
const signature = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]
const unicode = new TextDecoder('utf-16le')

function streams(bytes: Uint8Array) {
  if (bytes.length < 512 || !signature.every((byte, i) => bytes[i] === byte)) throw Error(invalid)
  const file = CFB.parse(bytes)
  const stream = (path: string) => {
    const data = CFB.find(file, '/' + path)?.content
    if (!data) throw Error(invalid)
    return data instanceof Uint8Array ? data : Uint8Array.from(data)
  }
  const current = stream('Current User')
  const user = new DataView(current.buffer, current.byteOffset, current.length)
  if (user.getUint32(12, true) === 0xf3d1c4df) throw Error(encrypted)
  return { document: stream('PowerPoint Document'), edit: user.getUint32(16, true) }
}

export function pptSlides(bytes: Uint8Array): string[] {
  try {
    const { document, edit } = streams(bytes)
    return readSlides(document, edit)
  } catch (error) {
    if (error instanceof Error && error.message === encrypted) throw error
    throw Error(invalid)
  }
}

function readSlides(data: Uint8Array, latest: number) {
  const view = new DataView(data.buffer, data.byteOffset, data.length)
  const uint = (offset: number) => view.getUint32(offset, true)
  function record(offset: number | undefined, limit = data.length): RecordRange {
    if (offset === undefined || offset + 8 > limit) throw Error(invalid)
    const start = offset + 8
    const end = start + uint(offset + 4)
    if (end > limit) throw Error(invalid)
    return {
      start,
      end,
      type: view.getUint16(offset + 2, true),
      instance: view.getUint16(offset, true) >>> 4,
    }
  }

  function* children(parent: RecordRange) {
    let pos = parent.start
    while (pos < parent.end) {
      const child = record(pos, parent.end)
      yield child
      pos = child.end
    }
  }

  // Fast saves append changes. Resolve IDs newest first so stale slides never reappear.
  const offsets = new Map<number, number>()
  let docId = 0
  for (let pos = latest; pos !== 0;) {
    const edit = record(pos)
    if (edit.type !== 4085 || edit.end - edit.start < 28) throw Error(invalid)
    if (pos === latest) docId = uint(edit.start + 16)
    const previous = uint(edit.start + 8)
    if (previous >= pos) throw Error(invalid)
    const directory = record(uint(edit.start + 12), pos)
    if (directory.type !== 6002 && directory.type !== 6001) throw Error(invalid)
    for (let i = directory.start; i < directory.end;) {
      const entry = uint(i)
      const first = entry & 0xfffff
      const count = entry >>> 20
      i += 4
      if (!count || i + count * 4 > directory.end) throw Error(invalid)
      for (let id = first; id < first + count; id++, i += 4) {
        if (!offsets.has(id)) offsets.set(id, uint(i))
      }
    }
    pos = previous
  }

  function text(atom: RecordRange) {
    const bytes = data.subarray(atom.start, atom.end)
    // TextBytesAtom stores the low byte of each UTF-16 character.
    let value = ''
    if (atom.type === 4000) value = unicode.decode(bytes)
    else if (atom.type === 4008) {
      for (let i = 0; i < bytes.length; i += 8192)
        value += String.fromCharCode(...bytes.subarray(i, i + 8192))
    }
    return value
      .replace(/\r\n?|\v/g, '\n')
      .replace(/\0/g, '')
      .trim()
  }

  // Walk only the drawing, groups, shapes and client text boxes, never embedded objects.
  function drawing(parent: RecordRange, lines: string[], depth = 0) {
    if (depth > 64) throw Error(invalid)
    for (const child of children(parent)) {
      if ([1036, 0xf002, 0xf003, 0xf004, 0xf00d].includes(child.type)) drawing(child, lines, depth + 1)
      else if (parent.type === 0xf00d) {
        const value = text(child)
        if (value) lines.push(value)
      }
    }
  }

  const doc = record(offsets.get(docId))
  if (doc.type !== 1000) throw Error(invalid)
  // SlideListWithText instance 0 is in presentation order. 1 and 2 are masters and notes.
  const slides: string[] = []
  const seen = new Set<number>()
  for (const list of children(doc)) {
    if (list.type !== 4080 || list.instance !== 0) continue
    let slide: RecordRange | undefined
    let lines: string[] = []
    function finish() {
      if (!slide) return
      drawing(slide, lines)
      slides.push(lines.join('\n'))
    }
    for (const atom of children(list)) {
      if (atom.type === 1011) {
        finish()
        if (atom.end - atom.start < 4) throw Error(invalid)
        slide = record(offsets.get(uint(atom.start)))
        if (slide.type !== 1006 || seen.has(slide.start)) throw Error(invalid)
        seen.add(slide.start)
        lines = []
      } else {
        const value = text(atom)
        if (value) lines.push(value)
      }
    }
    finish()
  }
  if (!slides.length) throw Error(invalid)
  return slides
}
