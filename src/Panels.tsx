import { useEffect, useRef, useState } from 'react'
import { X, FileText, KeyRound, Send, Trash2, ShieldCheck } from 'lucide-react'
import { citations } from './quiz.ts'
import type { Data, Question, Bank, Entry, DialogMessage } from './quiz.ts'
import { saveKey, ask, native } from './ai.ts'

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
