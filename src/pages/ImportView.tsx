import { ImportSourceFiles } from '../components/import/ImportSourceFiles.tsx'
import { ImportTemplates } from '../components/import/ImportTemplates.tsx'
import { useImportFiles } from '../hooks/useImportFiles.ts'
import type { KeyProps } from '../type/settings.ts'
import type { Bank, Page } from '../type/quiz.ts'
import type { Usage } from '../type/usage.ts'
import type { BackgroundTask } from '../type/tasks.ts'
import type { Plan, Job, Mode } from '../type/import.ts'
import { useAiSessionValue } from '../hooks/useAiRequest.ts'
import { accountOf } from '../features/usage/usage.ts'
import { useState, useMemo } from 'react'
import { flattenPages } from '../features/import/documents.ts'
import { compareNatural } from '../core/sections.ts'
import { message } from '../shared/message.ts'
import { mergeTarget } from '../features/banks/merge.ts'
import { prepare } from '../features/import/batch.ts'
import { isImportRunning, activeImport } from '../features/import/tasks.ts'
import { localExtract } from '../features/import/localExtract.ts'
import { ReviewView } from './ReviewView.tsx'
import { ArrowLeft, Layers, Upload, BookMarked, Check } from 'lucide-react'
import { KeyForm } from '../components/settings/KeyForm.tsx'
import { CharacterLoader } from '../components/themes/Motion.tsx'

const format = '1. 栈的特点是什么？\nA. 先进先出\nB. 后进先出\n答案：B\n解析：最后进入栈的元素最先被移除。'

