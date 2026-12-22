import { strFromU8, unzipSync } from 'fflate'
import type { Page } from './quiz.ts'

function page(text: string, n: number, label = `第 ${n} 页`): Page {
  return { id: 'P' + n, label, text: text.trim() }
}
export function textPages(text: string) {
  return text
    .replace(/\r\n?/g, '\n')
    .split(/\f|\n---+\n/)
    .map((s, i) => page(s, i + 1, `第 ${i + 1} 段`))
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
      pages.push(
        page(
          content.items.map((item) => ('str' in item ? item.str + (item.hasEOL ? '\n' : '') : '')).join(''),
          i,
        ),
      )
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
          ? f.name !== 'word/document.xml'
          : !/^ppt\/(?:slides\/slide\d+\.xml|presentation\.xml|_rels\/presentation\.xml\.rels)$/.test(f.name)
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
  let paths = Object.keys(files)
    .filter((f) => word || f.startsWith('ppt/slides/'))
    .sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))
  if (!word && files['ppt/presentation.xml'] && files['ppt/_rels/presentation.xml.rels']) {
    const rels = new Map(
      Array.from(
        parse('ppt/_rels/presentation.xml.rels').getElementsByTagNameNS('*', 'Relationship'),
        (r) => [r.getAttribute('Id'), (r.getAttribute('Target') || '').replace(/^\/ppt\//, '')],
      ),
    )
    const ids = parse('ppt/presentation.xml').getElementsByTagNameNS('*', 'sldId')
    paths = Array.from(ids, (s) => 'ppt/' + rels.get(s.getAttribute('r:id')))
    if (paths.some((f) => !files[f])) throw Error('课件的页面索引异常，请重新导出。')
  }
  return paths.map((path, i) => {
    const xml = parse(path)
    const text = Array.from(xml.getElementsByTagNameNS('*', 'p'), (p) =>
      Array.from(p.getElementsByTagNameNS('*', 't'), (t) => t.textContent).join(''),
    ).join('\n')
    return page(text, i + 1, word ? '文档正文' : `第 ${i + 1} 页`)
  })
}

export async function readFile(file: File) {
  if (file.size > 40 * 1024 * 1024) throw Error('请将文件拆分至 40 MB 以内。')
  const extension = file.name.toLowerCase().split('.').pop()
  let pages: Page[]
  if (extension === 'pdf') pages = await pdfPages(new Uint8Array(await file.arrayBuffer()))
  else if (extension === 'docx' || extension === 'pptx')
    pages = officePages(new Uint8Array(await file.arrayBuffer()), extension === 'docx')
  else if (extension === 'txt' || extension === 'md') pages = textPages(await file.text())
  else throw Error('请选择 PPTX、PDF、DOCX、TXT 或 Markdown 文件。')
  if (!pages.some((p) => p.text))
    throw Error('没有提取到文字。扫描件和图片暂不支持，请先识别文字或直接粘贴。')
  return pages
}
