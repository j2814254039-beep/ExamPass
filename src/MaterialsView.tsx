import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowLeft,
  BookOpen,
  FileText,
  FileUp,
  FolderOpen,
  Link2,
  LoaderCircle,
  Search,
  Trash2,
} from 'lucide-react'
import { message } from './Panels.tsx'
import {
  accept,
  androidFolder,
  chooseAndroidFolder,
  fromFiles,
  readDocuments,
  releaseFolder,
  type Picked,
} from './picker.ts'
import { types, type Bank, type MaterialDoc, type Page } from './quiz.ts'

export type MaterialFocus = {
  bankId: string
  file: string
  pageIds: string[]
  questionStem?: string
}

type DocEntry = {
  key: string
  kind: 'bank' | 'standalone'
  bank?: Bank
  materialId?: string
  groupLabel: string
  file: string
  pages: Page[]
}

export function MaterialsView({
  banks,
  materials,
  focus,
  onClearFocus,
  onReturnToQuestion,
  onAddMaterials,
  onDeleteMaterial,
  onOpenQuestion,
}: {
  banks: Bank[]
  materials: MaterialDoc[]
  focus: MaterialFocus | null
  onClearFocus: () => void
  onReturnToQuestion: () => void
  onAddMaterials: (docs: MaterialDoc[]) => void
  onDeleteMaterial: (id: string) => void
  onOpenQuestion: (bank: Bank, index: number) => void
}) {
  const [search, setSearch] = useState('')
  const [selectedKey, setSelectedKey] = useState('')
  const [reading, setReading] = useState('')
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  const highlightRef = useRef<HTMLDivElement>(null)

  const entries = useMemo<DocEntry[]>(() => {
    const out: DocEntry[] = []
    for (const m of materials) {
      out.push({
        key: `mat::${m.id}`,
        kind: 'standalone',
        materialId: m.id,
        groupLabel: '独立参考资料',
        file: m.name,
        pages: m.pages,
      })
    }
    for (const bank of banks) {
      const byFile = new Map<string, Page[]>()
      for (const p of bank.pages) {
        const f = p.file || bank.file || '课件资料'
        if (!byFile.has(f)) byFile.set(f, [])
        byFile.get(f)!.push(p)
      }
      for (const [file, pages] of byFile.entries()) {
        out.push({
          key: `bank::${bank.id}::${file}`,
          kind: 'bank',
          bank,
          groupLabel: bank.name,
          file,
          pages,
        })
      }
    }
    return out
  }, [banks, materials])

  const activeKey = useMemo(() => {
    if (focus) {
      const target =
        entries.find((e) => e.bank?.id === focus.bankId && e.file === focus.file) ||
        entries.find((e) => e.bank?.id === focus.bankId && e.pages.some((p) => focus.pageIds.includes(p.id)))
      if (target) return target.key
    }
    if (selectedKey && entries.some((e) => e.key === selectedKey)) return selectedKey
    return entries[0]?.key || ''
  }, [entries, focus, selectedKey])

  const activeDoc = entries.find((e) => e.key === activeKey) || null
  const citedSet = new Set(focus && activeDoc?.bank?.id === focus.bankId ? focus.pageIds : [])

  useEffect(() => {
    if (focus && highlightRef.current) {
      highlightRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }
  }, [focus, activeKey])

  const query = search.trim().toLowerCase()
  const searchHits = useMemo(() => {
    if (!query) return []
    const hits: { doc: DocEntry; page: Page }[] = []
    for (const doc of entries) {
      for (const p of doc.pages) {
        if (
          p.text.toLowerCase().includes(query) ||
          doc.file.toLowerCase().includes(query) ||
          doc.groupLabel.toLowerCase().includes(query)
        ) {
          hits.push({ doc, page: p })
          if (hits.length >= 40) return hits
        }
      }
    }
    return hits
  }, [entries, query])

  async function ingest(picked: Picked[]) {
    if (!picked.length || reading) return
    setError('')
    setInfo('')
    setReading('正在读取资料文件…')
    try {
      const existing = materials.map((m) => ({ path: m.name, pages: m.pages }))
      const { docs: added, ignored } = await readDocuments(
        picked,
        existing,
        (s) => setReading(s),
        () => false,
      )
      const valid = added.filter((d) => !d.error && d.pages.length > 0)
      const failed = added.filter((d) => d.error)
      if (valid.length) {
        const now = Date.now()
        onAddMaterials(
          valid.map((d, i) => ({
            id: crypto.randomUUID(),
            name: d.path,
            pages: d.pages,
            addedAt: now + i,
          })),
        )
        setInfo(`已存入 ${valid.length} 份资料文件。${ignored ? `（忽略 ${ignored} 个重复或不支持的文件）` : ''}`)
      }
      if (failed.length) {
        setError(`以下 ${failed.length} 份文件未读取到文字：${failed.map((f) => f.path.split('/').pop()).join('、')}`)
      }
    } catch (e) {
      setError(message(e))
    } finally {
      setReading('')
      releaseFolder()
    }
  }

  async function pickFolder() {
    if (!androidFolder || reading) return
    try {
      const picked = await chooseAndroidFolder()
      if (picked.length) await ingest(picked)
    } catch (e) {
      setError(message(e))
    }
  }

  const totalPages = entries.reduce((s, e) => s + e.pages.length, 0)

  return (
    <div className="page-view">
      <div className="page-head between">
        <div className="row">
          {focus ? (
            <button className="solid" onClick={onReturnToQuestion}>
              <ArrowLeft />
              返回当前题
            </button>
          ) : (
            <button className="outline" onClick={onReturnToQuestion}>
              <ArrowLeft />
              返回练习
            </button>
          )}
          <div>
            <h1>资料库</h1>
            <p className="muted">
              集中存放课件与参考文档，支持全文检索，并与题库中的题目出处双向连锁定位
            </p>
          </div>
        </div>
        <div className="row manage-head-actions">
          <label className="solid picker-btn">
            <FileUp size={17} />
            存入资料文件
            <input
              aria-label="存入资料文件"
              type="file"
              multiple
              accept={accept}
              onChange={(e) => {
                if (e.target.files?.length) ingest(fromFiles(e.target.files))
                e.target.value = ''
              }}
            />
          </label>
          {androidFolder ? (
            <button type="button" className="outline" onClick={pickFolder}>
              <FolderOpen size={17} />
              存入文件夹
            </button>
          ) : (
            <label className="outline picker-btn">
              <FolderOpen size={17} />
              存入文件夹
              <input
                aria-label="存入文件夹"
                type="file"
                multiple
                {...({ webkitdirectory: '', directory: '' } as Record<string, string>)}
                onChange={(e) => {
                  if (e.target.files?.length) ingest(fromFiles(e.target.files))
                  e.target.value = ''
                }}
              />
            </label>
          )}
        </div>
      </div>

      {focus && (
        <div className="scope-banner between">
          <span>
            <Link2 size={15} /> 已连锁定位到出处：<b>{focus.file.split('/').pop()}</b>
            {focus.questionStem ? `（对应题目：${focus.questionStem.slice(0, 42)}${focus.questionStem.length > 42 ? '…' : ''}）` : ''}
          </span>
          <button className="link" onClick={onClearFocus}>
            取消高亮定位
          </button>
        </div>
      )}

      {reading && (
        <div className="card row" role="status">
          <LoaderCircle className="spin" />
          <span>{reading}</span>
        </div>
      )}
      {info && <p className="info-banner">{info}</p>}
      {error && <p className="soft-note">{error}</p>}

      <div className="card mat-search-bar row">
        <Search size={18} className="muted" />
        <input
          placeholder={`全文搜索 ${entries.length} 份资料、共 ${totalPages} 页的内容或文件名…`}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        {search && (
          <button className="link" onClick={() => setSearch('')}>
            清空
          </button>
        )}
      </div>

      {query ? (
        <section className="card stack">
          <h3>全文检索结果（{searchHits.length} 处匹配）</h3>
          {!searchHits.length ? (
            <p className="muted">没有找到包含「{search}」的资料片段。</p>
          ) : (
            searchHits.map(({ doc, page }, idx) => (
              <div key={doc.key + page.id + idx} className="q-row stack">
                <div className="between">
                  <div className="row">
                    <span className="badge">{doc.groupLabel}</span>
                    <strong>{doc.file.split('/').pop()}</strong>
                    <small>{page.label}</small>
                  </div>
                  <button
                    className="link"
                    onClick={() => {
                      setSearch('')
                      onClearFocus()
                      setSelectedKey(doc.key)
                    }}
                  >
                    打开该文件
                  </button>
                </div>
                <p className="q-row-stem">{page.text.slice(0, 260)}{page.text.length > 260 ? '…' : ''}</p>
              </div>
            ))
          )}
        </section>
      ) : (
        <div className="materials-grid">
          <aside className="card stack mat-sidebar">
            <div className="between">
              <h3>资料目录（{entries.length}）</h3>
              <small>{totalPages} 页</small>
            </div>
            <div className="stack">
              {entries.map((doc) => {
                const linkedCount = doc.bank
                  ? doc.bank.questions.filter((q) => {
                      const allRefs = new Set([...q.source.refs, ...q.answer.refs, ...q.explanation.refs])
                      return doc.pages.some((p) => allRefs.has(p.id))
                    }).length
                  : 0
                const isSelected = doc.key === activeKey
                return (
                  <div
                    key={doc.key}
                    className={isSelected ? 'mat-item active' : 'mat-item'}
                  >
                    <button
                      type="button"
                      className="mat-item-btn"
                      onClick={() => {
                        onClearFocus()
                        setSelectedKey(doc.key)
                      }}
                    >
                      <FileText size={17} />
                      <div className="doc-meta">
                        <strong>{doc.file.split('/').pop()}</strong>
                        <small>
                          {doc.groupLabel} · {doc.pages.length} 页
                          {linkedCount > 0 ? ` · 关联 ${linkedCount} 题` : ''}
                        </small>
                      </div>
                    </button>
                    {doc.kind === 'standalone' && doc.materialId && (
                      <button
                        type="button"
                        className="icon"
                        aria-label={'删除资料 ' + doc.file}
                        onClick={() => onDeleteMaterial(doc.materialId!)}
                      >
                        <Trash2 size={16} />
                      </button>
                    )}
                  </div>
                )
              })}
            </div>
          </aside>

          <section className="card stack mat-reader">
            {activeDoc ? (
              <>
                <div className="between mat-reader-head">
                  <div>
                    <h3>{activeDoc.file}</h3>
                    <small>
                      所属：{activeDoc.groupLabel} · 共 {activeDoc.pages.length} 页
                    </small>
                  </div>
                </div>
                <div className="stack">
                  {activeDoc.pages.map((p, idx) => {
                    const isCited = citedSet.has(p.id)
                    const linkedQuestions = activeDoc.bank
                      ? activeDoc.bank.questions
                          .map((q, qi) => ({ q, qi }))
                          .filter(
                            ({ q }) =>
                              q.source.refs.includes(p.id) ||
                              q.answer.refs.includes(p.id) ||
                              q.explanation.refs.includes(p.id),
                          )
                      : []
                    return (
                      <div
                        key={p.id + idx}
                        ref={isCited && focus?.pageIds[0] === p.id ? highlightRef : undefined}
                        className={isCited ? 'extract cited' : 'extract'}
                      >
                        <div className="between">
                          <strong>
                            {p.label}
                            {isCited && <span className="badge active-badge" style={{ marginLeft: 8 }}>当前题出处</span>}
                          </strong>
                          <small>{p.id}</small>
                        </div>
                        <p>{p.text}</p>
                        {linkedQuestions.length > 0 && activeDoc.bank && (
                          <div className="linked-qs">
                            <small>
                              <BookOpen size={13} /> 关联题目（{linkedQuestions.length}）：
                            </small>
                            <div className="row linked-qs-list">
                              {linkedQuestions.slice(0, 6).map(({ q, qi }) => (
                                <button
                                  key={qi}
                                  type="button"
                                  className="outline"
                                  onClick={() => onOpenQuestion(activeDoc.bank!, qi)}
                                >
                                  #{qi + 1} {types[q.type]} · {q.stem.slice(0, 22)}
                                  {q.stem.length > 22 ? '…' : ''}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              </>
            ) : (
              <div className="empty-state">
                <p className="muted">还没有保存的资料文件，点击右上角「存入资料文件」开始归档。</p>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  )
}
