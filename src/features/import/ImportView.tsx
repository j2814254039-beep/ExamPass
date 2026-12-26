import { questionStem, questionItem } from '../../core/questionDisplay.ts'
import type { ImportReadResult } from './ImportReadToast.tsx'
import { MarkdownText } from '../../shared/MarkdownText.tsx'
import { CharacterLoader } from '../../themes/Motion.tsx'
import { useEffect, useMemo, useState } from 'react'
import {useAiRequest,useAiSessionValue} from '../ai/useAiRequest.ts'
import {getAiRequest} from '../ai/requestState.ts'
import {activeImport,type BackgroundTask} from './tasks.ts'
import {
  ArrowLeft,
  BookMarked,
  Check,
  ChevronRight,
  FileText,
  FileUp,
  FolderOpen,
  Layers,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react'
import { KeyForm, Sources, message, type KeyProps } from '../../shared/Panels.tsx'
import { recognizeImageToText } from '../ai/ai.ts'
import { prepare, type Job, type Mode, type Plan, type Strategy } from './batch.ts'
import { useDuplicateReview } from '../banks/DuplicateReview.tsx'
import { mergeTarget } from '../banks/merge.ts'
import { accountOf, type Usage } from '../usage/usage.ts'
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
import { compareNatural, localExtract, sectionOf, types, type Bank, type Page } from '../../core/quiz.ts'

const format =
  '1. 栈的特点是什么？\nA. 先进先出\nB. 后进先出\n答案：B\n解析：最后进入栈的元素最先被移除。'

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

export function ReviewView({
  initial,
  banks,
  usage,
  initialTarget,
  chooseTarget,
  notice,
  missedFiles = [],
  retriedFiles = [],
  backLabel = '返回修改',
  onBack,
  onSave,
}: {
  initial: Bank
  banks: Bank[]
  usage: Usage[]
  initialTarget?: string
  chooseTarget?: boolean
  notice: string
  missedFiles?: string[]
  retriedFiles?: string[]
  backLabel?: string
  onBack: () => void
  onSave: (b: Bank, destination?: string) => void
}) {
  const [preview, setPreview] = useState(initial)
  const [targetId, setTargetId] = useState(initialTarget ?? '')
  const [merging, setMerging] = useState(!!chooseTarget || banks.some(b => accountOf(b) === initialTarget))
  const target = merging ? banks.find(b => accountOf(b) === targetId) : undefined
  const [assign, setAssign] = useState(new Map<string, string>())
  const sections = (bank: Bank) => [...new Set(bank.questions.map(q => sectionOf(q, bank.pages)))]
  const prepared = useMemo(() => {
    if (!target || !assign.size) return preview
    return {
      ...preview,
      questions: preview.questions.map(q => ({ ...q, section: assign.get(sectionOf(q, preview.pages)) || q.section })),
      notes: preview.notes?.map(n => ({ ...n, section: assign.get(n.section) || n.section })),
    }
  }, [preview, target, assign])
  const check = useDuplicateReview(target, prepared, usage)
  const added = check.added
  const save = () => onSave(check.result, target && accountOf(target))
  const originals = preview.questions.filter((q) => q.source.kind === 'original').length
  const derived = preview.questions.length - originals
  return (
    <div className="page-view">
      <div className="page-head between">
        <div className="row">
          <button className="outline" onClick={onBack}>
            <ArrowLeft />
            {backLabel}
          </button>
          <div>
            <h1 data-pose="read">核对题目</h1>
            <p className="muted">保存前检查题目、答案、解析与原文出处</p>
          </div>
        </div>
        <button data-pose="go" className="solid" disabled={check.busy || (merging && !target)} onClick={save}>
          {merging ? '合并到题库' : '保存到题库'}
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
        {banks.length > 0 && <div className="row">
          <button type="button" className={merging ? 'outline' : 'solid'} aria-pressed={!merging} disabled={check.busy} onClick={() => { check.reset(); setMerging(false) }}>新建题库</button>
          <button type="button" className={merging ? 'solid' : 'outline'} aria-pressed={merging} onClick={() => setMerging(true)}>合并到已有题库</button>
        </div>}
        {merging ? <>
          <label className="field">目标题库
            <select disabled={check.busy} autoFocus={chooseTarget} value={target?.id ? targetId : ''} onChange={e => {check.reset(); setTargetId(e.target.value); setAssign(new Map())}}>
              <option value="">请选择已有题库</option>
              {banks.map(b => <option key={b.id} value={accountOf(b)}>{b.name} · {b.questions.length} 题</option>)}
            </select>
          </label>
          <small>默认在本机免费跳过完全重复的题。原题库的进度和个人笔记都会保留。</small>
          {target && <>
            <p className="info-banner">合并到「{target.name}」，新增 {added} 题，跳过 {preview.questions.length - added} 道重复题。</p>
            {check.controls}
            <details><summary>调整章节归属</summary>
              {sections(preview).map(name => <label key={name} className="field">{name}
                <select value={assign.get(name) || ''} onChange={e=>setAssign(new Map(assign).set(name,e.target.value))}>
                  <option value="">沿用「{name}」</option>
                  {sections(target).filter(s=>s!==name).map(s=><option key={s}>{s}</option>)}
                </select>
              </label>)}
            </details>
          </>}
        </> : <label className="field">
          题库名称
          <input
            value={preview.name}
            maxLength={80}
            onChange={(e) => setPreview({ ...preview, name: e.target.value })}
          />
        </label>}
        {retriedFiles.length > 0 && (
          <p className="info-banner">
            已对首轮未出题的 {retriedFiles.length} 份文件补充了一轮 AI 处理：{retriedFiles.join('、')}
          </p>
        )}
        {missedFiles.length > 0 && (
          <p className="soft-note">
            以下 {missedFiles.length} 份文件仍未提取到内容：{missedFiles.join('、')}
          </p>
        )}
        {notice && <p className="muted">{notice}</p>}
        {preview.review.length > 0 && (
          <details className="review-summary">
            <summary>查看 {preview.review.length} 条核对细节（默认收起）</summary>
            <div className="stack">
              {preview.review.map((r, i) => (
                <div key={i} className="soft-note">
                  {r.refs.length ? r.refs.join('、') + ' · ' : ''}
                  <MarkdownText text={r.reason}/>
                </div>
              ))}
            </div>
          </details>
        )}
      </div>

      <div className="card stack">
        <h3>
          题目清单（{preview.questions.length} 道 ·{' '}
          {new Set(preview.questions.map((q) => sectionOf(q, preview.pages))).size} 个章节）
        </h3>
        {preview.questions.map((q, i) => (
          <details key={i} className="preview-q" open={i < 3}>
            <summary>
              <span className="badge">{sectionOf(q, preview.pages)}</span>{' '}
              <span className="badge">{types[q.type]}</span>{' '}
              {q.source.kind === 'derived' && <span className="badge derived">非原题</span>}{' '}
              {i + 1}. <MarkdownText text={questionStem(q)} copy={false}/>
            </summary>
            <div className="preview-body stack">
              {q.type === 'matching' && q.left && (
                <p className="muted">
                  配对项：{q.left.map(l=><span key={l.id} className="md-option-row">{l.id}. <MarkdownText text={l.text}/></span>)}
                </p>
              )}
              {q.options.length > 0 && (
                <p>{q.options.map(o=><span key={o.id} className="md-option-row">{o.id}. <MarkdownText text={questionItem(q,o)}/></span>)}</p>
              )}
              <p>
                <b>{q.answer.origin === 'ai' ? 'AI 参考答案：' : '参考答案：'}</b>
                {!q.answer.values.length && '暂无答案 · 待补充'}
                {q.answer.values.map((v,idx)=><MarkdownText key={idx} text={(q.type==='matching'?q.left![idx].id+' → ':'')+v+(idx<q.answer.values.length-1?'\n':'')}/>)}
              </p>
              <p>
                <b>解析：</b>
                <MarkdownText text={q.explanation.text || '暂无解析 · 可按需追问 AI'}/>
              </p>
              <Sources bank={preview} q={q} answered={true} />
            </div>
          </details>
        ))}
      </div>

      <div className="page-foot between">
        <button className="outline" onClick={onBack}>
          {backLabel}
        </button>
        <button data-pose="go" className="solid" disabled={check.busy || (merging && !target)} onClick={save}>
          {merging ? '合并到题库' : '保存到题库'}
          <ChevronRight />
        </button>
      </div>
    </div>
  )
}

export function ImportView({
  banks,
  usage,
  keys,
  backLabel,
  close,
  add,
  onEnqueue,
  tasks=[],
}: {
  keys: KeyProps
  backLabel: string
  close: () => void
  banks: Bank[]
  usage: Usage[]
  add: (b: Bank, target?: string) => void
  tasks?:BackgroundTask[]
  onEnqueue: (task: { name: string; file: string; plan: Plan; jobs: Job[] }) => void
}) {
  const [destination, setDestination] = useAiSessionValue<string>('import-draft:destination','')
  const target = banks.find(b => accountOf(b) === destination)
  const [name, setName] = useAiSessionValue<string>('import-draft:name','')
  const [docs, setDocs] = useAiSessionValue<SourceDoc[]>('import-draft:docs',[])
  const [pasted, setPasted] = useAiSessionValue<string>('import-draft:pasted','')
  const [skip, setSkip] = useAiSessionValue<Set<string>>('import-draft:skip',new Set<string>())
  const [mode, setMode] = useAiSessionValue<Mode>('import-draft:mode','original')
  const [generateMissingAnswers, setGenerateMissingAnswers] = useAiSessionValue<boolean>('import-draft:generateMissingAnswers',false)
  const [strategy, setStrategy] = useAiSessionValue<Strategy>('import-draft:strategy','combined')
  const [split, setSplit] = useAiSessionValue<boolean>('import-draft:split',true)
  const [count, setCount] = useAiSessionValue<number>('import-draft:count',10)
  const [extra, setExtra] = useAiSessionValue<string>('import-draft:extra','')
  const [enableImageOcr, setEnableImageOcr] = useAiSessionValue<boolean>('import-draft:enableImageOcr',false)
  const [templates, setTemplates] = useAiSessionValue<SourceDoc[]>('import-draft:templates',[])
  const [templateText, setTemplateText] = useAiSessionValue<string>('import-draft:templateText','')
  const readTask=useAiRequest<ImportReadResult>('import-read')
  const reading=readTask.state.busy?(readTask.state.progress||'正在读取文件…'):''
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  const [preview, setPreview] = useState<Bank | null>(null)
  const [notice, setNotice] = useState('')
  useEffect(() => () => {
    if(!getAiRequest('import-read').busy)releaseFolder()
  }, [])

  const contentPages = flattenPages(docs, pasted, skip, '粘贴的资料')
  const templatePages = flattenPages(templates, templateText, new Set(), '粘贴的模板')
  const contentChars = contentPages.reduce((s, p) => s + p.text.length, 0)
  const templateChars = templatePages.reduce((s, p) => s + p.text.length, 0)
  const validDocs = docs.filter((d) => !d.error).sort((a, b) => compareNatural(a.path, b.path))
  const failedDocs = docs.filter((d) => !!d.error).sort((a, b) => compareNatural(a.path, b.path))
  const sourceFiles = new Set(contentPages.map((p) => p.file).filter(Boolean)).size
  const isStyle = mode === 'style'
  const templateOnly = isStyle && contentPages.length === 0
  const effectiveChars =
    strategy === 'combined'
      ? (templateOnly ? templateChars : contentChars) + (isStyle && !templateOnly ? templateChars : 0)
      : 0
  const combinedTooLong = strategy === 'combined' && effectiveChars > 40000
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

  function fileToDataUrl(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(String(reader.result || ''))
      reader.onerror = () => reject(Error('无法读取图片文件。'))
      reader.readAsDataURL(file)
    })
  }

  async function ingest(picked: Picked[], target: 'content' | 'template') {
    if (!picked.length || reading) return
    setError('')
    setInfo('')
    await readTask.run(async(_,report)=>{
    try {
      const current = target === 'content' ? docs : templates
      const ocrImage = enableImageOcr
        ? async (file: File, path: string) => {
            if (!keys.ready) throw Error('识别图片前请先填写并保存 API Key。')
            const dataUrl = await fileToDataUrl(file)
            return recognizeImageToText(dataUrl, path, { bankId: destination || undefined })
          }
        : undefined
      const { docs: added, ignored, skippedImages } = await readDocuments(
        picked,
        current,
        report,
        () => false,
        { ocrImage },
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
      } else {
        setTemplates((prev) => [...prev, ...added])
      }
      const notes: string[] = []
      if (skippedImages) notes.push(`已跳过 ${skippedImages} 张图片（如需 AI 识图转文本，请先勾选下方图片识别选项）`)
      if (ignored) notes.push(`已忽略 ${ignored} 个不支持或重复的文件`)
      const successful = added.filter(d => !d.error && d.pages.some(p => p.text.trim())).length
      const failed = added.filter(d => d.error).length
      if (successful) notes.unshift(`成功读取 ${successful} 份${target === 'template' ? '模板' : '资料'}`)
      if (failed) notes.push(`${failed} 份文件读取失败，请查看文件列表`)
      const message = notes.length ? notes.join('；')+'。' : '未读取到新文件。'
      return { message, ...(successful ? { toast: {
        title: `${target === 'template' ? '模板' : '资料'}导入成功 · ${successful} 份`,
        detail: failed ? `另有 ${failed} 份读取失败。已成功的文件可用于 AI 提取。` :
          target === 'template' ? '模板已经就绪，可以使用 AI 按模板提取。' : '文件已读取，可以使用 AI 模型提取题目。',
        expiresAt: Date.now() + 4500,
      } } : {}) }
    } finally {
      releaseFolder()
    }
    },message)
  }

  async function pickFolder(target: 'content' | 'template') {
    if (!androidFolder || reading) return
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

  function importInput(){
    const plan:Plan={merge:target&&mergeTarget(target),mode,generateMissingAnswers,strategy,split,count,notes:extra.trim(),templates:templatePages}
    return {name:target?.name??defaultBankName(),file:defaultFileLabel(),plan,jobs:prepare(contentPages,plan)}
  }
  const existingImport=tasks.some(t=>['planning','running','retrying','organizing'].includes(t.status))&&
    !!activeImport(tasks,importInput())

  function submitAI() {
    if (reading) return
    if (blockReason) {
      setError(blockReason)
      if (!keys.ready) (document.getElementById('secret') as HTMLInputElement | null)?.focus({ preventScroll: true })
      return
    }
    setError('')
    if(existingImport){setInfo('相同出题任务已在运行，请到后台任务查看。');return}
    const request=importInput()
    const jobList=request.jobs
    if (!jobList.length) {
      setError(isStyle ? '请先提供至少一份风格模板。' : '请先导入文件或粘贴学习资料。')
      return
    }
    const bankName=request.name
    onEnqueue(request)
    setInfo(
      strategy === 'combined'
        ? `「${bankName}」已合并提交，本次仅请求一次。可在后台任务中查看结果。`
        : `「${bankName}」已提交 ${jobList.length} 个出题任务，可在后台查看进度。`,
    )
  }

  function runLocal() {
    if (!contentPages.length || reading) return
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
          reasons || '未发现格式明确的题目。请参照格式示例，或使用 DeepSeek 智能识别。',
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
    return (
      <ReviewView
        initial={preview}
        usage={usage}
        banks={banks}
        initialTarget={target && accountOf(target)}
        notice={notice}
        onBack={() => setPreview(null)}
        onSave={add}
      />
    )
  }

  return (
    <div className="page-view">
      <div className="page-head between">
        <div className="row">
          <button className="outline" onClick={close}>
            <ArrowLeft />
            {backLabel}
          </button>
          <div>
            <h1 data-pose="write">导入资料与出题</h1>
            <p className="muted">支持多文件并发后台处理与按模板风格出题，提交后可继续刷题不卡顿</p>
          </div>
        </div>
      </div>

      <fieldset className="import-grid" disabled={!!reading}>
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
              data-pose={validDocs.length ? 'cheer' : 'books'}
              onDragOver={(e) => e.preventDefault()}
              onDrop={async (e) => {
                e.preventDefault()
                if (!reading) await ingest(await dropped(e.dataTransfer), 'content')
              }}
            >
              <FileUp />
              <strong>拖拽文件或整个文件夹到这里</strong>
              <small>PPTX、文字版 PDF、DOCX、TXT、MD 每份最多 40 MB。开启图片识别后可添加 PNG、JPG、WebP、BMP，每张最多 15 MB。</small>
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
                    data-pose="books"
                    type="button"
                    className="outline"
                    onClick={() => pickFolder('content')}
                  >
                    <FolderOpen size={17} />
                    选择文件夹
                  </button>
                ) : (
                  <label data-pose="books" className="outline picker-btn">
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

            <div className="soft-note stack">
              <label className="row check-row">
                <input
                  type="checkbox"
                  checked={enableImageOcr}
                  onChange={(e) => setEnableImageOcr(e.target.checked)}
                />
                启用图片 AI 识别转文本（可选）
              </label>
              <small className="muted">
                {enableImageOcr
                  ? '选入的每张图片都会发给当前 AI 服务识别并按量计费。请确认模型支持识图。'
                  : '默认跳过图片，不会产生识图费用。'}
              </small>
              <small className="muted">文档只提取文字。课件里的插图和扫描页请先另存为图片，再与文档一起导入。</small>
            </div>

            {failedDocs.length > 0 && (
              <div className="soft-note stack">
                <div className="between">
                  <span>
                    以下 {failedDocs.length} 份文件未读取到文字：
                    <b>{failedDocs.map((d) => d.path.split('/').pop()).join('、')}</b>
                  </span>
                  <button
                    type="button"
                    className="link"
                    onClick={() => setDocs((prev) => prev.filter((d) => !d.error))}
                  >
                    清除
                  </button>
                </div>
                <details>
                  <summary>查看原因</summary>
                  <div className="stack">
                    {failedDocs.map((doc) => (
                      <small key={doc.path}>
                        {doc.path}：{doc.error}
                      </small>
                    ))}
                  </div>
                </details>
              </div>
            )}

            {validDocs.length > 0 && (
              <div className="doc-list stack">
                <div className="between">
                  <small>已导入资料（{validDocs.length}）</small>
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
                {validDocs.map((doc) => {
                  const selectedInDoc = doc.pages.filter(
                    (p) => p.text && !skip.has(`${doc.path}::${p.id}`),
                  ).length
                  return (
                    <div key={doc.path} className="doc-item">
                      <div className="between">
                        <div className="doc-meta">
                          <strong>{doc.path}</strong>
                          <small>
                            已选 {selectedInDoc} / {doc.pages.length} 页 · {docChars(doc).toLocaleString()} 字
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
                      {doc.pages.length > 0 && (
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
                                  <b>{p.label}</b>　<MarkdownText text={p.text || '未识别到文字'} copy={false}/>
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
                data-pose={templates.length ? 'cheer' : 'read'}
                onDragOver={(e) => e.preventDefault()}
                onDrop={async (e) => {
                  e.preventDefault()
                  if (!reading) await ingest(await dropped(e.dataTransfer), 'template')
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
                      data-pose="books"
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
              保存到题库
              <select value={destination} onChange={e => setDestination(e.target.value)}>
                <option value="">新建题库</option>
                {banks.map(b => <option key={b.id} value={accountOf(b)}>合并到「{b.name}」 · {b.questions.length} 题</option>)}
              </select>
            </label>
            {target ? <div className="soft-note">
              <strong>追加到「{target.name}」</strong>
              <p>保留原有进度、错题、收藏和笔记。调用 AI 时会附上题库名、章节名及每章题型数量，优先沿用原章节。</p>
              <details><summary>查看已有结构</summary>
                {mergeTarget(target).outline.章节.map(ch => <p key={ch.名称}>{ch.名称}　{Object.entries(ch.题型与题数).map(([type,n]) => type+' × '+n).join('、')}</p>)}
              </details>
            </div> : <label className="field">
              题库名称
              <input
                value={name}
                maxLength={80}
                placeholder="例如，数据结构期末复习"
                onChange={(e) => setName(e.target.value)}
              />
            </label>}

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
                  逐文件并发调用 AI
                </button>
              </div>
              <small>
                {strategy === 'combined'
                  ? '每次提交只请求一次，最多 4 万字。章节笔记随题返回，缺失时可在资料库手动生成。'
                  : `逐文件出题并汇总去重，最多 3 路并行${sourceFiles > 1 ? `，当前 ${sourceFiles} 份资料` : ''}。大纲、空结果复查、章节整理和笔记可能产生额外请求。`}
              </small>
              {strategy === 'separate' && !isStyle && (
                <label className="row check-row">
                  <input
                    type="checkbox"
                    checked={split}
                    onChange={(e) => setSplit(e.target.checked)}
                  />
                  单个大文件自动分段并发处理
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
                  切换为「逐文件并发调用 AI」
                </button>
              </div>
            )}

            {mode !== 'style' && <label className="row check-row">
              <input type="checkbox" checked={generateMissingAnswers} onChange={e => setGenerateMissingAnswers(e.target.checked)} />
              为无答案的原题自动生成 AI 参考答案
            </label>}
            <small>未勾选则保留无答案的完整原题，不擅自生成答案。可在练习时选择 AI 判题或留下待判定记录。</small>
            <button
              data-pose="chat"
              type="button"
              className={blockReason ? 'solid muted-action' : 'solid'}
              disabled={!!reading||existingImport}
              onClick={submitAI}
            >
              <Upload size={18} />
              {existingImport?'同一任务运行中…':mode === 'original'
                ? '使用 DeepSeek 提取原题'
                : mode === 'extend'
                  ? '使用 DeepSeek 出题'
                  : '使用 DeepSeek 按模板出题'}
            </button>
            {blockReason && !error && <small>{blockReason}</small>}
            {(info||readTask.state.value?.message) && !reading && (
              <p className="info-banner" role="status">
                {info||readTask.state.value?.message}
              </p>
            )}
            {(error||readTask.state.error) && <p role="alert">{error||readTask.state.error}</p>}
          </section>

          <section className="card stack">
            <details>
              <summary>
                <BookMarked size={16} /> 离线本地提取已有题目
              </summary>
              <div className="stack">
                <p className="muted">
                  无需联网与 API Key。支持规范题目及同一文件末尾带“参考答案”标题的题号答案表；明确的无答案题也可保留为待补充。离线不会调用 AI。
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
                  disabled={!contentPages.length || !!reading}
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
          <CharacterLoader size={30}/>
          <span>{reading}</span>
        </div>
      )}
    </div>
  )
}