export function ImportView({
  banks,
  usage,
  keys,
  backLabel,
  close,
  add,
  onEnqueue,
  onMaterial,
  tasks = [],
}: {
  keys: KeyProps
  backLabel: string
  close: () => void
  banks: Bank[]
  usage: Usage[]
  add: (b: Bank, target?: string) => void
  tasks?: BackgroundTask[]
  onMaterial: (name: string, pages: Page[], organize: boolean) => void
  onEnqueue: (task: { name: string; file: string; plan: Plan; jobs: Job[] }) => void
}) {
  const [destination, setDestination] = useAiSessionValue<string>('import-draft:destination', '')
  const target = banks.find((b) => accountOf(b) === destination)
  const [pasted, setPasted] = useAiSessionValue<string>('import-draft:pasted', '')
  const [mode, setMode] = useAiSessionValue<Mode>('import-draft:mode', 'original')
  const [generateMissingAnswers, setGenerateMissingAnswers] = useAiSessionValue<boolean>(
    'import-draft:generateMissingAnswers',
    false,
  )
  const [materialOnly, setMaterialOnly] = useAiSessionValue<boolean>('import-draft:material', false)
  const [count, setCount] = useAiSessionValue<number>('import-draft:count', 10)
  const [extra, setExtra] = useAiSessionValue<string>('import-draft:extra', '')
  const [templateText, setTemplateText] = useAiSessionValue<string>('import-draft:templateText', '')
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  const files = useImportFiles(destination, keys.ready, setError, setInfo)
  const { docs, templates, skip, name, setName, reading, readTask } = files
  const [preview, setPreview] = useState<Bank | null>(null)
  const [notice, setNotice] = useState('')

  const contentPages = useMemo(() => flattenPages(docs, pasted, skip, '粘贴的资料'), [docs, pasted, skip])
  const templatePages = useMemo(
    () => flattenPages(templates, templateText, new Set(), '粘贴的模板'),
    [templates, templateText],
  )
  const validDocs = docs.filter((d) => !d.error).sort((a, b) => compareNatural(a.path, b.path))
  const isStyle = !materialOnly && mode === 'style'
  const templateOnly = isStyle && contentPages.length === 0
  const countInvalid = mode !== 'original' && (!Number.isInteger(count) || count < 1 || count > 50)
  const blockReason = !keys.ready
    ? '请先填写 DeepSeek API Key 并点击「保存」。'
    : isStyle && templatePages.length === 0
      ? '请先添加至少一份风格模板文件或粘贴样题。'
      : !isStyle && contentPages.length === 0
        ? '请先导入学习资料文件或粘贴文字内容。'
        : !materialOnly && countInvalid
          ? '请输入 1～50 之间的目标题数。'
          : ''

  function defaultBankName() {
    if (name.trim()) return name.trim()
    if (validDocs.length === 1)
      return validDocs[0].path
        .split('/')
        .pop()!
        .replace(/\.[^.]+$/, '')
    if (validDocs.length > 1)
      return `${validDocs[0].path
        .split('/')
        .pop()!
        .replace(/\.[^.]+$/, '')} 等 ${validDocs.length} 份`
    if (isStyle && templates.length)
      return (
        templates[0].path
          .split('/')
          .pop()!
          .replace(/\.[^.]+$/, '') + ' · 仿题'
      )
    return materialOnly ? '复习资料' : '复习练习'
  }

  function defaultFileLabel() {
    if (validDocs.length === 1) return validDocs[0].path
    if (validDocs.length > 1) return `${validDocs.length} 份资料`
    if (templateOnly) return templates.length ? `${templates.length} 份模板` : '粘贴的模板'
    return '粘贴的资料'
  }

  const plan = useMemo<Plan>(
    () => ({
      merge: !materialOnly && target ? mergeTarget(target) : undefined,
      materialOnly,
      mode: materialOnly ? 'original' : mode,
      generateMissingAnswers,
      count,
      notes: extra.trim(),
      templates: isStyle ? templatePages : [],
    }),
    [materialOnly, target, mode, generateMissingAnswers, count, extra, isStyle, templatePages],
  )
  const jobs = useMemo(() => prepare(contentPages, plan), [contentPages, plan])
  const request = { name: target?.name ?? defaultBankName(), file: defaultFileLabel(), plan, jobs }
  const existingImport = !materialOnly && tasks.some(isImportRunning) && !!activeImport(tasks, request)

  function submitAI() {
    if (reading) return
    if (blockReason) {
      setError(blockReason)
      if (!keys.ready)
        (document.getElementById('secret') as HTMLInputElement | null)?.focus({ preventScroll: true })
      return
    }
    setError('')
    if (existingImport) {
      setInfo('相同出题任务已在运行，请到后台任务查看。')
      return
    }
    if (materialOnly) {
      onMaterial(defaultBankName(), contentPages, true)
      return
    }
    const jobList = request.jobs
    if (!jobList.length) {
      setError(isStyle ? '请先提供至少一份风格模板。' : '请先导入文件或粘贴学习资料。')
      return
    }
    const bankName = request.name
    onEnqueue(request)
    setInfo(`「${bankName}」已提交 ${jobList.length} 批，可在后台查看进度。`)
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
        throw Error(reasons || '未发现格式明确的题目。请参照格式示例，或使用 DeepSeek 智能识别。')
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
          <ImportSourceFiles
            files={files}
            contentPages={contentPages}
            pasted={pasted}
            setPasted={setPasted}
          />
          {isStyle && (
            <ImportTemplates
              files={files}
              templatePages={templatePages}
              templateOnly={templateOnly}
              templateText={templateText}
              setTemplateText={setTemplateText}
            />
          )}
        </div>

        <aside className="stack">
          <section className="card stack">
            <h3>
              <Layers />
              导入设置
            </h3>
            <div className="mode" aria-label="导入用途">
              <button
                type="button"
                aria-pressed={!materialOnly}
                onClick={() => {
                  setMaterialOnly(false)
                  setError('')
                }}
              >
                导入题库
              </button>
              <button
                type="button"
                aria-pressed={materialOnly}
                onClick={() => {
                  setMaterialOnly(true)
                  setError('')
                }}
              >
                只整理资料
              </button>
            </div>
            {materialOnly ? (
              <>
                <label className="field">
                  资料名称
                  <input
                    value={name}
                    maxLength={80}
                    placeholder="例如，操作系统课堂讲义"
                    onChange={(e) => setName(e.target.value)}
                  />
                </label>
                <small>原文直接存入资料库，可整理为章节笔记和思维导图，不生成题目。</small>
                <button
                  className="outline"
                  type="button"
                  disabled={!contentPages.length || !!reading}
                  onClick={() => onMaterial(defaultBankName(), contentPages, false)}
                >
                  仅保存原文
                </button>
              </>
            ) : (
              <>
                <label className="field">
                  保存到题库
                  <select value={destination} onChange={(e) => setDestination(e.target.value)}>
                    <option value="">新建题库</option>
                    {banks.map((b) => (
                      <option key={b.id} value={accountOf(b)}>
                        合并到「{b.name}」 · {b.questions.length} 题
                      </option>
                    ))}
                  </select>
                </label>
                {target ? (
                  <div className="soft-note">
                    <strong>追加到「{target.name}」</strong>
                    <p>
                      保留原有进度、错题、收藏和笔记。调用 AI
                      时会附上题库名、章节名及每章题型数量，优先沿用原章节。
                    </p>
                    <details>
                      <summary>查看已有结构</summary>
                      {mergeTarget(target).outline.章节.map((ch) => (
                        <p key={ch.名称}>
                          {ch.名称}　
                          {Object.entries(ch.题型与题数)
                            .map(([type, n]) => type + ' × ' + n)
                            .join('、')}
                        </p>
                      ))}
                    </details>
                  </div>
                ) : (
                  <label className="field">
                    题库名称
                    <input
                      value={name}
                      maxLength={80}
                      placeholder="例如，数据结构期末复习"
                      onChange={(e) => setName(e.target.value)}
                    />
                  </label>
                )}

                <div className="field">
                  <span className="label-text">出题模式</span>
                  <div className="mode three">
                    <button
                      type="button"
                      aria-pressed={mode === 'original'}
                      onClick={() => setMode('original')}
                    >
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

                {mode !== 'style' && (
                  <label className="row check-row">
                    <input
                      type="checkbox"
                      checked={generateMissingAnswers}
                      onChange={(e) => setGenerateMissingAnswers(e.target.checked)}
                    />
                    为无答案的原题自动生成 AI 参考答案
                  </label>
                )}
                {mode !== 'style' && (
                  <small>
                    {generateMissingAnswers
                      ? '先核对原文和卷末答案，再只对缺答题分批请求 AI，另计费用。答案有歧义或补答失败时保留原题。'
                      : '未勾选则保留无答案的完整原题，可在练习时选择 AI 判题或留下待判定记录。'}
                  </small>
                )}
              </>
            )}
            {jobs.length > 0 && (
              <small>
                自动分批 · 预计 {jobs.length} 批。
                {materialOnly
                  ? '按文件和段落整理。'
                  : '按文件、题号和篇幅分批，保留原页码。多批时可能额外请求大纲、复查与笔记。'}
                {jobs.some((job) => job.sampled) && '风格模板较长，仅选取部分样例。'}
                超出模型长度限制时，仅对受影响的批次再拆分，最多两轮，可能增加费用。
              </small>
            )}
            {!keys.ready && <KeyForm keys={keys} />}
            <button
              data-pose="chat"
              type="button"
              className={blockReason ? 'solid muted-action' : 'solid'}
              disabled={!!reading || existingImport}
              onClick={submitAI}
            >
              <Upload size={18} />
              {materialOnly
                ? '保存并用 AI 整理资料'
                : existingImport
                  ? '同一任务运行中…'
                  : mode === 'original'
                    ? '使用 DeepSeek 提取原题'
                    : mode === 'extend'
                      ? '使用 DeepSeek 出题'
                      : '使用 DeepSeek 按模板出题'}
            </button>
            {blockReason && !error && <small>{blockReason}</small>}
            {(info || readTask.state.value?.message) && !reading && (
              <p className="info-banner" role="status">
                {info || readTask.state.value?.message}
              </p>
            )}
            {(error || readTask.state.error) && <p role="alert">{error || readTask.state.error}</p>}
          </section>

          {!materialOnly && (
            <section className="card stack">
              <details>
                <summary>
                  <BookMarked size={16} /> 离线本地提取已有题目
                </summary>
                <div className="stack">
                  <p className="muted">
                    无需联网与 API
                    Key。支持规范题目及同一文件末尾带“参考答案”标题的题号答案表；明确的无答案题也可保留为待补充。离线不会调用
                    AI。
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
          )}
        </aside>
      </fieldset>

      {reading && (
        <div className="card row" role="status">
          <CharacterLoader size={30} />
          <span>{reading}</span>
        </div>
      )}
    </div>
  )
}
