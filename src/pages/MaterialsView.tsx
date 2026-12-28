import { useMaterialReader } from '../hooks/useMaterialReader.ts'
import { useMaterialFiles } from '../hooks/useMaterialFiles.ts'
import { useMaterialCatalog } from '../hooks/useMaterialCatalog.ts'
import { ChapterGeneration } from '../components/materials/ChapterGeneration.tsx'
import { ChapterList } from '../components/materials/ChapterList.tsx'
import { useChapterGeneration } from '../hooks/useChapterGeneration.ts'
import type { ReplyLimitControl } from '../type/settings.ts'
import type { Bank } from '../type/quiz.ts'
import type { Usage } from '../type/usage.ts'
import type { MaterialDoc, MaterialFocus, ChapterNote, DocEntry } from '../type/materials.ts'
import type { Annotation } from '../type/reading.ts'
import { useMemo, useState, useRef, useEffect } from 'react'
import { sourceId } from '../features/materials/catalog.ts'
import { compareNatural } from '../core/sections.ts'
import { MaterialPicker } from '../components/materials/MaterialPicker.tsx'
import { androidFolder, accept, fromFiles } from '../features/import/picker.ts'
import { ArrowLeft, FileUp, FolderOpen, Link2, Sparkles, FileText, Search } from 'lucide-react'
import { CharacterLoader } from '../components/themes/Motion.tsx'
import { MaterialSearchResults } from '../components/materials/MaterialSearchResults.tsx'
import { MaterialFileReader } from '../components/materials/MaterialFileReader.tsx'

