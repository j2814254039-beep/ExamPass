import type { Page } from '../../type/quiz.ts'
import { unzipSync, strFromU8 } from 'fflate'
import { prepareOfficeMath, officeText } from './officeMath.ts'
import { embeddedEquation } from './embeddedEquation.ts'
import { unreadable } from '../../shared/formula.ts'
import { textCut } from './cut.ts'
import { pptSlides } from './ppt.ts'

// Split on the next exercise, keeping its options, solution and explanation together.
export function sections(text: string): string[] {
  const blocks = text
    .replace(/\r\n?/g, '\n')
    .split(
      /\n(?=[ \t]*(?:(?![^\n]*\t)\d+(?:[、)）]|[.．](?!\d))\s*|题目[：:]|Question\s+\d+\s*$|Match\b[^\n]*\nColumn A\t))/im,
    )
  const pieces: string[] = []
  for (let block of blocks) {
    while (block.length > 18000) {
      const boundary = block.lastIndexOf('\n', 18000)
      const end = textCut(block, boundary > 9000 ? boundary : 18000)
      pieces.push(block.slice(0, end))
      block = block.slice(end)
    }
    if (block.trim()) pieces.push(block.trim())
  }
  return pieces
}

function page(text: string, n: number, label = `第 ${n} 页`): Page {
  return { id: 'P' + n, label, text: text.trim() }
}

export function textPages(text: string) {
  return text
    .replace(/\r\n?/g, '\n')
    .split(/\f|\n---+\n/)
    .flatMap((s) => (s.length > 18000 ? sections(s) : [s]))
    .map((s, i) => page(s, i + 1, `第 ${i + 1} 段`))
}

type PdfTextInput = {
  str?: unknown
  dir?: unknown
  transform?: unknown
  width?: unknown
  height?: unknown
  hasEOL?: unknown
}

type PdfTextRun = { text: string; x: number; y: number; width: number; height: number }

const PDF_SPACE_MIN_EM = 0.24

const PDF_SPACE_MAX_EM = 1.5

const CJK_EDGE = /[\p{Script=Han}\u3000-\u303F\uFE00-\uFE0F\uFF00-\uFFEF]/u

function pdfTextPosition(item: PdfTextInput) {
  if (item.dir !== undefined && item.dir !== 'ltr') return null
  if (!Array.isArray(item.transform) || item.transform.length < 6) return null
  const transform = item.transform
  if (transform.slice(0, 6).some((value) => typeof value !== 'number' || !Number.isFinite(value))) return null
  const [a, b, c, d, e, f] = transform as number[]
  const width = item.width
  if (typeof width !== 'number' || !Number.isFinite(width) || width <= 0) return null
  const scale = Math.hypot(a, b)
  if (!(scale > 0) || a <= 0 || Math.abs(b) > scale * 0.01) return null
  const height =
    typeof item.height === 'number' && Number.isFinite(item.height) && item.height > 0
      ? item.height
      : Math.hypot(c, d)
  if (!(height > 0) || !Number.isFinite(height)) return null
  return { x: e, y: f, width, height }
}

function pdfNeedsSpace(prev: PdfTextRun, next: PdfTextRun) {
  const leftTail = prev.text.codePointAt(prev.text.length - 1) ?? 0
  const left =
    leftTail >= 0xdc00 && leftTail <= 0xdfff && prev.text.length > 1
      ? prev.text.slice(-2)
      : prev.text.slice(-1)
  const right = String.fromCodePoint(next.text.codePointAt(0) ?? 0)
  if (!left || !right || /\s/.test(left) || /\s/.test(right) || CJK_EDGE.test(left) || CJK_EDGE.test(right))
    return false
  const reference = Math.min(prev.height, next.height)
  if (Math.abs(next.y - prev.y) > reference * 0.25) return false
  if (Math.max(prev.height, next.height) > reference * 2) return false
  const gap = next.x - (prev.x + prev.width)
  return gap >= reference * PDF_SPACE_MIN_EM && gap <= reference * PDF_SPACE_MAX_EM
}

// PDF.js can split words across text items without emitting a space. Restore
// only clear, word-sized horizontal gaps; keep run text, newlines, CJK and
// tightly set text unchanged.
export function pdfText(items: readonly unknown[]) {
  let text = ''
  let prev: PdfTextRun | null = null
  for (const raw of items) {
    if (!raw || typeof raw !== 'object') continue
    const item = raw as PdfTextInput
    if (typeof item.str !== 'string') continue
    const position = pdfTextPosition(item)
    const next = position && item.str ? { ...position, text: item.str } : null
    if (prev && next && pdfNeedsSpace(prev, next)) text += ' '
    text += item.str
    if (item.hasEOL) {
      text += '\n'
      prev = null
    } else if (item.str.length > 0) {
      prev = next
    }
  }
  return text
}

