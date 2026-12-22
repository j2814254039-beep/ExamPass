import { useEffect, useRef, useState } from 'react'
import {
  ArrowLeft,
  BookMarked,
  Check,
  ChevronRight,
  FileText,
  FileUp,
  FolderOpen,
  Layers,
  LoaderCircle,
  RotateCcw,
  Sparkles,
  Square,
  Trash2,
  Upload,
} from 'lucide-react'
import { KeyForm, Sources, message, type KeyProps } from './Panels.tsx'
import { processJob } from './ai.ts'
import {
  combine,
  prepare,
  type Job,
  type Mode,
  type Plan,
  type Result,
  type Strategy,
} from './batch.ts'
import { textPages } from './files.ts'
import {
  accept,
  androidFolder,
  chooseAndroidFolder,
  dropped,
  fromFiles,
  readDocuments,
  releaseFolder,
  type Picked,
  type SourceDoc,
} from './picker.ts'
import { localExtract, types, type Bank, type Page } from './quiz.ts'

const format =
  '1. 栈的特点是什么？\nA. 先进先出\nB. 后进先出\n答案：B\n解析：最后进入栈的元素最先被移除。'

type JobState =
  | { status: 'pending' }
  | { status: 'running' }
  | { status: 'done'; result: Result }
  | { status: 'error'; error: string }

function flattenPages(docs: SourceDoc[], pasted: string, skip: Set<string>, pastedName: string): Page[] {
  const out: Page[] = []
  let seq = 0
  for (const doc of docs) {
    if (doc.error) continue
    for (const p of doc.pages) {
      if (!p.text || skip.has(`${doc.path}::${p.id}`)) continue
      out.push({ ...p, id: 'P' + ++seq, file: doc.path })
    }
  }
  if (pasted.trim()) {
    for (const p of textPages(pasted)) {
      if (!p.text) continue
      out.push({ ...p, id: 'P' + ++seq, file: pastedName })
    }
  }
  return out
}

function docChars(doc: SourceDoc) {
  return doc.pages.reduce((s, p) => s + p.text.length, 0)
}

