import { LinkedNoteCost } from '../usage/UsageView.tsx'
import type { Usage } from '../usage/usage.ts'
import { ChapterKnowledgeMap } from './ChapterKnowledgeMap.tsx'
import { MarkdownText } from '../../shared/MarkdownText.tsx'
import { CharacterLoader } from '../../themes/Motion.tsx'
import {useAiRequest} from '../ai/useAiRequest.ts'
import {aiScope} from '../ai/requestState.ts'
import type { ReplyLimitControl } from '../ai/ReplyLimitField.tsx'
import {StudyAiPanel} from '../ai/StudyAiPanel.tsx'
import {usePage} from '../practice/StudyViews.tsx'
import { StudyScope } from '../reading/Annotations.tsx'
import type { Annotation, Annotations } from '../reading/annotations.ts'
import { PagedStudyText } from '../reading/PagedStudyText.tsx'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  ArrowLeft,
  ChevronDown,
  ChevronRight,
  BookOpen,
  FileText,
  FileUp,
  FolderOpen,
  Link2,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react'
import { generateChapterNotes, recordStudyAggregate } from '../ai/ai.ts'
import {
  buildChapterGenerationScope,
  chapterOptionsFor,
  defaultChapterSelection,
  mergeGeneratedChapterNotes,
} from './chapterGeneration.ts'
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
  replyLimit,
  banks,
  usage=[],
  materials,
  openedMaterial,
  onOrganize,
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
  replyLimit: ReplyLimitControl
  banks: Bank[]
  usage?:Usage[]
  openedMaterial?: string
  onOrganize: (doc: MaterialDoc) => void
  materials: MaterialDoc[]
  focus: MaterialFocus | null
  keyReady: boolean
  onClearFocus: () => void
  backLabel:string
  onReturnToQuestion: () => void
  onAddMaterials: (docs: MaterialDoc[]) => void
  onDeleteMaterial: (id: string) => void
  onSaveNotes: (bankId: string, update: (previous?: ChapterNote[]) => ChapterNote[]) => void
  onAnnotate: (owner:{bankId?:string;materialId?:string},slot:string,items:Annotation[])=>void
  onOpenQuestion: (bank: Bank, index: number) => void
  onOpenSettings: () => void
  onLookup: (text: string, owner?: Bank) => void
}) {
  const sources = useMemo(() => focus ? banks : [...banks,...materials], [banks,materials,focus])
  const initialDoc = materials.find(doc => doc.id === openedMaterial)
  const [mode, setMode] = useState<'notes' | 'files'>(focus?.chapter || (!focus && initialDoc) ? 'notes' : focus || !banks.length ? 'files' : 'notes')
  const [selectedBankId, setSelectedBankId] = useState(focus?.bankId || initialDoc?.id || sources[0]?.id || '')
  const [search, setSearch] = useState('')
  const [openChapters, setOpenChapters] = useState<Set<string>>(new Set())
  const chapterRefs = useRef(new Map<string, HTMLElement>())
  const [jump,setJump]=useState({id:'',seq:0})
  const [selectedKey, setSelectedKey] = useState(initialDoc ? 'mat::'+initialDoc.id : '')
  const [reading, setReading] = useState('')
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  const [selectedSections, setSelectedSections] = useState<Set<string>>(new Set())
  const scopeRef = useRef<HTMLElement>(null)
  const highlightRef = useRef<HTMLDivElement>(null)
  const sourcePageRef=useRef<HTMLDivElement>(null)
  function returnToMaterial(el?:HTMLElement|null){el?.scrollIntoView({block:"start",behavior:window.matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth"})}

  useEffect(() => {
    if (focus) {
      setMode(focus.chapter?'notes':'files')
      setSelectedBankId(focus.bankId)
    }
  }, [focus])

  const active = sources.find(b=>b.id === selectedBankId) || sources[0]
  const activeBank = active && 'questions' in active ? active : undefined
  const ownerId = activeBank?.usageId ?? active?.id
  const notesTask=useAiRequest<string>(aiScope('generate-notes',ownerId))
  const generating=notesTask.state.busy
  const chapterOptions = useMemo(() => chapterOptionsFor(activeBank), [activeBank])
  const scopeKey = `${activeBank?.id ?? ''}::${chapterOptions.map((option) => option.section).join('\u0001')}::${focus?.chapter ? focus.section : ''}`

  useEffect(() => {
    setSelectedSections(new Set(defaultChapterSelection(activeBank, focus?.chapter ? focus.section : undefined)))
  }, [scopeKey])

  const scopedGeneration = useMemo(
    () => buildChapterGenerationScope(activeBank, selectedSections),
    [activeBank, selectedSections],
  )
  const selectedChapterCount = scopedGeneration.sections.length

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
    () => (active?.notes ? [...active.notes].filter(n=>!focus?.chapter||n.section===focus.section).sort((a, b) => compareNatural(a.section, b.section)) : []),
    [active,focus],
  )

  useEffect(() => {
    if (mode !== 'notes') return
    const target = sortedActiveNotes.find(n => n.section === (focus?.section || jump.id))?.section || sortedActiveNotes[0]?.section
    setOpenChapters(new Set(target ? [target] : []))
    if (target && (focus?.section || jump.id === target)) {
      requestAnimationFrame(() => chapterRefs.current.get(target)?.scrollIntoView({ block: 'start' }))
    }
  }, [active?.id, mode, focus?.section, jump.seq, sortedActiveNotes.length])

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
    const hits: { bank: Bank | MaterialDoc; note: ChapterNote }[] = []
    for (const bank of sources) {
      for (const note of bank.notes || []) {
        const blob = [
          note.section,
          ...(bank.annotations?.['chapter:'+note.section]??[]).map(item=>item.text),
          note.summary,
          note.trap || '',
          note.code || '',
          ...note.topics.flatMap(t => [t.title, t.content, ...(t.points ?? []).flatMap(p => [p.title, p.content])]),
        ]
          .join(' ')
          .toLowerCase()
        if (blob.includes(query)) hits.push({ bank, note })
      }
    }
    return hits
  }, [sources, query])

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
    const bank = activeBank
    const scope = buildChapterGenerationScope(bank, selectedSections)
    if (!scope.sections.length) {
      setError('请至少勾选一个包含题目的章节。')
      return
    }
    setError('')
    setInfo('')
    await notesTask.run(async()=>{
      const notes = await generateChapterNotes(scope.questions, scope.pages, bank.name, bank.usageId ?? bank.id)
      const merged = mergeGeneratedChapterNotes(bank.notes, notes, scope.sections)
      if (merged.changed) onSaveNotes(bank.id, previous => mergeGeneratedChapterNotes(previous, notes, scope.sections).notes)
      if (merged.updated > 0) {
        const partial = scope.sections.length < chapterOptions.length ? '（仅更新所选范围）' : ''
        void recordStudyAggregate('章节整理', `整理了「${bank.name.slice(0,80)}」的 ${merged.updated} 个章节复习资料${partial}。`, bank.usageId ?? bank.id)
      }
      const notices = [
        merged.preserved ? `${merged.preserved} 章未成功，已保留原章节笔记。` : '',
        merged.fallback ? `${merged.fallback} 章未成功，已使用题内摘要。` : '',
        merged.missing ? `${merged.missing} 章尚未返回结果。` : '',
      ].filter(Boolean)
      return `已为「${bank.name}」完成 ${merged.updated} / ${scope.sections.length} 章详细总结。` + notices.join('')
    },message)
  }

  function toggleGenerationSection(section: string, checked: boolean) {
    setSelectedSections((previous) => {
      const next = new Set(previous)
      if (checked) next.add(section)
      else next.delete(section)
      return next
    })
  }

  function chooseOnlyGenerationSection(section: string) {
    setSelectedSections(new Set([section]))
    requestAnimationFrame(() => scopeRef.current?.scrollIntoView({ block: 'nearest' }))
  }

  const files=usePage(fileHits,query)
  const notes=usePage(noteHits,query)
  const reader=usePage(activeDoc?.pages??[],activeKey+':'+jump.seq+focus?.pageIds[0],1,
    Math.max(0,activeDoc?.pages.findIndex(p=>p.id===(activeDoc.pages.some(x=>x.id===jump.id)?jump.id:focus?.pageIds[0]))??0),'原文目标页码')
  function sourceLinks(refs: string[] = []) {
    const links = refs.flatMap(id => {
      const doc = entries.find(e => (e.bank?.id ?? e.materialId) === active?.id && e.pages.some(p => p.id === id))
      const page = doc?.pages.find(p => p.id === id)
      return doc && page ? [{ doc, page }] : []
    })
    if (!links.length) return null
    return <details className="note-sources">
      <summary>原文出处（{links.length}）</summary>
      <div className="row">{links.map(({doc,page}) => <button type="button" className="link" key={page.id}
        onClick={() => { setSelectedKey(doc.key); setJump(j => ({ id: page.id, seq: j.seq + 1 })); setMode('files') }}>
        {page.label || page.id}
      </button>)}</div>
    </details>
  }
  function toggleChapter(section: string) {
    setOpenChapters(prev => {
      const next = new Set(prev)
      if (next.has(section)) next.delete(section); else next.add(section)
      return next
    })
  }

  const totalNotes = sources.reduce((s, b) => s + (b.notes?.length || 0), 0)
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
          <CharacterLoader size={30}/>
          <span>{reading}</span>
        </div>
      )}
      {(info||notesTask.state.value)&&!generating&&<p role="status" className="info-banner">{info||notesTask.state.value}</p>}
      {notesTask.state.error&&<p role="alert" className="error-banner">{notesTask.state.error}</p>}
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
                      <strong><MarkdownText text={note.section}/></strong>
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
                  <p className="q-row-stem"><MarkdownText text={note.summary}/></p>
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
                    <MarkdownText text={page.text.slice(0,260)}/>
                    {page.text.length > 260 ? '…' : ''}
                  </p>
                </div>
              ))
            )}
          </section>
        </div>
      ) : mode === 'notes' && !sources.length ? (
        <p className="card empty-state">还没有资料。可导入讲义或题库，再整理章节笔记。</p>
      ) : mode === 'notes' ? (
        <div className={focus?"stack":"materials-grid"}>
          {(!focus||focus.chapter)&&<aside className="card stack mat-sidebar">
            <div className="between">
              <h3>选择资料</h3>
              <small>{banks.length} 个题库 · {materials.length} 份独立资料</small>
            </div>
            <div className="stack">
              {sources.map((b) => (
                <div
                  key={b.id}
                  className={b.id === active?.id ? 'mat-item active' : 'mat-item'}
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
                        {'questions' in b ? b.questions.length + ' 题' : '独立资料'}
                      </small>
                    </div>
                  </button>
                </div>
              ))}
            </div>
          </aside>}

          <section className="stack">
            {active && (
              <>
                {'addedAt' in active ? <div className="card between note-generation-summary">
                  <div><h3>{active.name}</h3>
                    <button type="button" className="link" onClick={()=>{setSelectedKey('mat::'+active.id);setMode('files')}}>查看原文 · {active.pages.length} 页</button>
                    <small>按篇幅分批整理，可能产生多次 AI 请求。</small>
                  </div>
                  <button type="button" className="outline" disabled={generating}
                    onClick={()=>keyReady ? onOrganize(active) : onOpenSettings()}>
                    {generating ? notesTask.state.progress || '正在整理…' : !keyReady ? '去设置密钥' : active.notes?.length ? '重新整理资料' : 'AI 整理资料'}
                  </button>
                </div> : activeBank && <>
                <div className="card between note-generation-summary">
                  <div>
                    <h3>{activeBank.name} · 章节复习资料</h3>
                    <small>
                      {activeBank.notes?.length
                        ? `共 ${activeBank.notes.length} 章资料，可选择一章或多章重新整理`
                        : `共 ${chapterOptions.length} 个可选章节，每章调用一次 AI`}
                    </small>
                  </div>
                  <button
                    type="button"
                    className={activeBank.notes?.length ? 'outline' : 'solid'}
                    disabled={generating || !scopedGeneration.questions.length}
                    onClick={runGenerateNotes}
                  >
                    {generating ? <CharacterLoader size={16}/> : <Sparkles size={16} />}
                    {generating
                      ? 'AI 生成资料中…'
                      : activeBank.notes?.length
                        ? selectedChapterCount > 1
                          ? `重新生成资料（${selectedChapterCount} 章）`
                          : '重新生成资料'
                        : selectedChapterCount > 0 && selectedChapterCount < chapterOptions.length
                          ? `生成所选章节资料（${selectedChapterCount} 章）`
                          : 'AI 生成考点资料'}
                  </button>
                </div>

                {focus && !generating && notesTask.state.value && (
                  <p role="status" className="info-banner">{notesTask.state.value}</p>
                )}
                {focus && notesTask.state.error && <p role="alert" className="error-banner">{notesTask.state.error}</p>}
                {focus && error && (
                  <div className="soft-note between">
                    <span>{error}</span>
                    {!keyReady && <button className="link" onClick={onOpenSettings}>去设置密钥</button>}
                  </div>
                )}

                {chapterOptions.length > 0 && (
                  <section ref={scopeRef} className="card note-generation-panel" aria-label="资料生成范围与预览">
                    <details key={scopeKey}>
                      <summary>整理范围 · {selectedChapterCount === 1 ? scopedGeneration.sections[0] : `已选 ${selectedChapterCount} / ${chapterOptions.length} 章`}</summary>
                      <div className="stack">
                    <div className="between note-generation-head">
                      <div>
                        <small>只整理所选章节，其他章节保留原样。</small>
                      </div>
                      <div className="row">
                        <button
                          type="button"
                          className="link"
                          disabled={generating}
                          onClick={() => setSelectedSections(new Set(chapterOptions.map((option) => option.section)))}
                        >
                          全部章节
                        </button>
                        <button
                          type="button"
                          className="link"
                          disabled={generating || !selectedChapterCount}
                          onClick={() => setSelectedSections(new Set())}
                        >
                          清空
                        </button>
                      </div>
                    </div>
                    <div className="note-scope-list">
                      {chapterOptions.map((option) => {
                        const checked = selectedSections.has(option.section)
                        return (
                          <div key={option.section} className={checked ? 'note-scope-row selected' : 'note-scope-row'}>
                            <label className="note-scope-option">
                              <input
                                type="checkbox"
                                checked={checked}
                                disabled={generating}
                                aria-label={`选择章节：${option.section}`}
                                onChange={(event) => toggleGenerationSection(option.section, event.target.checked)}
                              />
                              <span>
                                <strong><MarkdownText text={option.section} copy={false}/></strong>
                                <small>
                                  {option.questionCount} 题 · {option.pageCount} 页资料 ·{' '}
                                  {option.hasExistingNote ? '将替换已有笔记' : '尚未生成'}
                                </small>
                              </span>
                            </label>
                            <button
                              type="button"
                              className="link"
                              disabled={generating}
                              aria-label={`仅选择本章：${option.section}`}
                              onClick={() => chooseOnlyGenerationSection(option.section)}
                            >
                              仅此章
                            </button>
                          </div>
                        )
                      })}
                    </div>
                    <div className="note-scope-preview" aria-live="polite">
                      {selectedChapterCount ? (
                        <>
                          <strong>
                            本次整理 {selectedChapterCount === chapterOptions.length
                              ? `全部 ${selectedChapterCount}`
                              : `${selectedChapterCount} / ${chapterOptions.length}`} 章
                          </strong>
                          <p className="muted">
                            仅传所选章节的 {scopedGeneration.questions.length} 道题与 {scopedGeneration.pages.length} 页资料中的必要片段，每章一次 AI 请求。
                          </p>
                          <div className="note-scope-tags">
                            {scopedGeneration.sections.slice(0, 12).map((section) => <span key={section}>{section}</span>)}
                            {selectedChapterCount > 12 && <span>另 {selectedChapterCount - 12} 章</span>}
                          </div>
                          <small>整理失败时保留该章原有笔记。</small>
                        </>
                      ) : (
                        <>
                          <strong>尚未选择章节</strong>
                          <p className="muted">请至少勾选一章。未选章节及其笔记、批注保持不变。</p>
                        </>
                      )}
                    </div>
                      </div>
                    </details>
                  </section>
                )}

                </>}
                {sortedActiveNotes.length ? (
                  <>
                    <div className="row chapter-tree-tools">
                      <button type="button" className="outline" onClick={() => setOpenChapters(new Set(sortedActiveNotes.map(n => n.section)))}>展开全部章节</button>
                      <button type="button" className="outline" onClick={() => setOpenChapters(new Set())}>折叠全部章节</button>
                    </div>
                    {sortedActiveNotes.map(note => {
                      const slot = 'chapter:' + note.section
                      const isFocusedSection = focus?.section === note.section
                      const opened = openChapters.has(note.section)
                      return <article key={active.id + ':' + note.section}
                        ref={node => { if (node) chapterRefs.current.set(note.section, node); else chapterRefs.current.delete(note.section) }}
                        className={isFocusedSection ? 'card note-card active-note stack' : 'card note-card stack'}>
                        <button type="button" className="note-tree-toggle" aria-expanded={opened} onClick={() => toggleChapter(note.section)}>
                          {opened ? <ChevronDown size={18}/> : <ChevronRight size={18}/>}
                          <span className="note-title"><MarkdownText text={note.section} copy={false}/></span>
                          <small>{note.topics.length} 个重点</small>
                        </button>
                        {opened && <>
                          <StudyScope onLookup={lookup} items={active.annotations?.[slot]} onSave={items => onAnnotate(activeBank ? {bankId:active.id} : {materialId:active.id},slot,items)}>
                            <ChapterKnowledgeMap note={note} sourceLinks={sourceLinks}/>
                            {note.trap && <div className="trap-box">
                              <strong><AlertTriangle size={15}/> 易错提醒</strong>
                              <PagedStudyText field="trap" text={note.trap} keywords={note.keywords}/>
                            </div>}
                            {note.code && <PagedStudyText field="code" text={note.code} code/>}
                          </StudyScope>
                          {sourceLinks(note.refs)}
                          <LinkedNoteCost rows={usage} ids={note.usageIds}/>
                          <StudyAiPanel replyLimit={replyLimit} key={active.id+':'+note.section} scope={JSON.stringify(['chapter-qa',ownerId,note.section])}
                            context={JSON.stringify({section:note.section,summary:note.summary,topics:note.topics,trap:note.trap,code:note.code})}
                            purpose="资料问答" ready={keyReady} openSettings={onOpenSettings} bankId={ownerId} onReturnToMaterial={()=>returnToMaterial(chapterRefs.current.get(note.section))}/>
                        </>}
                      </article>
                    })}
                  </>
                ) : (
                  <div className="card empty-state">
                    <p className="muted">
                      {activeBank ? '该题库还没有结构化章节资料。确认整理范围后点击生成按钮。' : '原文已保存在资料库。整理后可在这里查看章节笔记和思维导图。'}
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
                    {activeDoc.materialId && <button className="link" onClick={()=>{setSelectedBankId(activeDoc.materialId!);setMode('notes')}}>查看或整理章节笔记</button>}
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
                        ref={node=>{sourcePageRef.current=node;if(isCited&&focus?.pageIds[0]===p.id)highlightRef.current=node}}
                        className={isCited ? 'extract cited material-page-anchor' : 'extract material-page-anchor'}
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
                          <PagedStudyText field="page" text={p.text} label="原文分段目标页码"/>
                        </StudyScope>
                        <StudyAiPanel replyLimit={replyLimit} key={activeDoc.key+':'+p.id} scope={JSON.stringify(['page-qa',activeDoc.bank?.usageId,activeDoc.key,p.id])} context={p.label+'\n'+p.text} purpose="资料问答" ready={keyReady} openSettings={onOpenSettings} bankId={activeDoc.bank?.usageId??activeDoc.bank?.id} onReturnToMaterial={()=>returnToMaterial(sourcePageRef.current)}/>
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
                                  #{qi + 1} {types[q.type]} · <MarkdownText text={q.stem.slice(0,22)} copy={false}/>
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