export function MaterialsView({
  replyLimit,
  banks,
  usage = [],
  materials,
  openedMaterial,
  onOrganize,
  focus,
  keyReady,
  onClearFocus,
  onReturnToQuestion,
  backLabel,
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
  usage?: Usage[]
  openedMaterial?: { id: string; fileKey?: string }
  onOrganize: (doc: MaterialDoc) => void
  materials: MaterialDoc[]
  focus: MaterialFocus | null
  keyReady: boolean
  onClearFocus: () => void
  backLabel: string
  onReturnToQuestion: () => void
  onAddMaterials: (docs: MaterialDoc[]) => void
  onDeleteMaterial: (id: string) => void
  onSaveNotes: (bankId: string, update: (previous?: ChapterNote[]) => ChapterNote[]) => void
  onAnnotate: (owner: { bankId?: string; materialId?: string }, slot: string, items: Annotation[]) => void
  onOpenQuestion: (bank: Bank, index: number) => void
  onOpenSettings: () => void
  onLookup: (text: string, owner?: Bank) => void
}) {
  const [search, setSearch] = useState('')
  const { groups, sources, entries, query, noteHits, fileHits } = useMaterialCatalog(
    banks,
    materials,
    focus,
    search,
  )
  const initialDoc = sources.find((doc) => doc.id === openedMaterial?.id)
  const initialNotes = initialDoc
    ? !openedMaterial?.fileKey
    : banks.length || sources.some((s) => s.notes?.length)
  const [mode, setMode] = useState<'notes' | 'files'>(
    (focus ? focus.chapter : initialNotes) ? 'notes' : 'files',
  )
  const [selectedBankId, setSelectedBankId] = useState(
    focus?.bankId || initialDoc?.id || sources.find((s) => s.notes?.length)?.id || sources[0]?.id || '',
  )
  const [openChapters, setOpenChapters] = useState<Set<string>>(new Set())
  const chapterRefs = useRef(new Map<string, HTMLElement>())
  const [jump, setJump] = useState({ id: '', seq: 0 })
  const [selectedKey, setSelectedKey] = useState(focus ? '' : (openedMaterial?.fileKey ?? ''))
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  function returnToMaterial(el?: HTMLElement | null) {
    el?.scrollIntoView({
      block: 'start',
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
    })
  }

  useEffect(() => {
    if (focus) {
      setMode(focus.chapter ? 'notes' : 'files')
      setSelectedBankId(focus.bankId)
    }
  }, [focus])

  const current =
    groups.find(
      (g) => g.sources.some((s) => s.id === selectedBankId) && (mode === 'notes' || g.files.length),
    ) ?? groups.find((g) => mode === 'notes' || g.files.length)
  const active = current?.sources.find((s) => s.id === selectedBankId) ?? current?.sources[0]
  const activeBank = active && 'questions' in active ? active : undefined
  const ownerId = activeBank?.usageId ?? active?.id
  const generation = useChapterGeneration({
    activeBank,
    ownerId,
    focus,
    keyReady,
    onSaveNotes,
    setInfo,
    setError,
  })
  const { notesTask, generating } = generation

  const sortedActiveNotes = useMemo(
    () =>
      active?.notes
        ? [...active.notes]
            .filter((n) => !focus?.chapter || n.section === focus.section)
            .sort((a, b) => compareNatural(a.section, b.section))
        : [],
    [active, focus],
  )

  useEffect(() => {
    if (mode !== 'notes') return
    const target =
      sortedActiveNotes.find((n) => n.section === (focus?.section || jump.id))?.section ||
      sortedActiveNotes[0]?.section
    setOpenChapters(new Set(target ? [target] : []))
    if (target && (focus?.section || jump.id === target)) {
      requestAnimationFrame(() => chapterRefs.current.get(target)?.scrollIntoView({ block: 'start' }))
    }
  }, [active?.id, mode, focus?.section, jump.seq, sortedActiveNotes.length])

  const activeKey = useMemo(() => {
    if (focus) {
      if (focus.chapter && selectedKey && entries.some((e) => e.key === selectedKey)) return selectedKey
      const target =
        entries.find((e) => e.bank?.id === focus.bankId && e.file === focus.file) ||
        entries.find((e) => e.bank?.id === focus.bankId && e.pages.some((p) => focus.pageIds.includes(p.id)))
      if (target) return target.key
    }
    const owned = current?.files.filter((e) => sourceId(e) === active?.id) ?? []
    return owned.find((e) => e.key === selectedKey)?.key ?? owned[0]?.key ?? ''
  }, [entries, focus, selectedKey, current, active])

  const activeDoc = entries.find((e) => e.key === activeKey)
  const reader = useMaterialReader(activeDoc, jump, focus)
  function selectSource(id: string, file?: DocEntry) {
    setSelectedBankId(id)
    setSelectedKey(file?.key ?? '')
    setJump((j) => ({ id: '', seq: j.seq + 1 }))
    setInfo('')
  }
  const picker = current && (!focus || focus.chapter) && (
    <MaterialPicker
      key={mode + current.id}
      groups={groups}
      current={current}
      file={activeDoc}
      notes={mode === 'notes'}
      focused={!!focus}
      onSelect={selectSource}
    />
  )
  const lookup = (text: string) => onLookup(text, mode === 'notes' ? activeBank : activeDoc?.bank)

  const { reading, ingest, pickFolder } = useMaterialFiles(
    materials,
    entries,
    (docs) => {
      onAddMaterials(docs)
      setSearch('')
      selectSource(docs[0].id)
      setMode('files')
    },
    setInfo,
    setError,
  )

  function sourceLinks(refs: string[] = []) {
    const links = refs.flatMap((id) => {
      const doc = entries.find(
        (e) => (e.bank?.id ?? e.materialId) === active?.id && e.pages.some((p) => p.id === id),
      )
      const page = doc?.pages.find((p) => p.id === id)
      return doc && page ? [{ doc, page }] : []
    })
    if (!links.length) return null
    return (
      <details className="note-sources">
        <summary>原文出处（{links.length}）</summary>
        <div className="row">
          {links.map(({ doc, page }) => (
            <button
              type="button"
              className="link"
              key={page.id}
              onClick={() => {
                setSelectedKey(doc.key)
                setJump((j) => ({ id: page.id, seq: j.seq + 1 }))
                setMode('files')
              }}
            >
              {page.label || page.id}
            </button>
          ))}
        </div>
      </details>
    )
  }
  const totalNotes = sources.reduce((s, b) => s + (b.notes?.length || 0), 0)

  return (
    <div className="page-view materials-view">
      {!focus && (
        <div className="page-head between">
          <div className="row">
            <button className="outline" onClick={onReturnToQuestion}>
              <ArrowLeft />
              {backLabel}
            </button>
            <div>
              <h1 data-pose="read">资料库</h1>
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
        </div>
      )}
      {focus && (
        <div className="source-back">
          <button className="solid" onClick={onReturnToQuestion}>
            <ArrowLeft />
            {backLabel}
          </button>
        </div>
      )}
      {focus && (
        <div className="scope-banner between">
          <span>
            <Link2 size={15} /> {focus.chapter ? '本章资料' : '题目出处'} ·{' '}
            <b>{focus.chapter ? focus.section : focus.file.split('/').pop()}</b>
            {focus.section && !focus.chapter ? ` · ${focus.section}` : ''}
          </span>
          <div className="row">
            <button className="link" onClick={() => setMode(mode === 'files' ? 'notes' : 'files')}>
              {mode === 'files' ? '看本章考点资料' : '看原始出处页'}
            </button>
            {!focus.chapter && (
              <button className="link" onClick={onClearFocus}>
                取消高亮
              </button>
            )}
          </div>
        </div>
      )}

      {!focus && (
        <>
          <div className="mode manage-tabs" role="tablist" aria-label="资料库视图">
            <button
              role="tab"
              data-pose="chat"
              aria-selected={mode === 'notes'}
              aria-pressed={mode === 'notes'}
              onClick={() => setMode('notes')}
            >
              <Sparkles size={16} />
              AI 章节（{totalNotes} 章）
            </button>
            <button
              role="tab"
              data-pose="books"
              aria-selected={mode === 'files'}
              aria-pressed={mode === 'files'}
              onClick={() => setMode('files')}
            >
              <FileText size={16} />
              原始文件（{entries.length} 份）
            </button>
          </div>

          {reading && (
            <div className="card row" role="status">
              <CharacterLoader size={30} />
              <span>{reading}</span>
            </div>
          )}
          {(info || notesTask.state.value) && !generating && (
            <p role="status" className="info-banner">
              {info || notesTask.state.value}
            </p>
          )}
          {notesTask.state.error && (
            <p role="alert" className="error-banner">
              {notesTask.state.error}
            </p>
          )}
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

          <div className="mat-search-bar">
            <Search size={18} className="muted" />
            <input
              aria-label="全文搜索"
              placeholder="搜索全部章节和原文"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            {search && (
              <button className="link" onClick={() => setSearch('')}>
                清空
              </button>
            )}
            <button
              className="link"
              onPointerDown={(e) => e.preventDefault()}
              onClick={() => lookup(document.getSelection()?.toString() ?? '')}
            >
              查单词
            </button>
          </div>
        </>
      )}
      {query ? (
        <MaterialSearchResults
          search={search}
          query={query}
          noteHits={noteHits}
          fileHits={fileHits}
          onOpenNote={(bankId, section) => {
            setSearch('')
            setJump({ id: section, seq: jump.seq + 1 })
            setSelectedBankId(bankId)
            setMode('notes')
          }}
          onOpenFile={(doc, pageId) => {
            setSearch('')
            onClearFocus()
            setJump({ id: pageId, seq: jump.seq + 1 })
            setSelectedBankId(sourceId(doc))
            setSelectedKey(doc.key)
            setMode('files')
          }}
        />
      ) : mode === 'notes' && !sources.length ? (
        <p className="card empty-state">还没有资料。可导入讲义或题库，再整理章节笔记。</p>
      ) : mode === 'notes' ? (
        <div className={focus || !picker ? 'stack' : 'materials-grid'}>
          {picker}
          <section className="stack">
            {active && (
              <>
                {'addedAt' in active ? (
                  <div className="card between note-generation-summary">
                    <div>
                      <button
                        type="button"
                        className="link"
                        onClick={() => {
                          setMode('files')
                        }}
                      >
                        查看原文 · {active.pages.length} 页
                      </button>
                      <small>
                        {current && current.sources.length > 1
                          ? '仅整理当前文件，可能分批调用 AI。'
                          : '按篇幅分批整理，可能多次调用 AI。'}
                      </small>
                    </div>
                    <button
                      type="button"
                      className="outline"
                      disabled={generating}
                      onClick={() => (keyReady ? onOrganize(active) : onOpenSettings())}
                    >
                      {generating
                        ? notesTask.state.progress || '正在整理…'
                        : !keyReady
                          ? '去设置密钥'
                          : active.notes?.length
                            ? '重新整理资料'
                            : 'AI 整理资料'}
                    </button>
                  </div>
                ) : (
                  activeBank && (
                    <ChapterGeneration
                      generation={generation}
                      activeBank={activeBank}
                      focus={focus}
                      error={error}
                      keyReady={keyReady}
                      onOpenSettings={onOpenSettings}
                    />
                  )
                )}
                {sortedActiveNotes.length ? (
                  <ChapterList
                    active={active}
                    sortedActiveNotes={sortedActiveNotes}
                    focus={focus}
                    openChapters={openChapters}
                    setOpenChapters={setOpenChapters}
                    chapterRefs={chapterRefs}
                    lookup={lookup}
                    sourceLinks={sourceLinks}
                    replyLimit={replyLimit}
                    usage={usage}
                    keyReady={keyReady}
                    onOpenSettings={onOpenSettings}
                    returnToMaterial={returnToMaterial}
                    onAnnotate={onAnnotate}
                  />
                ) : (
                  <div className="card empty-state">
                    <p className="muted">
                      {activeBank
                        ? '该题库还没有结构化章节资料。确认整理范围后点击生成按钮。'
                        : '原文已保存在资料库。整理后可在这里查看章节笔记和思维导图。'}
                    </p>
                  </div>
                )}
              </>
            )}
          </section>
        </div>
      ) : (
        <div className={focus || !picker ? 'stack' : 'materials-grid'}>
          {picker}
          <MaterialFileReader
            activeDoc={activeDoc}
            activeId={active?.id}
            activeName={active?.name}
            canDelete={Boolean(activeDoc?.materialId && active && current)}
            deleteScopeLabel={
              current && active && current.files.filter((f) => f.materialId === active.id).length > 1
                ? '整组文件'
                : '原文'
            }
            focus={focus}
            reader={reader}
            replyLimit={replyLimit}
            keyReady={keyReady}
            onOpenNotes={(materialId) => {
              setSelectedBankId(materialId)
              setMode('notes')
            }}
            onDeleteMaterial={onDeleteMaterial}
            onLookup={lookup}
            onAnnotate={onAnnotate}
            onOpenSettings={onOpenSettings}
            onOpenQuestion={onOpenQuestion}
            onReturnToMaterial={returnToMaterial}
          />
        </div>
      )}
    </div>
  )
}
