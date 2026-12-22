import { useEffect, useRef, useState } from 'react'
import {
  X,
  Upload,
  FileText,
  KeyRound,
  Check,
  ChevronRight,
  Send,
  Trash2,
  LoaderCircle,
  FileUp,
  BookMarked,
  ShieldCheck,
} from 'lucide-react'
import { localExtract, citations, types } from './quiz.ts'
import type { Data, Page, Question, Bank, Entry, DialogMessage } from './quiz.ts'
import { readFile, textPages } from './files.ts'
import { generate, saveKey, ask, native } from './ai.ts'

export function Panel({
  title,
  children,
  close,
  busy = false,
}: {
  title: string
  children: React.ReactNode
  close: () => void
  busy?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    ref.current!.showModal()
  }, [])
  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault()
        if (!busy) close()
      }}
      aria-label={title}
      onClick={(e) => {
        if (!busy && e.target === ref.current) close()
      }}
    >
      <div className="panel">
        <header>
          <h2>{title}</h2>
          <button aria-label="关闭" className="icon" disabled={busy} onClick={close}>
            <X />
          </button>
        </header>
        <div className="inner">{children}</div>
      </div>
    </dialog>
  )
}
export const message = (e: unknown) =>
  e instanceof Error && !/[a-z]{8}/i.test(e.message.replace(/DeepSeek/gi, ''))
    ? e.message
    : '无法读取内容，请检查文件格式或重试。'
export type KeyProps = { ready: boolean; onKey: (value: boolean) => void }
export function KeyForm({ keys }: { keys: KeyProps }) {
  const [raw, setRaw] = useState('')
  const [error, setError] = useState('')
  async function store(value: string) {
    try {
      await saveKey(value)
      keys.onKey(!!value)
      setRaw('')
      setError('')
    } catch (e) {
      setError(message(e))
    }
  }
  return (
    <div className="keybox">
      <label htmlFor="secret">
        <KeyRound size={17} />
        DeepSeek API Key {keys.ready && <small className="good">已设置</small>}
      </label>
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault()
          store(raw)
        }}
      >
        <input
          id="secret"
          type="password"
          autoComplete="off"
          value={raw}
          placeholder={keys.ready ? '输入新密钥以替换' : '输入你的 API Key'}
          onChange={(e) => setRaw(e.target.value)}
        />
        <button className="solid" disabled={!raw.trim()}>
          保存
        </button>
        {keys.ready && (
          <button type="button" aria-label="删除密钥" onClick={() => store('')} className="icon">
            <Trash2 />
          </button>
        )}
      </form>
      <small>
        {native ? '密钥由本机系统加密保存。' : '预览版密钥仅在本次打开期间有效。'}AI 请求直连
        DeepSeek，由你的账户付费。
      </small>
      {error && <p role="alert">{error}</p>}
    </div>
  )
}

export function Settings({
  keys,
  data,
  update,
}: {
  keys: KeyProps
  data: Data
  update: (patch: Partial<Data>) => void
}) {
  return (
    <>
      <KeyForm keys={keys} />
      <label>
        讲解偏好
        <textarea
          maxLength={500}
          value={data.persona}
          onChange={(e) => update({ persona: e.target.value })}
        />
      </label>
      <label className="row">
        <input
          type="checkbox"
          checked={data.remember}
          onChange={(e) => update({ remember: e.target.checked })}
        />
        问 AI 时附上我的学习备忘
      </label>
      {data.remember && (
        <label>
          学习备忘
          <textarea
            value={data.memory}
            maxLength={800}
            placeholder="例如，我常把栈和队列的操作顺序弄混。"
            onChange={(e) => update({ memory: e.target.value })}
          />
        </label>
      )}
      {data.memory && (
        <button className="link" onClick={() => update({ memory: '' })}>
          清空备忘
        </button>
      )}
      <p className="muted">
        <ShieldCheck size={17} /> 练习记录自动保存在本机。使用 AI 时，当前任务必要的资料和作答会发送到
        DeepSeek。两端不做同步。
      </p>
    </>
  )
}

export function Sources({ bank, q, answered }: { bank: Bank; q: Question; answered: boolean }) {
  const pages = citations(q, bank.pages, answered)
  return (
    <>
      <h3>
        <FileText />
        {pages[0]?.file?.split('/').pop() || bank.file}
      </h3>
      {pages.map((p) => (
        <div className="extract" key={p.id}>
          <strong>
            {p.file && p.file + ' · '}
            {p.label}
          </strong>
          <p>{p.text}</p>
        </div>
      ))}
      <small>
        {bank.id === 'sample' ? '内置教学示例，课件片段为演示内容。' : '内容来自导入时保存在本机的文字片段。'}
      </small>
    </>
  )
}