async function pdfPages(bytes: Uint8Array) {
  const pdf = await import('pdfjs-dist/legacy/build/pdf.mjs')
  // Bundle the PDF worker and CMaps inside the app, including in file:// previews.
  // @ts-expect-error PDF.js ships no worker type declaration
  globalThis.pdfjsWorker = await import('pdfjs-dist/legacy/build/pdf.worker.mjs')
  const { default: maps } = await import('local:cmaps')
  class LocalCMaps {
    async fetch({ name }: { name: string }) {
      if (!Object.hasOwn(maps, name)) throw Error('未知的 PDF 字符映射')
      const cMapData = Uint8Array.from(atob(maps[name]), (c) => c.charCodeAt(0))
      return { cMapData, isCompressed: true }
    }
  }
  const task = pdf.getDocument({
    data: bytes,
    isEvalSupported: false,
    useWorkerFetch: false,
    useWasm: false,
    disableFontFace: true,
    CMapReaderFactory: LocalCMaps,
  })
  const pages: Page[] = []
  try {
    const doc = await task.promise
    if (doc.numPages > 500) throw Error('请先将 PDF 拆分至 500 页以内。')
    for (let i = 1; i <= doc.numPages; i++) {
      const p = await doc.getPage(i)
      const content = await p.getTextContent()
      pages.push(page(pdfText(content.items), i))
      p.cleanup()
    }
    return pages
  } finally {
    await task.destroy()
  }
}

function officePages(bytes: Uint8Array, word: boolean) {
  let size = 0
  const files = unzipSync(bytes, {
    filter: (f) => {
      if (
        word
          ? !['word/document.xml', 'word/numbering.xml', 'word/_rels/document.xml.rels'].includes(f.name)
          : !/^ppt\/(?:slides\/slide\d+\.xml|slides\/_rels\/slide\d+\.xml\.rels|presentation\.xml|_rels\/presentation\.xml\.rels)$/.test(
              f.name,
            )
      )
        return false
      size += f.originalSize
      if (size > 24 * 1024 * 1024) throw Error('文档解压后过大，请拆分文件。')
      return true
    },
  })
  function parse(path: string) {
    const xml = new DOMParser().parseFromString(strFromU8(files[path]), 'application/xml')
    if (xml.querySelector('parsererror')) throw Error('课件格式损坏，请重新导出。')
    return xml
  }
  const decoded = new Map<string, string>()
  let embeddings: ReturnType<typeof unzipSync> | undefined
  function content(path: string) {
    const doc = parse(path)
    const relPath = path.replace(/([^/]+)$/, '_rels/$1.rels')
    let links: Map<string, string> | undefined
    prepareOfficeMath(doc, (id) => {
      if (!id || !files[relPath]) return unreadable
      if (!links) {
        links = new Map()
        for (const rel of parse(relPath).getElementsByTagNameNS('*', 'Relationship')) {
          if (rel.getAttribute('TargetMode') === 'External') continue
          const target = rel.getAttribute('Target') || ''
          const file = target.match(/^(?:\.\.\/|\.\/|\/(?:word|ppt)\/)?embeddings\/([^/]+\.bin)$/i)?.[1]
          if (file) links.set(rel.getAttribute('Id') || '', (word ? 'word' : 'ppt') + '/embeddings/' + file)
        }
      }
      const file = links.get(id)
      if (!file) return unreadable
      if (!decoded.has(file)) {
        embeddings ??= unzipSync(bytes, {
          filter: (f) => {
            if (
              !/^(?:word|ppt)\/embeddings\/[^/]+\.bin$/i.test(f.name) ||
              f.originalSize > 1024 * 1024 ||
              size + f.originalSize > 32 * 1024 * 1024
            )
              return false
            size += f.originalSize
            return true
          },
        })
        decoded.set(file, embeddings[file] ? embeddedEquation(embeddings[file]) : unreadable)
      }
      return decoded.get(file)!
    })
    return doc
  }
  let paths = Object.keys(files)
    .filter((f) => /^ppt\/slides\/slide\d+\.xml$/.test(f))
    .sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))
  if (!word && files['ppt/presentation.xml'] && files['ppt/_rels/presentation.xml.rels']) {
    const rels = new Map(
      Array.from(
        parse('ppt/_rels/presentation.xml.rels').getElementsByTagNameNS('*', 'Relationship'),
        (r) => [r.getAttribute('Id'), (r.getAttribute('Target') || '').replace(/^\/ppt\//, '')],
      ),
    )
    const ids = parse('ppt/presentation.xml').getElementsByTagNameNS('*', 'sldId')
    paths = Array.from(
      ids,
      (s) =>
        'ppt/' +
        rels.get(
          s.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id') ??
            s.getAttribute('r:id'),
        ),
    )
    if (paths.some((f) => !files[f])) throw Error('课件的页面索引异常，请重新导出。')
  }
  // DOCX list numbers are stored as paragraph properties, not w:t text.
  // Restore only explicitly defined single-level decimal lists, including
  // independent list instances and restart overrides. Never invent numbers
  // for bullets, unknown numbering formats or nested headings.
  const wordNs = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
  const val = (node: Element | undefined, name = 'val') => node?.getAttributeNS(wordNs, name) ?? ''
  const child = (node: Element | undefined, name: string) =>
    Array.from(node?.children ?? []).find((e) => e.localName === name)
  const listSpecs = new Map<string, { start: number; pattern: string }>()
  const counters = new Map<string, number>()
  if (word && files['word/numbering.xml']) {
    const numbering = parse('word/numbering.xml')
    const abstracts = new Map(
      Array.from(numbering.getElementsByTagNameNS(wordNs, 'abstractNum'), (n) => [
        val(n, 'abstractNumId'),
        n,
      ]),
    )
    for (const num of Array.from(numbering.getElementsByTagNameNS(wordNs, 'num'))) {
      const id = val(num, 'numId')
      const base = abstracts.get(val(child(num, 'abstractNumId')))
      const level = Array.from(base?.children ?? []).find(
        (l) => l.localName === 'lvl' && val(l, 'ilvl') === '0',
      )
      const override = Array.from(num.children).find(
        (l) => l.localName === 'lvlOverride' && val(l, 'ilvl') === '0',
      )
      const spec = child(override, 'lvl') ?? level
      const pattern = val(child(spec, 'lvlText'))
      const rawStart = val(child(override, 'startOverride')) || val(child(spec, 'start')) || '1'
      const start = Number(rawStart)
      if (
        id &&
        val(child(spec, 'numFmt')) === 'decimal' &&
        /^%1[.、．)]$/.test(pattern) &&
        Number.isSafeInteger(start) &&
        start >= 0
      )
        listSpecs.set(id, { start, pattern })
    }
  }
  function paragraph(p: Element) {
    const text = officeText(p)
    if (!word) return text
    const props = child(child(p, 'pPr'), 'numPr')
    const id = val(child(props, 'numId'))
    const level = val(child(props, 'ilvl')) || '0'
    const spec = level === '0' ? listSpecs.get(id) : undefined
    if (!spec) return text
    const number = counters.get(id) ?? spec.start
    counters.set(id, number + 1)
    return text ? spec.pattern.replace('%1', String(number)) + ' ' + text : text
  }
  if (word) {
    const xml = content('word/document.xml')
    const body = xml.getElementsByTagNameNS('*', 'body')[0] || xml.documentElement
    const lines: string[] = []
    for (const node of body.children) {
      if (node.localName === 'tbl') {
        for (const row of node.getElementsByTagNameNS('*', 'tr')) {
          lines.push(
            Array.from(row.getElementsByTagNameNS('*', 'tc'), (cell) =>
              Array.from(cell.getElementsByTagNameNS('*', 'p'), paragraph).join(' '),
            ).join('\t'),
          )
        }
      } else if (node.localName === 'p') lines.push(paragraph(node))
      else lines.push(...Array.from(node.getElementsByTagNameNS('*', 'p'), paragraph))
    }
    const parts = sections(lines.filter(Boolean).join('\n'))
    return parts.map((s, i) => page(s, i + 1, parts.length === 1 ? '文档正文' : `第 ${i + 1} 段`))
  }
  return paths.map((path, i) => {
    const xml = content(path)
    const text = Array.from(xml.getElementsByTagNameNS('*', 'p'), paragraph).join('\n')
    return page(text, i + 1)
  })
}

