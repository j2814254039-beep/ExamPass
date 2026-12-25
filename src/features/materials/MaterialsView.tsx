import {StudyAiPanel} from '../ai/StudyAiPanel.tsx'
import {usePage} from '../practice/StudyViews.tsx'
import { StudyScope } from '../reading/Annotations.tsx'
import type { Annotation, Annotations } from '../reading/annotations.ts'
import { StudyText } from '../reading/Reading.tsx'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  FileText,
  FileUp,
  FolderOpen,
  Link2,
  LoaderCircle,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react'
import { generateChapterNotes } from '../ai/ai.ts'
import { message } from '../../shared/Panels.tsx'
import {
  accept,
  androidFolder,
  chooseAndroidFolder,
  fromFiles,
  readDocuments,
  releaseFolder,
  type Picked,
} from '../import/picker.ts'
import { compareNatural, sectionOf, types, type Bank, type ChapterNote, type MaterialDoc, type Page } from '../../core/quiz.ts'

export type MaterialFocus = {
  bankId: string
  file: string
  pageIds: string[]
  section?: string
  questionStem?: string
  chapter?: boolean
}

type DocEntry = {
  key: string
  kind: 'bank' | 'standalone'
  bank?: Bank
  annotations?:Annotations
  materialId?: string
  groupLabel: string
  file: string
  pages: Page[]
}