export function Tutor({
  bank,
  q,
  entry,
  data,
  change,
  keys,
}: {
  bank: Bank
  q: Question
  entry: Entry
  data: Data
  change: (patch: Partial<Entry>) => void
  keys: KeyProps
}) {
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const log = useRef<HTMLDivElement>(null)
  const messages = entry.messages || []
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight
  }, [messages, busy])
  async function send() {
    if (!input.trim() || busy) return
    const pending: DialogMessage[] = [...messages, { role: 'user', content: input.trim() }]
    setBusy(true)
    setError('')
    try {
      const content = await ask(data, q, bank.pages, pending, !!entry.result, entry.draft || [])
      change({ messages: [...pending, { role: 'assistant', content }] })
      setInput('')
    } catch (e) {
      setError(message(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <p className="extract">{q.stem}</p>
      {!keys.ready && <KeyForm keys={keys} />}
      <div className="messages" ref={log} aria-live="polite">
        {messages.map((m, i) => (
          <p key={i} className={m.role}>
            {m.content}
          </p>
        ))}
        {busy && <p>DeepSeek 正在思考…</p>}
      </div>
      {!messages.length && (
        <button
          className="outline"
          onClick={() => setInput(entry.result ? '我的思路哪里可以改进？' : '给我一点提示，先不要说答案。')}
        >
          {entry.result ? '分析我的思路' : '给我一点提示'}
        </button>
      )}
      {error && <p role="alert">{error}</p>}
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault()
          send()
        }}
      >
        <input
          aria-label="提问内容"
          placeholder="针对这道题提问…"
          maxLength={1500}
          value={input}
          disabled={busy}
          onChange={(e) => setInput(e.target.value)}
        />
        <button className="solid" aria-label="发送问题" disabled={!input.trim() || !keys.ready || busy}>
          <Send size={18} />
        </button>
      </form>
      <small>发送时会附上本题、相关课件片段与当前作答。{!entry.result && '提交前优先提供提示。'}</small>
      {!!messages.length && (
        <button disabled={busy} className="link" onClick={() => change({ messages: [] })}>
          清空本题对话
        </button>
      )}
    </>
  )
}

