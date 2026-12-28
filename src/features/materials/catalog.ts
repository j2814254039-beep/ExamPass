import { compareNatural, type Bank, type MaterialDoc, type Page } from '../../core/quiz.ts'

type Source = Bank | MaterialDoc
export type DocEntry = {
  key: string
  bank?: Bank
  materialId?: string
  annotations?: Source['annotations']
  groupLabel: string
  file: string
  pages: Page[]
}
export type MaterialGroup = {
  id: string
  name: string
  sources: Source[]
  files: DocEntry[]
}

// Compare all extracted pages in order. Paths and page IDs vary between imports.
export function fileContent(pages: Page[]) {
  return JSON.stringify(pages.map((p) => p.text.replace(/\r\n?/g, '\n').trim()).filter(Boolean))
}

function splitFiles(pages: Page[], fallback: string) {
  const files = new Map<string, Page[]>()
  for (const page of pages) {
    const name = page.file || fallback
    if (!files.has(name)) files.set(name, [])
    files.get(name)!.push(page)
  }
  return files
}

export function sourceId(doc: DocEntry) {
  return doc.bank?.id ?? doc.materialId!
}

function filesOf(source: Source, groupLabel: string): DocEntry[] {
  const bank = 'questions' in source ? source : undefined
  const files = splitFiles(source.pages, bank?.file || source.name)
  return [...files]
    .map(([file, pages]) => ({
      key: bank
        ? `bank::${bank.id}::${file}`
        : files.size === 1
          ? 'mat::' + source.id
          : `mat::${source.id}::${file}`,
      bank,
      materialId: bank ? undefined : source.id,
      annotations: source.annotations,
      groupLabel,
      file,
      pages,
    }))
    .sort((a, b) => compareNatural(a.file, b.file))
}

function batchName(docs: MaterialDoc[]) {
  if (docs.length === 1) return docs[0].name
  const first = docs[0].name
  const folder = first.split('/')[0]
  return docs.every((d) => d.name.startsWith(folder + '/'))
    ? folder
    : first + ' 等 ' + docs.length + ' 份资料'
}

export function buildCatalog(
  banks: Bank[],
  materials: MaterialDoc[],
  inUse: (doc: MaterialDoc) => boolean = () => false,
) {
  const groups: MaterialGroup[] = banks.map((bank) => ({
    id: 'bank:' + bank.id,
    name: bank.name,
    sources: [bank],
    files: filesOf(bank, bank.name),
  }))
  const seen = new Set(groups.flatMap((g) => g.files.map((f) => fileContent(f.pages))))
  const batches = new Map<string, MaterialDoc[]>()
  const preserved = new Set<string>()
  let legacyKey = ''
  for (const [index, doc] of materials.entries()) {
    const previous = materials[index - 1]
    // Old direct uploads were prepended in selection order with addedAt = now + i.
    if (!previous || previous.batchId || previous.addedAt + 1 !== doc.addedAt) legacyKey = 'legacy:' + doc.id
    const key = doc.batchId ? 'batch:' + doc.batchId : legacyKey
    if (!batches.has(key)) batches.set(key, [])
    batches.get(key)!.push(doc)
    // Study results own their original page IDs. Reserve their files before
    // considering unannotated copies, regardless of original upload order.
    if (doc.notes?.length || Object.values(doc.annotations ?? {}).some((items) => items.length)) {
      preserved.add(doc.id)
      for (const file of filesOf(doc, doc.name)) seen.add(fileContent(file.pages))
    }
  }
  for (const [id, batch] of batches) {
    const sources = batch.filter((doc) => {
      if (preserved.has(doc.id)) return true
      const keys = [...splitFiles(doc.pages, doc.name).values()].map(fileContent)
      // Keep a combined request intact if any of its files are unique.
      if (keys.length && keys.every((k) => k !== '[]' && seen.has(k)) && !inUse(doc)) return false
      for (const key of keys) seen.add(key)
      return true
    })
    if (!sources.length) continue
    const name = batchName(sources)
    groups.push({ id, name, sources, files: sources.flatMap((doc) => filesOf(doc, name)) })
  }
  return groups
}

// A separate AI organization request needs all selected files. Reuse a matching
// result, but never silently remove a chapter just because another bank cites it.
export function planMaterialImport(
  banks: Bank[],
  materials: MaterialDoc[],
  pages: Page[],
  generate: boolean,
) {
  const selected = new Map<string, Page[]>()
  for (const part of splitFiles(pages, '资料').values()) {
    const content = fileContent(part)
    if (!selected.has(content)) selected.set(content, part)
  }
  const known = new Map<string, DocEntry>()
  for (const group of buildCatalog(banks, materials)) {
    for (const file of group.files) {
      const key = fileContent(file.pages)
      if (!known.has(key)) known.set(key, file)
    }
  }
  if (generate) {
    // Failed or interrupted attempts may be hidden behind a bank copy.
    // Reuse their record on retry rather than allocating a new one.
    const matching = materials.filter((doc) => {
      const keys = new Set([...splitFiles(doc.pages, doc.name).values()].map(fileContent))
      return keys.size === selected.size && [...keys].every((k) => selected.has(k))
    })
    const existing = matching.find((d) => d.notes?.length) ?? matching[0]
    if (existing) return { existing, pages: [] }
  }
  const fresh = [...selected].filter(([key]) => generate || !known.has(key)).flatMap(([, part]) => part)
  const duplicate = fresh.length ? undefined : known.get([...selected.keys()][0])
  return { duplicate, pages: fresh }
}
