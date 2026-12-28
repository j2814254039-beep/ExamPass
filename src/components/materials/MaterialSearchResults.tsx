import { Pagination } from '../common/Pagination.tsx'
import type { MaterialNoteHit, MaterialFileHit, DocEntry } from '../../type/materials.ts'
import { usePage } from '../../hooks/usePage.ts'
import { MarkdownText } from '../common/MarkdownText.tsx'

type MaterialSearchResultsProps = {
  search: string
  query: string
  noteHits: MaterialNoteHit[]
  fileHits: MaterialFileHit[]
  onOpenNote: (bankId: string, section: string) => void
  onOpenFile: (doc: DocEntry, pageId: string) => void
}

export function MaterialSearchResults({
  search,
  query,
  noteHits,
  fileHits,
  onOpenNote,
  onOpenFile,
}: MaterialSearchResultsProps) {
  const files = usePage(fileHits, query)
  const notes = usePage(noteHits, query)

  return (
    <div className="stack">
      {noteHits.length > 0 && (
        <section className="card stack">
          <h3>章节考点资料命中（{noteHits.length} 章）</h3>
          <Pagination control={notes.control} />
          {notes.items.map(({ bank, note }, idx) => (
            <div key={bank.id + note.section + idx} className="q-row stack">
              <div className="between">
                <div className="row">
                  <span className="badge">{bank.name}</span>
                  <strong>
                    <MarkdownText text={note.section} />
                  </strong>
                </div>
                <button className="link" onClick={() => onOpenNote(bank.id, note.section)}>
                  查看本章资料
                </button>
              </div>
              <p className="q-row-stem">
                <MarkdownText text={note.summary} />
              </p>
            </div>
          ))}
        </section>
      )}
      <section className="card stack">
        <h3>原始文档页命中（{fileHits.length} 处）</h3>
        <Pagination control={files.control} />
        {!fileHits.length ? (
          <p className="muted">没有找到包含「{search}」的原始资料片段。</p>
        ) : (
          files.items.map(({ doc, page }, idx) => (
            <div key={doc.key + page.id + idx} className="q-row stack">
              <div className="between">
                <div className="row">
                  <span className="badge">{doc.groupLabel}</span>
                  <strong>{doc.file.split('/').pop()}</strong>
                  <small>{page.label}</small>
                </div>
                <button className="link" onClick={() => onOpenFile(doc, page.id)}>
                  打开该文件
                </button>
              </div>
              <p className="q-row-stem">
                <MarkdownText text={page.text.slice(0, 260)} />
                {page.text.length > 260 ? '…' : ''}
              </p>
            </div>
          ))
        )}
      </section>
    </div>
  )
}
