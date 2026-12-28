import { Pagination } from '../common/Pagination.tsx'
import type { MaterialGroup, DocEntry } from '../../type/materials.ts'
import { useState } from 'react'
import { usePage } from '../../hooks/usePage.ts'
import { FolderOpen, ChevronUp, ChevronDown, BookOpen, Check, FileText } from 'lucide-react'
import { sourceId } from '../../features/materials/catalog.ts'

function description(group: MaterialGroup) {
  const first = group.sources[0]
  const chapters = group.sources.reduce((n, s) => n + (s.notes?.length || 0), 0)
  const kind =
    'questions' in first
      ? '题库 · ' + first.questions.length + ' 题'
      : '导入 · ' + new Date(first.addedAt).toLocaleDateString()
  return [kind, group.files.length + ' 份', chapters ? chapters + ' 章' : ''].filter(Boolean).join(' · ')
}

export function MaterialPicker({
  groups,
  current,
  file,
  notes,
  onSelect,
  focused,
}: {
  groups: MaterialGroup[]
  current: MaterialGroup
  file?: DocEntry
  notes: boolean
  focused: boolean
  onSelect: (id: string, file?: DocEntry) => void
}) {
  const [panel, setPanel] = useState<'groups' | 'files' | null>(null)
  const list = groups.filter((g) => notes || g.files.length)
  const groupPage = usePage(list, current.id, 5, Math.floor(list.indexOf(current) / 5), '资料分组页码')
  const filePage = usePage(
    current.files,
    current.id,
    5,
    Math.floor(
      Math.max(
        0,
        current.files.findIndex((f) => f.key === file?.key),
      ) / 5,
    ),
    '组内文件页码',
  )
  const showFiles = current.files.length > 1 && (!notes || current.sources.length > 1)
  function choose(id: string, entry?: DocEntry) {
    setPanel(null)
    onSelect(id, entry)
  }
  if (focused && !showFiles) return null
  return (
    <aside className="card mat-sidebar" aria-label="资料目录">
      {!focused && (
        <button
          type="button"
          className="mat-toggle"
          aria-expanded={panel === 'groups'}
          aria-label="切换资料"
          onClick={() => setPanel(panel === 'groups' ? null : 'groups')}
        >
          <FolderOpen size={19} />
          <span className="doc-meta">
            <strong title={current.name}>{current.name}</strong>
            <small>{description(current)}</small>
          </span>
          <span className="mat-switch">切换资料{panel === 'groups' ? <ChevronUp /> : <ChevronDown />}</span>
        </button>
      )}
      {panel === 'groups' && (
        <div className="mat-options">
          {groupPage.items.map((group) => {
            const first = group.sources[0]
            const target = notes ? (group.sources.find((s) => s.notes?.length) ?? first) : first
            return (
              <button
                type="button"
                key={group.id}
                className="mat-item-btn"
                aria-pressed={current === group}
                onClick={() => (current === group ? setPanel(null) : choose(target.id))}
              >
                {'questions' in first ? <BookOpen size={17} /> : <FolderOpen size={17} />}
                <span className="doc-meta">
                  <strong>{group.name}</strong>
                  <small>{description(group)}</small>
                </span>
                {current === group && <Check size={17} />}
              </button>
            )
          })}
          <Pagination control={groupPage.control} />
        </div>
      )}
      {showFiles && panel !== 'groups' && (
        <button
          type="button"
          className="mat-toggle"
          aria-expanded={panel === 'files'}
          aria-label="切换文件"
          onClick={() => setPanel(panel === 'files' ? null : 'files')}
        >
          <FileText size={17} />
          <span className="doc-meta">
            <strong title={file?.file}>{file?.file.split('/').pop()}</strong>
          </span>
          <span className="mat-switch">切换文件{panel === 'files' ? <ChevronUp /> : <ChevronDown />}</span>
        </button>
      )}
      {showFiles && panel === 'files' && (
        <div className="mat-options">
          {filePage.items.map((entry) => {
            const count = entry.bank?.questions.filter((q) => {
              const refs = new Set([...q.source.refs, ...q.answer.refs, ...q.explanation.refs])
              return entry.pages.some((p) => refs.has(p.id))
            }).length
            return (
              <button
                type="button"
                key={entry.key}
                className="mat-item-btn"
                aria-pressed={entry.key === file?.key}
                onClick={() => choose(sourceId(entry), entry)}
              >
                <FileText size={17} />
                <span className="doc-meta">
                  <strong>{entry.file}</strong>
                  <small>
                    {entry.pages.length} 页{count ? ' · 关联 ' + count + ' 题' : ''}
                  </small>
                </span>
                {entry.key === file?.key && <Check size={17} />}
              </button>
            )
          })}
          <Pagination control={filePage.control} />
        </div>
      )}
    </aside>
  )
}