const format = '1. 栈的特点是什么？\nA. 先进先出\nB. 后进先出\n答案：B\n解析：最后进入栈的元素最先被移除。'
export function ImportPanel({
  keys,
  close,
  add,
}: {
  keys: KeyProps
  close: () => void
  add: (b: Bank) => void
}) {
  const [name, setName] = useState('')
  const [file, setFile] = useState('')
  const [pasted, setPasted] = useState('')
  const [parsed, setParsed] = useState<Page[]>([])
  const [skip, setSkip] = useState<string[]>([])
  const [allow, setAllow] = useState(false)
  const [count, setCount] = useState(10)
  const [extra, setExtra] = useState('')
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [preview, setPreview] = useState<Bank | null>(null)
  const [notice, setNotice] = useState('')
  const pages = file ? parsed : textPages(pasted)
  const chosen = pages.filter((p) => p.text && !skip.includes(p.id))
  const length = chosen.reduce((s, p) => s + p.text.length, 0)
  async function load(f: File) {
    setBusy('正在本机读取资料')
    setError('')
    try {
      const result = await readFile(f)
      setParsed(result)
      setSkip([])
      setName(f.name.replace(/\.[^.]+$/, ''))
      setFile(f.name)
    } catch (e) {
      setError(message(e))
    } finally {
      setBusy('')
    }
  }
  async function run(local = false) {
    if (!chosen.length || busy) return
    setError('')
    setBusy(local ? '正在本机提取' : 'DeepSeek 正在出题，请稍候')
    try {
      const result = local ? localExtract(chosen) : await generate(chosen, allow, count, extra)
      const { notice, ...content } = result
      if (!content.questions.length) {
        const reasons = [notice, ...content.review.slice(0, 4).map((r) => r.refs.join('、') + ' ' + r.reason)]
          .filter(Boolean)
          .join(' ')
        throw Error(
          reasons ||
            (local
              ? '未发现带答案和解析的规范选择题。请参照格式示例，或使用 DeepSeek。'
              : '没有可练习的题目。请核对资料范围或允许新编。'),
        )
      }
      setPreview({
        id: crypto.randomUUID(),
        name: name.trim() || '复习练习',
        file: file || '粘贴的资料',
        entries: {},
        index: 0,
        pages: chosen,
        ...content,
      })
      setNotice(notice)
    } catch (e) {
      setError(message(e))
    } finally {
      setBusy('')
    }
  }
  return (
    <Panel title={preview ? '核对题目' : '导入资料'} close={close} busy={!!busy}>
      {preview ? (
        <>
          <h3>{preview.name}</h3>
          <p>
            原题 {preview.questions.filter((q) => q.source.kind === 'original').length} 道　非原题{' '}
            {preview.questions.filter((q) => q.source.kind !== 'original').length} 道　待核对{' '}
            {preview.review.length} 项
          </p>
          {notice && <small>{notice}</small>}
          {preview.review.map((r, i) => (
            <div key={i} className="warning">
              {r.refs.join('、')} {r.reason}
            </div>
          ))}
          {preview.questions.map((q, i) => (
            <details key={i}>
              <summary>
                {i + 1}. {q.source.kind === 'derived' ? '【非原题】' : ''}
                {q.stem}
              </summary>
              <p>
                {types[q.type]}　{q.options.map((o) => o.id + '. ' + o.text).join('　')}
              </p>
              <Sources bank={preview} q={q} answered={false} />
            </details>
          ))}
          <div className="row">
            <button className="outline" onClick={() => setPreview(null)}>
              返回修改
            </button>
            <button className="solid" onClick={() => add(preview)}>
              保存并练习
              <ChevronRight />
            </button>
          </div>
        </>
      ) : (
        <fieldset disabled={!!busy}>
          <label
            className="upload"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault()
              if (!busy && e.dataTransfer.files[0]) load(e.dataTransfer.files[0])
            }}
          >
            <FileUp />
            {file || '选择文件或拖到这里'}
            <small>PPTX、文字版 PDF、DOCX、TXT、MD · 最大 40 MB</small>
            <input
              aria-label="选择文件"
              type="file"
              accept=".pptx,.pdf,.docx,.txt,.md"
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (f) load(f)
                e.target.value = ''
              }}
            />
          </label>
          {file ? (
            <>
              <button
                className="link"
                onClick={() => {
                  setFile('')
                  setName('')
                  setSkip([])
                }}
              >
                切换为粘贴文字
              </button>
              <details>
                <summary>
                  核对并选择范围（已选 {chosen.length} / {pages.length} 页）
                </summary>
                {pages.map((p) => (
                  <label key={p.id} className="row excerpt">
                    <input
                      type="checkbox"
                      disabled={!p.text}
                      checked={chosen.includes(p)}
                      onChange={(e) =>
                        setSkip(e.target.checked ? skip.filter((x) => x !== p.id) : [...skip, p.id])
                      }
                    />
                    {p.label}　{p.text || '未识别到文字'}
                  </label>
                ))}
              </details>
            </>
          ) : (
            <label>
              或粘贴课件内容
              <textarea
                placeholder="粘贴课件、笔记或原题…"
                value={pasted}
                onChange={(e) => setPasted(e.target.value)}
              />
            </label>
          )}
          <label>
            题库名称
            <input
              value={name}
              maxLength={80}
              placeholder="例如，数据结构期末复习"
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <div className="mode">
            <button aria-pressed={!allow} onClick={() => setAllow(false)}>
              只提取原题
            </button>
            <button aria-pressed={allow} onClick={() => setAllow(true)}>
              允许补充非原题
            </button>
          </div>
          {allow && (
            <label>
              补至总题数（最多 30）
              <input
                type="number"
                min="1"
                max="30"
                value={count || ''}
                onChange={(e) => setCount(+e.target.value)}
              />
            </label>
          )}
          <input
            aria-label="补充要求"
            value={extra}
            maxLength={500}
            placeholder="给 AI 的补充要求（可选）"
            onChange={(e) => setExtra(e.target.value)}
          />
          {!keys.ready && <KeyForm keys={keys} />}
          <small>
            {length.toLocaleString()} 字。选择 DeepSeek 时，仅发送所选内容和出题要求。
            {length > 40000 && '请缩小到 4 万字以内。'}
          </small>
          <button
            className="solid"
            disabled={
              !keys.ready ||
              !length ||
              length > 40000 ||
              (allow && (!Number.isInteger(count) || count < 1 || count > 30))
            }
            onClick={() => run()}
          >
            <Upload size={18} />
            使用 DeepSeek {allow ? '出题' : '提取原题'}
          </button>
          <details>
            <summary>
              <BookMarked size={16} /> 离线导入已有选择题
            </summary>
            <p>适用于格式如下的单选、多选。每项单独一行，本机只提取已有题目，忽略 AI 补充要求。</p>
            <pre>{format}</pre>
            {!file && !pasted && (
              <button className="link" onClick={() => setPasted(format)}>
                填入示例
              </button>
            )}
            <button className="outline" disabled={!length} onClick={() => run(true)}>
              <Check size={16} />
              本地提取
            </button>
          </details>
        </fieldset>
      )}
      {busy && (
        <p className="row" role="status">
          <LoaderCircle className="spin" />
          {busy}
        </p>
      )}
      {error && <p role="alert">{error}</p>}
    </Panel>
  )
}