// File.text() silently substitutes U+FFFD for non-UTF-8 files.
async function plainText(file: File) {
  const bytes = new Uint8Array(await file.arrayBuffer())
  const bom = (bytes[0] << 8) | bytes[1]
  const encoding = bom === 0xfffe ? 'utf-16le' : bom === 0xfeff ? 'utf-16be' : 'utf-8'
  try {
    return new TextDecoder(encoding, { fatal: true }).decode(bytes)
  } catch {
    throw Error('文件编码无法识别，请另存为 UTF-8 文本后重新导入。')
  }
}

export async function readFile(file: File) {
  if (file.size > 40 * 1024 * 1024) throw Error('请将文件拆分至 40 MB 以内。')
  const extension = file.name.toLowerCase().split('.').pop()
  let pages: Page[]
  if (extension === 'pdf') pages = await pdfPages(new Uint8Array(await file.arrayBuffer()))
  else if (extension === 'ppt')
    pages = pptSlides(new Uint8Array(await file.arrayBuffer())).map((text, i) => page(text, i + 1))
  else if (extension === 'docx' || extension === 'pptx')
    pages = officePages(new Uint8Array(await file.arrayBuffer()), extension === 'docx')
  else if (extension === 'txt' || extension === 'md') pages = textPages(await plainText(file))
  else throw Error('请选择 PPT、PPTX、PDF、DOCX、TXT 或 Markdown 文件。')
  if ((extension === 'ppt' || extension === 'pptx') && !pages.some((p) => p.text))
    throw Error('幻灯片中没有可提取的文字。纯图片课件请导出为图片，开启图片识别后导入。')
  if (!pages.some((p) => p.text))
    throw Error('没有提取到文字。扫描件和图片暂不支持，请先识别文字或直接粘贴。')
  return pages
}