export function MaterialsView({
  banks,
  materials,
  focus,
  keyReady,
  onClearFocus,
  onReturnToQuestion,backLabel,
  onAddMaterials,
  onDeleteMaterial,
  onSaveNotes,
  onAnnotate,
  onOpenQuestion,
  onOpenSettings,
  onLookup,
}: {
  banks: Bank[]
  materials: MaterialDoc[]
  focus: MaterialFocus | null
  keyReady: boolean
  onClearFocus: () => void
  backLabel:string
  onReturnToQuestion: () => void
  onAddMaterials: (docs: MaterialDoc[]) => void
  onDeleteMaterial: (id: string) => void
  onSaveNotes: (bankId: string, notes: ChapterNote[]) => void
  onAnnotate: (owner:{bankId?:string;materialId?:string},slot:string,items:Annotation[])=>void
  onOpenQuestion: (bank: Bank, index: number) => void
  onOpenSettings: () => void
  onLookup: (text: string, owner?: Bank) => void
}) {
  const [mode, setMode] = useState<'notes' | 'files'>(focus?.chapter ? 'notes' : focus || !banks.length ? 'files' : 'notes')
  const [selectedBankId, setSelectedBankId] = useState(focus?.bankId || banks[0]?.id || '')
  const [search, setSearch] = useState('')
  const [jump,setJump]=useState({id:'',seq:0})
  const [selectedKey, setSelectedKey] = useState('')
  const [reading, setReading] = useState('')
  const [generating, setGenerating] = useState(false)
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  const highlightRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (focus) {
      setMode(focus.chapter?'notes':'files')
      setSelectedBankId(focus.bankId)
    }
  }, [focus])

  const activeBank = banks.find((b) => b.id === selectedBankId) || banks[0]

  const entries = useMemo<DocEntry[]>(() => {
    const standalone: DocEntry[] = (focus?[]:materials)
      .map((m) => ({
        key: `mat::${m.id}`,
        kind: 'standalone' as const,
        materialId: m.id,
        annotations:m.annotations,
        groupLabel: '独立参考资料',
        file: m.name,
        pages: m.pages,
      }))
      .sort((a, b) => compareNatural(a.file, b.file))

    const bankDocs: DocEntry[] = []
    for (const bank of banks) {
      if(focus&&bank.id!==focus.bankId)continue
      const byFile = new Map<string, Page[]>()
      for (const p of bank.pages) {
        const f = p.file || bank.file || '课件资料'
        if(focus?.chapter&&!focus.pageIds.includes(p.id))continue
        if(focus&&focus.file&&f!==focus.file&&!focus.pageIds.includes(p.id))continue
        if (!byFile.has(f)) byFile.set(f, [])
        byFile.get(f)!.push(p)
      }
      const sortedFiles = Array.from(byFile.entries()).sort(([a], [b]) => compareNatural(a, b))
      for (const [file, pages] of sortedFiles) {
        bankDocs.push({
          key: `bank::${bank.id}::${file}`,
          kind: 'bank',
          annotations:bank.annotations,
          bank,
          groupLabel: bank.name,
          file,
          pages,
        })
      }
    }
    return [...standalone, ...bankDocs]
  }, [banks, materials, focus])

  const directory=usePage(entries,'directory')
  const groupedEntries = useMemo(() => {
    const groups = new Map<string, DocEntry[]>()
    for (const e of directory.items) {
      if (!groups.has(e.groupLabel)) groups.set(e.groupLabel, [])
      groups.get(e.groupLabel)!.push(e)
    }
    return Array.from(groups.entries())
  }, [entries,directory.start])

  const sortedActiveNotes = useMemo(
    () => (activeBank?.notes ? [...activeBank.notes].filter(n=>!focus?.chapter||n.section===focus.section).sort((a, b) => compareNatural(a.section, b.section)) : []),
    [activeBank,focus],
  )

  const activeKey = useMemo(() => {
    if (focus) {
      if(focus.chapter&&selectedKey&&entries.some(e=>e.key===selectedKey))return selectedKey
      const target =
        entries.find((e) => e.bank?.id === focus.bankId && e.file === focus.file) ||
        entries.find((e) => e.bank?.id === focus.bankId && e.pages.some((p) => focus.pageIds.includes(p.id)))
      if (target) return target.key
    }
    if (selectedKey && entries.some((e) => e.key === selectedKey)) return selectedKey
    return entries[0]?.key || ''
  }, [entries, focus, selectedKey])

  const activeDoc = entries.find((e) => e.key === activeKey) || null
  const lookup = (text: string) => onLookup(text, mode === 'notes' ? activeBank : activeDoc?.bank)
  const citedSet = new Set(focus && activeDoc?.bank?.id === focus.bankId ? focus.pageIds : [])

  useEffect(() => {
    if (mode === 'files' && focus && highlightRef.current) {
      highlightRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }
  }, [mode, focus, activeKey])

  const query = search.trim().toLowerCase()
  const noteHits = useMemo(() => {
    if (!query) return []
    const hits: { bank: Bank; note: ChapterNote }[] = []
    for (const bank of banks) {
      for (const note of bank.notes || []) {
        const blob = [
          note.section,
          ...(bank.annotations?.['chapter:'+note.section]??[]).map(item=>item.text),
          note.summary,
          note.trap || '',
          note.code || '',
          ...note.topics.map((t) => t.title + ' ' + t.content),
        ]
          .join(' ')
          .toLowerCase()
        if (blob.includes(query)) hits.push({ bank, note })
      }
    }
    return hits
  }, [banks, query])

  const fileHits = useMemo(() => {
    if (!query) return []
    const hits: { doc: DocEntry; page: Page }[] = []
    for (const doc of entries) {
      for (const p of doc.pages) {
        if (
          doc.annotations?.['page:'+p.id]?.some(item=>item.text.toLowerCase().includes(query)) ||
          p.text.toLowerCase().includes(query) ||
          doc.file.toLowerCase().includes(query) ||
          doc.groupLabel.toLowerCase().includes(query)
        ) {
          hits.push({ doc, page: p })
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
      const { docs: added, ignored, skippedImages } = await readDocuments(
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
        setMode('files')
      }
      const notices = []
      if (valid.length) notices.push(`已存入 ${valid.length} 份资料文件。`)
      if (skippedImages) notices.push(`已跳过 ${skippedImages} 张图片。资料库只提取文档文字。请到「导入」开启图片识别后重新选择图片。`)
      if (ignored) notices.push(`已忽略 ${ignored} 个重复或不支持的文件。`)
      setInfo(notices.join(''))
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

  async function runGenerateNotes() {
    if (!activeBank || generating) return
    if (!keyReady) {
      setError('请先在设置中配置 DeepSeek API Key，即可一键生成结构化考点资料。')
      return
    }
    setGenerating(true)
    setError('')
    setInfo('')
    try {
      const notes = await generateChapterNotes(activeBank.questions, activeBank.pages, activeBank.name, activeBank.usageId ?? activeBank.id)
      onSaveNotes(activeBank.id, notes)
      setInfo(`已为「${activeBank.name}」生成 ${notes.length} 章结构化复习资料文档。`)
    } catch (e) {
      setError(message(e))
    } finally {
      setGenerating(false)
    }
  }

  const files=usePage(fileHits,query)
  const notes=usePage(noteHits,query)
  const chapters=usePage(sortedActiveNotes,activeBank?.id+':'+jump.seq+focus?.section,1,
    Math.max(0,sortedActiveNotes.findIndex(n=>n.section===(focus?.section||jump.id))))
  const reader=usePage(activeDoc?.pages??[],activeKey+':'+jump.seq+focus?.pageIds[0],1,
    Math.max(0,activeDoc?.pages.findIndex(p=>p.id===(focus?.pageIds[0]||jump.id))??0))
  const totalNotes = banks.reduce((s, b) => s + (b.notes?.length || 0), 0)
  const totalPages = entries.reduce((s, e) => s + e.pages.length, 0)

  return (
    <div className="page-view">
      {!focus&&<div className="page-head between">
        <div className="row">
          <button className="outline" onClick={onReturnToQuestion}>
            <ArrowLeft />{backLabel}
          </button>
          <div>
            <h1 data-pose="read">资料库</h1>
            <p className="muted">
              按章节查看复习笔记，随时回到原文和相关题目
            </p>
          </div>
        </div>
        <div className="row manage-head-actions">
          <label data-pose="books" className="solid picker-btn">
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
            <button data-pose="books" type="button" className="outline tinted" onClick={pickFolder}>
              <FolderOpen size={17} />
              存入文件夹
            </button>
          ) : (
            <label data-pose="books" className="outline tinted picker-btn">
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
      </div>}
      {focus&&<div className="source-back"><button className="solid" onClick={onReturnToQuestion}><ArrowLeft/>{backLabel}</button></div>}
      {focus && (
        <div className="scope-banner between">
          <span>
            <Link2 size={15} /> {focus.chapter?'本章资料':'题目出处'} · <b>{focus.chapter?focus.section:focus.file.split('/').pop()}</b>
            {focus.section && !focus.chapter ? ` · ${focus.section}` : ''}
          </span>
          <div className="row">
            <button
              className="link"
              onClick={() => setMode(mode === 'files' ? 'notes' : 'files')}
            >
              {mode === 'files' ? '看本章考点资料' : '看原始出处页'}
            </button>
            {!focus.chapter && <button className="link" onClick={onClearFocus}>取消高亮</button>}
          </div>
        </div>
      )}

      {!focus&&<><div className="mode manage-tabs" role="tablist" aria-label="资料库视图">
        <button
          role="tab"
          data-pose="chat"
          aria-selected={mode === 'notes'}
          aria-pressed={mode === 'notes'}
          onClick={() => setMode('notes')}
        >
          <Sparkles size={16} />
          AI 章节资料文档（{totalNotes} 章）
        </button>
        <button
          role="tab"
          data-pose="books"
          aria-selected={mode === 'files'}
          aria-pressed={mode === 'files'}
          onClick={() => setMode('files')}
        >
          <FileText size={16} />
          原始文件与出处页（{entries.length} 份）
        </button>
      </div>

      {reading && (
        <div className="card row" role="status">
          <LoaderCircle className="spin" />
          <span>{reading}</span>
        </div>
      )}
      {info && <p role="status" className="info-banner">{info}</p>}
      {error && (
        <div className="soft-note between">
          <span>{error}</span>
          {!keyReady && (
            <button className="link" onClick={onOpenSettings}>
              去设置密钥
            </button>
          )}
        </div>
      )}

      <button className="link" onPointerDown={e=>e.preventDefault()} onClick={() => lookup(document.getSelection()?.toString() ?? '')}>查单词</button>
      <div className="card mat-search-bar row">
        <Search size={18} className="muted" />
        <input
          placeholder={`全文搜索 ${totalNotes} 章考点资料与 ${entries.length} 份原始文档（共 ${totalPages} 页）…`}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        {search && (
          <button className="link" onClick={() => setSearch('')}>
            清空
          </button>
        )}
      </div>

      </>}
      {query ? (
        <div className="stack">
          {noteHits.length > 0 && (
            <section className="card stack">
              <h3>章节考点资料命中（{noteHits.length} 章）</h3>
              {notes.controls}
              {notes.items.map(({ bank, note }, idx) => (
                <div key={bank.id + note.section + idx} className="q-row stack">
                  <div className="between">
                    <div className="row">
                      <span className="badge">{bank.name}</span>
                      <strong>{note.section}</strong>
                    </div>
                    <button
                      className="link"
                      onClick={() => {
                        setSearch('')
                        setJump({id:note.section,seq:jump.seq+1})
                        setSelectedBankId(bank.id)
                        setMode('notes')
                      }}
                    >
                      查看本章资料
                    </button>
                  </div>
                  <p className="q-row-stem">{note.summary}</p>
                </div>
              ))}
            </section>
          )}
          <section className="card stack">
            <h3>原始文档页命中（{fileHits.length} 处）</h3>
            {files.controls}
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
                    <button
                      className="link"
                      onClick={() => {
                        setSearch('')
                        onClearFocus()
                        setJump({id:page.id,seq:jump.seq+1})
                        setSelectedKey(doc.key)
                        setMode('files')
                      }}
                    >
                      打开该文件
                    </button>
                  </div>
                  <p className="q-row-stem">
                    {page.text.slice(0, 260)}
                    {page.text.length > 260 ? '…' : ''}
                  </p>
                </div>
              ))
            )}
          </section>
        </div>
      ) : mode === 'notes' && !banks.length ? (
        <p className="card empty-state">还没有题库。导入题库后可按章节查看笔记，独立保存的资料仍可在「原始文件与出处页」中查看。</p>
      ) : mode === 'notes' ? (
        <div className={focus?"stack":"materials-grid"}>
          {(!focus||focus.chapter)&&<aside className="card stack mat-sidebar">
            <div className="between">
              <h3>按题库查看</h3>
              <small>{banks.length} 个题库</small>
            </div>
            <div className="stack">
              {banks.map((b) => (
                <div
                  key={b.id}
                  className={b.id === activeBank?.id ? 'mat-item active' : 'mat-item'}
                >
                  <button
                    data-pose="read"
                    type="button"
                    className="mat-item-btn"
                    onClick={() => setSelectedBankId(b.id)}
                  >
                    <BookOpen size={17} />
                    <div className="doc-meta">
                      <strong>{b.name}</strong>
                      <small>
                        {b.notes?.length ? `${b.notes.length} 章资料文档` : '尚未生成资料文档'} ·{' '}
                        {b.questions.length} 题
                      </small>
                    </div>
                  </button>
                </div>
              ))}
            </div>
          </aside>}

          <section className="stack">
            {activeBank && (
              <>
                <div className="card between">
                  <div>
                    <h3>{activeBank.name} · 章节复习资料</h3>
                    <small>
                      {activeBank.notes?.length
                        ? `共 ${activeBank.notes.length} 章结构化考点文档，与本题库 ${activeBank.questions.length} 道题直接关联`
                        : '尚无章节笔记。可手动生成，每章会单独请求一次 AI。'}
                    </small>
                  </div>
                  <button
                    type="button"
                    className={activeBank.notes?.length ? 'outline' : 'solid'}
                    disabled={generating}
                    onClick={runGenerateNotes}
                  >
                    {generating ? <LoaderCircle size={16} className="spin" /> : <Sparkles size={16} />}
                    {generating
                      ? 'AI 生成资料中…'
                      : activeBank.notes?.length
                        ? '重新生成资料'
                        : 'AI 生成考点资料'}
                  </button>
                </div>

                {chapters.controls}
                {sortedActiveNotes.length ? (
                  chapters.items.map((note, idx) => {
                    const slot='chapter:'+note.section
                    const isFocusedSection = focus?.section === note.section
                    return (
                      <article
                        key={activeBank.id+":"+note.section}
                        className={isFocusedSection ? 'card note-card active-note stack' : 'card note-card stack'}
                      >
                        <div className="between">
                          <div className="row">
                            <span className="badge active-badge">第 {chapters.start + 1} 章</span>
                            <h3>{note.section}</h3>
                          </div>

                        </div>
                        <StudyScope onLookup={lookup} items={activeBank.annotations?.[slot]} onSave={items=>onAnnotate({bankId:activeBank.id},slot,items)}>
                        <p className="muted"><StudyText field="summary" text={note.summary} keywords={note.keywords}/></p>

                        <div className="note-topics stack">
                          {note.topics.map((t, ti) => (
                            <div key={ti} className="note-topic">
                              <h4><StudyText field={"title-"+ti} text={t.title} keywords={note.keywords}/></h4>
                              <p><StudyText field={"topic-"+ti} text={t.content} keywords={note.keywords}/></p>
                            </div>
                          ))}
                        </div>

                        {note.trap && (
                          <div className="trap-box">
                            <strong>
                              <AlertTriangle size={15} /> 易错提醒
                            </strong>
                            <p><StudyText field="trap" text={note.trap} keywords={note.keywords}/></p>
                          </div>
                        )}

                        {note.code && <pre className="code-block"><StudyText field="code" text={note.code}/></pre>}

                        </StudyScope>
                        <StudyAiPanel key={activeBank.id+':'+note.section} context={JSON.stringify({section:note.section,summary:note.summary,topics:note.topics,trap:note.trap,code:note.code})} purpose="资料问答" ready={keyReady} openSettings={onOpenSettings} bankId={activeBank.usageId??activeBank.id}/>
                      </article>
                    )
                  })
                ) : (
                  <div className="card empty-state">
                    <p className="muted">
                      该题库还没有结构化章节资料。点击上方「AI 生成考点资料」，即可根据题库与课件自动产出清晰易读的复习笔记。
                    </p>
                  </div>
                )}
              </>
            )}
          </section>
        </div>
      ) : (
        <div className={focus?"stack":"materials-grid"}>
          {(!focus||focus.chapter)&&<aside className="card stack mat-sidebar">
            <div className="between">
              <h3>原始资料目录（{entries.length}）</h3>
              <small>{totalPages} 页</small>
            </div>
            <div className="stack">
              {directory.controls}
              {groupedEntries.map(([groupName, list]) => (
                <div key={groupName} className="mat-group stack">
                  <small className="mat-group-title">
                    {groupName}（{list.length}）
                  </small>
                  {list.map((doc) => {
                    const linkedCount = doc.bank
                      ? doc.bank.questions.filter((q) => {
                          const allRefs = new Set([...q.source.refs, ...q.answer.refs, ...q.explanation.refs])
                          return doc.pages.some((p) => allRefs.has(p.id))
                        }).length
                      : 0
                    const isSelected = doc.key === activeKey
                    return (
                      <div key={doc.key} className={isSelected ? 'mat-item active' : 'mat-item'}>
                        <button
                          data-pose="read"
                          type="button"
                          className="mat-item-btn"
                          onClick={() => {
                            if(!focus?.chapter)onClearFocus()
                            setSelectedKey(doc.key)
                          }}
                        >
                          <FileText size={17} />
                          <div className="doc-meta">
                            <strong>{doc.file.split('/').pop()}</strong>
                            <small>
                              {doc.pages.length} 页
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
              ))}
            </div>
          </aside>}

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
                  {reader.controls}
                  {reader.items.map((p, idx) => {
                    const isCited = citedSet.has(p.id)
                    const slot='page:'+p.id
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
                        key={activeDoc.key+":"+p.id}
                        ref={isCited && focus?.pageIds[0] === p.id ? highlightRef : undefined}
                        className={isCited ? 'extract cited' : 'extract'}
                      >
                        <div className="between">
                          <strong>
                            {p.label}
                            {isCited && (
                              <span className="badge active-badge" style={{ marginLeft: 8 }}>
                                {focus?.chapter?'本章出处':'当前题出处'}
                              </span>
                            )}
                          </strong>
                          <small>{p.id}</small>
                        </div>
                        <StudyScope onLookup={lookup} items={activeDoc.annotations?.[slot]} onSave={items=>onAnnotate({bankId:activeDoc.bank?.id,materialId:activeDoc.materialId},slot,items)}>
                          <p><StudyText field="page" text={p.text}/></p>
                        </StudyScope>
                        <StudyAiPanel key={activeDoc.key+':'+p.id} context={p.label+'\n'+p.text} purpose="资料问答" ready={keyReady} openSettings={onOpenSettings} bankId={activeDoc.bank?.usageId??activeDoc.bank?.id}/>
                        {!focus && linkedQuestions.length > 0 && activeDoc.bank && (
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
                <p className="muted">还没有保存的原始文件，点击右上角「存入资料文件」开始归档。</p>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  )
}