export function ImportView({
  keys,
  close,
  add,
  onBusy,
}: {
  keys: KeyProps
  close: () => void
  add: (b: Bank) => void
  onBusy?: (busy: boolean) => void
}) {
  const [name, setName] = useState('')
  const [docs, setDocs] = useState<SourceDoc[]>([])
  const [pasted, setPasted] = useState('')
  const [skip, setSkip] = useState<Set<string>>(() => new Set())
  const [mode, setMode] = useState<Mode>('original')
  const [strategy, setStrategy] = useState<Strategy>('combined')
  const [split, setSplit] = useState(true)
  const [count, setCount] = useState(10)
  const [extra, setExtra] = useState('')
  const [templates, setTemplates] = useState<SourceDoc[]>([])
  const [templateText, setTemplateText] = useState('')
  const [reading, setReading] = useState('')
  const [running, setRunning] = useState(false)
  const [jobs, setJobs] = useState<Job[]>([])
  const [states, setStates] = useState<JobState[]>([])
  const [activePlan, setActivePlan] = useState<Plan | null>(null)
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  const [preview, setPreview] = useState<Bank | null>(null)
  const [notice, setNotice] = useState('')
  const stopRef = useRef(false)

  const busy = !!reading || running
  useEffect(() => {
    onBusy?.(busy)
  }, [busy, onBusy])
  useEffect(() => {
    return () => {
      stopRef.current = true
      releaseFolder()
    }
  }, [])

  const contentPages = flattenPages(docs, pasted, skip, '粘贴的资料')
  const templatePages = flattenPages(templates, templateText, new Set(), '粘贴的模板')
  const contentChars = contentPages.reduce((s, p) => s + p.text.length, 0)
  const templateChars = templatePages.reduce((s, p) => s + p.text.length, 0)
  const validDocs = docs.filter((d) => !d.error)
  const sourceFiles = new Set(contentPages.map((p) => p.file).filter(Boolean)).size
  const isStyle = mode === 'style'
  const templateOnly = isStyle && contentPages.length === 0
  const effectiveChars =
    strategy === 'combined'
      ? (templateOnly ? templateChars : contentChars) + (isStyle && !templateOnly ? templateChars : 0)
      : 0
  const combinedTooLong = strategy === 'combined' && effectiveChars > 40000

  async function ingest(picked: Picked[], target: 'content' | 'template') {
    if (!picked.length || busy) return
    stopRef.current = false
    setError('')
    setInfo('')
    setReading('正在读取文件…')
    try {
      const current = target === 'content' ? docs : templates
      const { docs: added, ignored } = await readDocuments(
        picked,
        current,
        (s) => setReading(s),
        () => stopRef.current,
      )
      if (target === 'content') {
        const next = [...docs, ...added]
        setDocs(next)
        if (!name && added.length) {
          const first = added.find((d) => !d.error)?.path || added[0].path
          setName(
            next.length > 1
              ? first.split('/')[0].replace(/\.[^.]+$/, '') + ` 等 ${next.length} 份资料`
              : first.split('/').pop()!.replace(/\.[^.]+$/, ''),
          )
        }
        if (strategy === 'combined') {
          const total = next.reduce((s, d) => s + docChars(d), 0)
          if (total > 35000) {
            setStrategy('separate')
            setInfo('资料字数较多，已自动切换为「逐文件调用 AI（含大文件分段）」以便稳定出题。')
          }
        }
      } else {
        setTemplates((prev) => [...prev, ...added])
      }
      if (ignored) setInfo(`已忽略 ${ignored} 个不支持或重复的文件。`)
    } catch (e) {
      setError(message(e))
    } finally {
      setReading('')
      releaseFolder()
    }
  }

  async function pickFolder(target: 'content' | 'template') {
    if (!androidFolder || busy) return
    setError('')
    setInfo('')
    try {
      const picked = await chooseAndroidFolder()
      if (picked.length) await ingest(picked, target)
    } catch (e) {
      setError(message(e))
    }
  }

  function removeDoc(path: string, target: 'content' | 'template') {
    if (target === 'content') {
      setDocs((prev) => prev.filter((d) => d.path !== path))
      setSkip((prev) => new Set(Array.from(prev).filter((k) => !k.startsWith(path + '::'))))
    } else {
      setTemplates((prev) => prev.filter((d) => d.path !== path))
    }
  }

  function togglePage(docPath: string, pageId: string, checked: boolean) {
    const key = `${docPath}::${pageId}`
    setSkip((prev) => {
      const next = new Set(prev)
      if (checked) next.delete(key)
      else next.add(key)
      return next
    })
  }

  function defaultBankName() {
    if (name.trim()) return name.trim()
    if (validDocs.length === 1) return validDocs[0].path.split('/').pop()!.replace(/\.[^.]+$/, '')
    if (validDocs.length > 1) return `${validDocs[0].path.split('/').pop()!.replace(/\.[^.]+$/, '')} 等 ${validDocs.length} 份`
    if (isStyle && templates.length) return templates[0].path.split('/').pop()!.replace(/\.[^.]+$/, '') + ' · 仿题'
    return '复习练习'
  }

  function defaultFileLabel() {
    if (validDocs.length === 1) return validDocs[0].path
    if (validDocs.length > 1) return `${validDocs.length} 份资料`
    if (templateOnly) return templates.length ? `${templates.length} 份模板` : '粘贴的模板'
    return '粘贴的资料'
  }

  function finalize(jobList: Job[], resultMap: Map<number, Result>, plan: Plan) {
    const combined = combine(jobList, resultMap, plan)
    if (!combined.questions.length) {
      const reasons = [
        combined.notice,
        ...combined.review.slice(0, 4).map((r) => r.refs.join('、') + ' ' + r.reason),
      ]
        .filter(Boolean)
        .join(' ')
      setError(reasons || '没有生成可练习的题目。请检查资料内容、模板或放宽要求后重试。')
      return
    }
    setPreview({
      id: crypto.randomUUID(),
      name: defaultBankName(),
      file: defaultFileLabel(),
      entries: {},
      index: 0,
      pages: combined.pages,
      questions: combined.questions,
      review: combined.review,
    })
    setNotice(combined.notice)
  }

  async function executeJobs(jobList: Job[], plan: Plan, initial: JobState[]) {
    stopRef.current = false
    setRunning(true)
    setError('')
    const nextStates = [...initial]
    setStates(nextStates)
    const results = new Map<number, Result>()
    nextStates.forEach((s, i) => {
      if (s.status === 'done') results.set(i, s.result)
    })
    const perJobCount =
      plan.strategy === 'separate' && plan.mode === 'style'
        ? Math.max(1, Math.ceil(plan.count / jobList.length))
        : plan.count

    for (let i = 0; i < jobList.length; i++) {
      if (stopRef.current) break
      if (nextStates[i].status === 'done') continue
      nextStates[i] = { status: 'running' }
      setStates([...nextStates])
      try {
        const res = await processJob(jobList[i], plan.mode, perJobCount, plan.notes)
        results.set(i, res)
        nextStates[i] = { status: 'done', result: res }
      } catch (e) {
        nextStates[i] = { status: 'error', error: message(e) }
      }
      setStates([...nextStates])
    }
    setRunning(false)

    const allDone = nextStates.every((s) => s.status === 'done')
    if (allDone && results.size) {
      finalize(jobList, results, plan)
    } else if (results.size === 0) {
      const firstErr = nextStates.find((s) => s.status === 'error')
      if (firstErr && firstErr.status === 'error') setError(firstErr.error)
      else if (stopRef.current) setError('已停止任务。')
    }
  }

  const doneCount = states.filter((s) => s.status === 'done').length
  const failedCount = states.filter((s) => s.status === 'error').length
  const countInvalid = mode !== 'original' && (!Number.isInteger(count) || count < 1 || count > 50)
  const blockReason = !keys.ready
    ? '请先填写 DeepSeek API Key 并点击「保存」。'
    : isStyle && templatePages.length === 0
      ? '请先添加至少一份风格模板文件或粘贴样题。'
      : !isStyle && contentPages.length === 0
        ? '请先导入学习资料文件或粘贴文字内容。'
        : combinedTooLong
          ? `当前合并字数 ${effectiveChars.toLocaleString()} 字，超过单次 40,000 字上限，请切换为「逐文件调用 AI」或减少页数。`
          : countInvalid
            ? '请输入 1～50 之间的目标题数。'
            : ''

  async function runAI() {
    if (busy) return
    if (blockReason) {
      setError(blockReason)
      if (!keys.ready) (document.getElementById('secret') as HTMLInputElement | null)?.focus()
      return
    }
    setError('')
    const plan: Plan = {
      mode,
      strategy,
      split,
      count,
      notes: extra.trim(),
      templates: templatePages,
    }
    const jobList = prepare(contentPages, plan)
    if (!jobList.length) {
      setError(isStyle ? '请先提供至少一份风格模板。' : '请先导入文件或粘贴学习资料。')
      return
    }
    setJobs(jobList)
    setActivePlan(plan)
    const initial: JobState[] = jobList.map(() => ({ status: 'pending' }))
    await executeJobs(jobList, plan, initial)
  }

  async function retryFailed() {
    if (!activePlan || !jobs.length || busy) return
    const next = states.map((s) => (s.status === 'error' ? ({ status: 'pending' } as JobState) : s))
    await executeJobs(jobs, activePlan, next)
  }

  function finishPartial() {
    if (!activePlan || !jobs.length) return
    const results = new Map<number, Result>()
    states.forEach((s, i) => {
      if (s.status === 'done') results.set(i, s.result)
    })
    finalize(jobs, results, activePlan)
  }

  function runLocal() {
    if (!contentPages.length || busy) return
    setError('')
    try {
      const result = localExtract(contentPages)
      if (!result.questions.length) {
        const reasons = [
          result.notice,
          ...result.review.slice(0, 4).map((r) => r.refs.join('、') + ' ' + r.reason),
        ]
          .filter(Boolean)
          .join(' ')
        throw Error(
          reasons || '未发现带答案的规范题目。请参照格式示例，或使用 DeepSeek 智能识别。',
        )
      }
      setPreview({
        id: crypto.randomUUID(),
        name: defaultBankName(),
        file: defaultFileLabel(),
        entries: {},
        index: 0,
        pages: contentPages,
        questions: result.questions,
        review: result.review,
      })
      setNotice(result.notice)
    } catch (e) {
      setError(message(e))
    }
  }

  if (preview) {
    const originals = preview.questions.filter((q) => q.source.kind === 'original').length
    const derived = preview.questions.length - originals
    return (
      <div className="page-view">
        <div className="page-head between">
          <div className="row">
            <button className="outline" onClick={() => setPreview(null)}>
              <ArrowLeft />
              返回修改
            </button>
            <div>
              <h1>核对题目</h1>
              <p className="muted">保存前检查题目、答案、解析与原文出处</p>
            </div>
          </div>
          <button className="solid" onClick={() => add(preview)}>
            保存并练习
            <ChevronRight />
          </button>
        </div>

        <div className="stat-grid">
          <div className="card stat">
            <span className="muted">总题数</span>
            <strong>{preview.questions.length}</strong>
          </div>
          <div className="card stat">
            <span className="muted">课件原题</span>
            <strong>{originals}</strong>
          </div>
          <div className="card stat">
            <span className="muted">非原题 / 仿题</span>
            <strong>{derived}</strong>
          </div>
          <div className="card stat">
            <span className="muted">待核对提醒</span>
            <strong>{preview.review.length}</strong>
          </div>
        </div>

        <div className="card stack">
          <label className="field">
            题库名称
            <input
              value={preview.name}
              maxLength={80}
              onChange={(e) => setPreview({ ...preview, name: e.target.value })}
            />
          </label>
          {notice && <p className="muted">{notice}</p>}
          {preview.review.map((r, i) => (
            <div key={i} className="warning">
              {r.refs.length ? r.refs.join('、') + ' · ' : ''}
              {r.reason}
            </div>
          ))}
        </div>

        <div className="card stack">
          <h3>题目清单（{preview.questions.length} 道）</h3>
          {preview.questions.map((q, i) => (
            <details key={i} className="preview-q" open={i < 3}>
              <summary>
                <span className="badge">{types[q.type]}</span>{' '}
                {q.source.kind === 'derived' && <span className="badge derived">非原题</span>}{' '}
                {i + 1}. {q.stem}
              </summary>
              <div className="preview-body stack">
                {q.type === 'matching' && q.left && (
                  <p className="muted">
                    配对项：{q.left.map((l) => `${l.id}. ${l.text}`).join('；')}
                  </p>
                )}
                {q.options.length > 0 && (
                  <p>{q.options.map((o) => `${o.id}. ${o.text}`).join('　')}</p>
                )}
                <p>
                  <b>参考答案：</b>
                  {q.answer.values
                    .map((v, idx) => (q.type === 'matching' ? q.left![idx].id + ' → ' + v : v))
                    .join('、')}
                </p>
                <p>
                  <b>解析：</b>
                  {q.explanation.text}
                </p>
                <Sources bank={preview} q={q} answered={true} />
              </div>
            </details>
          ))}
        </div>

        <div className="page-foot between">
          <button className="outline" onClick={() => setPreview(null)}>
            返回修改
          </button>
          <button className="solid" onClick={() => add(preview)}>
            保存并练习
            <ChevronRight />
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="page-view">
      <div className="page-head between">
        <div className="row">
          <button className="outline" disabled={busy} onClick={close}>
            <ArrowLeft />
            返回练习
          </button>
          <div>
            <h1>导入资料与出题</h1>
            <p className="muted">支持多文件、文件夹批量导入、逐文件处理以及按模板风格出题</p>
          </div>
        </div>
      </div>

      <fieldset className="import-grid" disabled={busy}>
        <div className="stack">
          <section className="card stack">
            <div className="between">
              <h3>
                <FileText />
                学习资料
              </h3>
              <span className="muted">
                {validDocs.length} 个文件 · {contentPages.length} 页 · {contentChars.toLocaleString()} 字
              </span>
            </div>

            <div
              className="upload"
              onDragOver={(e) => e.preventDefault()}
              onDrop={async (e) => {
                e.preventDefault()
                if (!busy) await ingest(await dropped(e.dataTransfer), 'content')
              }}
            >
              <FileUp />
              <strong>拖拽文件或整个文件夹到这里</strong>
              <small>支持 PPTX、文字版 PDF、DOCX、TXT、MD · 单文件最大 40 MB</small>
              <div className="row upload-btns">
                <label className="solid picker-btn">
                  选择文件
                  <input
                    aria-label="选择文件"
                    type="file"
                    multiple
                    accept={accept}
                    onChange={(e) => {
                      if (e.target.files?.length) ingest(fromFiles(e.target.files), 'content')
                      e.target.value = ''
                    }}
                  />
                </label>
                {androidFolder ? (
                  <button
                    type="button"
                    className="outline"
                    onClick={() => pickFolder('content')}
                  >
                    <FolderOpen size={17} />
                    选择文件夹
                  </button>
                ) : (
                  <label className="outline picker-btn">
                    <FolderOpen size={17} />
                    选择文件夹
                    <input
                      aria-label="选择文件夹"
                      type="file"
                      multiple
                      {...({ webkitdirectory: '', directory: '' } as Record<string, string>)}
                      onChange={(e) => {
                        if (e.target.files?.length) ingest(fromFiles(e.target.files), 'content')
                        e.target.value = ''
                      }}
                    />
                  </label>
                )}
              </div>
            </div>

            {docs.length > 0 && (
              <div className="doc-list stack">
                <div className="between">
                  <small>已导入资料（{docs.length}）</small>
                  <button
                    type="button"
                    className="link"
                    onClick={() => {
                      setDocs([])
                      setSkip(new Set())
                    }}
                  >
                    清空文件
                  </button>
                </div>
                {docs.map((doc) => {
                  const selectedInDoc = doc.pages.filter(
                    (p) => p.text && !skip.has(`${doc.path}::${p.id}`),
                  ).length
                  return (
                    <div key={doc.path} className={doc.error ? 'doc-item bad-item' : 'doc-item'}>
                      <div className="between">
                        <div className="doc-meta">
                          <strong>{doc.path}</strong>
                          <small>
                            {doc.error
                              ? doc.error
                              : `已选 ${selectedInDoc} / ${doc.pages.length} 页 · ${docChars(doc).toLocaleString()} 字`}
                          </small>
                        </div>
                        <button
                          type="button"
                          className="icon"
                          aria-label={'移除 ' + doc.path}
                          onClick={() => removeDoc(doc.path, 'content')}
                        >
                          <Trash2 />
                        </button>
                      </div>
                      {!doc.error && doc.pages.length > 0 && (
                        <details>
                          <summary>核对并选择范围（{selectedInDoc} / {doc.pages.length} 页）</summary>
                          <div className="stack">
                            {doc.pages.map((p) => (
                              <label key={p.id} className="row excerpt">
                                <input
                                  type="checkbox"
                                  disabled={!p.text}
                                  checked={!!p.text && !skip.has(`${doc.path}::${p.id}`)}
                                  onChange={(e) => togglePage(doc.path, p.id, e.target.checked)}
                                />
                                <span>
                                  <b>{p.label}</b>　{p.text || '未识别到文字'}
                                </span>
                              </label>
                            ))}
                          </div>
                        </details>
                      )}
                    </div>
                  )
                })}
              </div>
            )}

            <label className="field">
              或粘贴课件、笔记与原题文字
              <textarea
                placeholder="可直接粘贴文字，也可以和上方已选文件一起使用…"
                value={pasted}
                onChange={(e) => setPasted(e.target.value)}
              />
            </label>
          </section>

          {isStyle && (
            <section className="card stack template-card">
              <div className="between">
                <h3>
                  <Sparkles />
                  出题风格模板（1～多份）
                </h3>
                <span className="muted">
                  {templates.filter((t) => !t.error).length} 个文件 · {templatePages.length} 段 ·{' '}
                  {templateChars.toLocaleString()} 字
                </span>
              </div>
              <p className="muted">
                上传 1 份到多份往年试卷、样题或练习作为风格参考。AI 会分析其题型比例、口吻、难度与评分要求并生成同类新题，不会照搬模板原题。
                {templateOnly
                  ? ' 当前未提供独立学习资料，将直接依据模板中的知识范围仿写新题。'
                  : ' 知识点与答案严格依据上方学习资料。'}
              </p>

              <div
                className="upload compact"
                onDragOver={(e) => e.preventDefault()}
                onDrop={async (e) => {
                  e.preventDefault()
                  if (!busy) await ingest(await dropped(e.dataTransfer), 'template')
                }}
              >
                <FileUp />
                <span>拖拽或选择 1～多份模板文件</span>
                <div className="row upload-btns">
                  <label className="outline picker-btn">
                    添加模板文件
                    <input
                      aria-label="选择模板文件"
                      type="file"
                      multiple
                      accept={accept}
                      onChange={(e) => {
                        if (e.target.files?.length) ingest(fromFiles(e.target.files), 'template')
                        e.target.value = ''
                      }}
                    />
                  </label>
                  {androidFolder && (
                    <button
                      type="button"
                      className="outline"
                      onClick={() => pickFolder('template')}
                    >
                      <FolderOpen size={17} />
                      模板文件夹
                    </button>
                  )}
                </div>
              </div>

              {templates.length > 0 && (
                <div className="doc-list stack">
                  {templates.map((doc) => (
                    <div key={doc.path} className={doc.error ? 'doc-item bad-item' : 'doc-item'}>
                      <div className="between">
                        <div className="doc-meta">
                          <strong>{doc.path}</strong>
                          <small>
                            {doc.error
                              ? doc.error
                              : `${doc.pages.length} 页 · ${docChars(doc).toLocaleString()} 字`}
                          </small>
                        </div>
                        <button
                          type="button"
                          className="icon"
                          aria-label={'移除模板 ' + doc.path}
                          onClick={() => removeDoc(doc.path, 'template')}
                        >
                          <Trash2 />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <label className="field">
                或粘贴样题模板文字
                <textarea
                  placeholder="粘贴几道例题或一份样卷，AI 会按相同风格出题…"
                  value={templateText}
                  onChange={(e) => setTemplateText(e.target.value)}
                />
              </label>
            </section>
          )}
        </div>

        <aside className="stack">
          <section className="card stack">
            <h3>
              <Layers />
              出题设置
            </h3>

            <label className="field">
              题库名称
              <input
                value={name}
                maxLength={80}
                placeholder="例如，数据结构期末复习"
                onChange={(e) => setName(e.target.value)}
              />
            </label>

            <div className="field">
              <span className="label-text">出题模式</span>
              <div className="mode three">
                <button type="button" aria-pressed={mode === 'original'} onClick={() => setMode('original')}>
                  只提取原题
                </button>
                <button type="button" aria-pressed={mode === 'extend'} onClick={() => setMode('extend')}>
                  补充非原题
                </button>
                <button type="button" aria-pressed={mode === 'style'} onClick={() => setMode('style')}>
                  按模板风格
                </button>
              </div>
              <small>
                {mode === 'original'
                  ? '严格保留课件原题，不改写不凑数。'
                  : mode === 'extend'
                    ? '保留全部原题，并按学习资料补齐至目标题数。'
                    : '按给定模板的题型、难度和口吻新编同类题目。'}
              </small>
            </div>

            {mode !== 'original' && (
              <label className="field">
                {mode === 'style' ? '生成新题数（1～50）' : '补至总题数（1～50）'}
                <input
                  type="number"
                  min="1"
                  max="50"
                  value={count || ''}
                  onChange={(e) => setCount(+e.target.value)}
                />
              </label>
            )}

            <div className="field">
              <span className="label-text">多文件处理方式</span>
              <div className="mode">
                <button
                  type="button"
                  aria-pressed={strategy === 'combined'}
                  onClick={() => setStrategy('combined')}
                >
                  一次性合并交给 AI
                </button>
                <button
                  type="button"
                  aria-pressed={strategy === 'separate'}
                  onClick={() => setStrategy('separate')}
                >
                  逐文件调用 AI
                </button>
              </div>
              <small>
                {strategy === 'combined'
                  ? '将全部已选资料合并为一次请求，适合整体梳理与统一控题数（建议 4 万字以内）。'
                  : `每次只发送一个文件给 AI，依次处理并自动汇总去重${sourceFiles > 1 ? `（当前 ${sourceFiles} 份资料）` : ''}。`}
              </small>
              {strategy === 'separate' && !isStyle && (
                <label className="row check-row">
                  <input
                    type="checkbox"
                    checked={split}
                    onChange={(e) => setSplit(e.target.checked)}
                  />
                  单个大文件自动分段处理
                </label>
              )}
            </div>

            <label className="field">
              给 AI 的补充要求（可选）
              <input
                aria-label="补充要求"
                value={extra}
                maxLength={500}
                placeholder="例如：侧重计算题与易错概念，解析写出推导步骤"
                onChange={(e) => setExtra(e.target.value)}
              />
            </label>

            {!keys.ready && <KeyForm keys={keys} />}

            {combinedTooLong && (
              <div className="warning stack">
                <span>
                  当前合并内容共 {effectiveChars.toLocaleString()} 字，超过单次 40,000 字上限。
                </span>
                <button
                  type="button"
                  className="outline"
                  onClick={() => {
                    setStrategy('separate')
                    setError('')
                  }}
                >
                  切换为「逐文件调用 AI」
                </button>
              </div>
            )}

            <button
              type="button"
              className={blockReason ? 'solid muted-action' : 'solid'}
              disabled={busy}
              onClick={runAI}
            >
              {running ? <LoaderCircle size={18} className="spin" /> : <Upload size={18} />}
              {running
                ? `正在处理（${doneCount}/${jobs.length}）…`
                : mode === 'original'
                  ? '使用 DeepSeek 提取原题'
                  : mode === 'extend'
                    ? '使用 DeepSeek 出题'
                    : '使用 DeepSeek 按模板出题'}
            </button>
            {blockReason && !error && <small>{blockReason}</small>}
            {error && <p role="alert">{error}</p>}
          </section>

          <section className="card stack">
            <details>
              <summary>
                <BookMarked size={16} /> 离线本地提取已有题目
              </summary>
              <div className="stack">
                <p className="muted">
                  无需联网与 API Key。支持带明确答案的单选、多选、判断、填空及配对表，自动忽略 AI 补充要求。
                </p>
                <pre>{format}</pre>
                {!docs.length && !pasted && (
                  <button type="button" className="link" onClick={() => setPasted(format)}>
                    填入示例
                  </button>
                )}
                <button
                  type="button"
                  className="outline"
                  disabled={!contentPages.length || busy}
                  onClick={runLocal}
                >
                  <Check size={16} />
                  本地提取
                </button>
              </div>
            </details>
          </section>
        </aside>
      </fieldset>

      {reading && (
        <div className="card row" role="status">
          <LoaderCircle className="spin" />
          <span>{reading}</span>
        </div>
      )}

      {jobs.length > 0 && (
        <section className="card stack">
          <div className="between">
            <h3>
              任务进度（已完成 {doneCount} / {jobs.length}）
            </h3>
            {running && (
              <button
                type="button"
                className="outline"
                onClick={() => {
                  stopRef.current = true
                }}
              >
                <Square size={15} />
                停止剩余任务
              </button>
            )}
          </div>
          <div className="job-list stack">
            {jobs.map((job, i) => {
              const s = states[i]
              return (
                <div key={i} className="job-item between">
                  <span>{job.label}</span>
                  <span
                    className={
                      s?.status === 'done'
                        ? 'good'
                        : s?.status === 'error'
                          ? 'bad'
                          : 'muted'
                    }
                  >
                    {s?.status === 'running' && (
                      <>
                        <LoaderCircle size={15} className="spin" /> 处理中…
                      </>
                    )}
                    {s?.status === 'pending' && '等待中'}
                    {s?.status === 'done' && `已完成 · ${s.result.questions.length} 题`}
                    {s?.status === 'error' && s.error}
                  </span>
                </div>
              )
            })}
          </div>
          {!running && (failedCount > 0 || doneCount < jobs.length) && (
            <div className="row">
              {failedCount > 0 && (
                <button type="button" className="outline" onClick={retryFailed}>
                  <RotateCcw size={16} />
                  重试失败项（{failedCount}）
                </button>
              )}
              {doneCount > 0 && (
                <button type="button" className="solid" onClick={finishPartial}>
                  使用已完成结果（{doneCount} 份）
                  <ChevronRight />
                </button>
              )}
            </div>
          )}
        </section>
      )}

      {info && <p className="muted">{info}</p>}
    </div>
  )
}
