import { useEffect, useRef, useState } from 'react'
import { X, FileText, KeyRound, Send, Trash2, ShieldCheck, Sparkles, BookOpen, Palette } from 'lucide-react'
import { citations, THEMES, type ThemeId } from './quiz.ts'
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
  const currentTheme: ThemeId = data.theme || 'anime'
  return (
    <div className="stack">
      <section className="card stack">
        <h3>
          <Palette />
          界面主题风格
        </h3>
        <div className="theme-grid">
          {THEMES.map((t) => (
            <button
              key={t.id}
              type="button"
              className={currentTheme === t.id ? 'theme-card active' : 'theme-card'}
              aria-pressed={currentTheme === t.id}
              onClick={() => update({ theme: t.id })}
            >
              <div className="swatches" aria-hidden="true">
                {t.swatches.map((c, i) => (
                  <span key={i} style={{ background: c }} />
                ))}
              </div>
              <strong>{t.name}</strong>
              <small>{t.desc}</small>
            </button>
          ))}
        </div>
      </section>
      <div className="settings-grid">
      <section className="card stack">
        <h3>
          <KeyRound />
          模型与密钥
        </h3>
        <KeyForm keys={keys} />
        <p className="muted">
          <ShieldCheck size={17} /> 练习记录自动保存在本机。使用 AI 时，当前任务必要的资料和作答会发送到
          DeepSeek。手机与电脑两端不做云同步。
        </p>
      </section>
      <section className="card stack">
        <h3>
          <Sparkles />
          AI 讲解偏好与学习备忘
        </h3>
        <label className="field">
          讲解偏好
          <textarea
            maxLength={500}
            value={data.persona}
            onChange={(e) => update({ persona: e.target.value })}
          />
        </label>
        <label className="row check-row">
          <input
            type="checkbox"
            checked={data.remember}
            onChange={(e) => update({ remember: e.target.checked })}
          />
          问 AI 时附上我的学习备忘
        </label>
        {data.remember && (
          <label className="field">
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
      </section>
      </div>
    </div>
  )
}

export function Sources({
  bank,
  q,
  answered,
  showAll = false,
}: {
  bank: Bank
  q: Question
  answered: boolean
  showAll?: boolean
}) {
  const pages = citations(q, bank.pages, answered)
  const citedIds = new Set(pages.map((p) => p.id))
  return (
    <div className="stack">
      <div className="between">
        <h3>
          <FileText />
          {pages[0]?.file?.split('/').pop() || bank.file}
        </h3>
        <span className="muted">共引用 {pages.length} 处片段</span>
      </div>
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
      {showAll && bank.pages.length > pages.length && (
        <details className="all-pages">
          <summary>
            <BookOpen size={16} /> 查看本题库全部已保存页面（{bank.pages.length} 页）
          </summary>
          <div className="stack">
            {bank.pages.map((p) => (
              <div className={citedIds.has(p.id) ? 'extract cited' : 'extract'} key={p.id}>
                <strong>
                  {p.file && p.file + ' · '}
                  {p.label}
                  {citedIds.has(p.id) && ' · 本题引用'}
                </strong>
                <p>{p.text}</p>
              </div>
            ))}
          </div>
        </details>
      )}
    </div>
  )
}

export function Tutor({
  bank,
  q,
  entry,
  data,
  change,
  keys,
  open,
  onToggle,
  inputRef,
}: {
  bank: Bank
  q: Question
  entry: Entry
  data: Data
  change: (patch: Partial<Entry>) => void
  keys: KeyProps
  open: boolean
  onToggle: () => void
  inputRef?: React.RefObject<HTMLInputElement | null>
}) {
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const log = useRef<HTMLDivElement>(null)
  const messages = entry.messages || []
  const expanded = open || messages.length > 0 || busy
  useEffect(() => {
    setError('')
  }, [bank.id, q.stem])
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight
  }, [messages.length, busy])
  async function send(override?: string) {
    const text = (override ?? input).trim()
    if (!text || busy) return
    const pending: DialogMessage[] = [...messages, { role: 'user', content: text }]
    setBusy(true)
    setError('')
    try {
      const content = await ask(data, q, bank.pages, pending, !!entry.result, entry.draft || [])
      change({ messages: [...pending, { role: 'assistant', content }] })
      if (!override) setInput('')
    } catch (e) {
      setError(message(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <section className={expanded ? 'paper tutor-card' : 'paper tutor-card collapsed'} aria-label="本题 AI 追问">
      <div className="between tutor-head">
        <button type="button" className="tutor-toggle" onClick={onToggle}>
          <Sparkles size={18} />
          <strong>本题 AI 追问</strong>
          {messages.length > 0 ? (
            <span className="badge">{messages.length} 条记录</span>
          ) : (
            <small>{expanded ? '收起' : '点击展开提问'}</small>
          )}
        </button>
        {expanded && !!messages.length && (
          <button disabled={busy} className="link" onClick={() => change({ messages: [] })}>
            清空对话
          </button>
        )}
      </div>

      {expanded && (
        <>
          {!keys.ready && <KeyForm keys={keys} />}

          {(messages.length > 0 || busy) && (
            <div className="messages inline-messages" ref={log} aria-live="polite">
              {messages.map((m, i) => (
                <div key={i} className={`msg ${m.role}`}>
                  <small>{m.role === 'user' ? '我的提问' : 'AI 老师'}</small>
                  <p>{m.content}</p>
                </div>
              ))}
              {busy && (
                <div className="msg assistant">
                  <small>AI 老师</small>
                  <p>DeepSeek 正在思考…</p>
                </div>
              )}
            </div>
          )}

          {!messages.length && (
            <div className="row tutor-chips">
              <button
                type="button"
                className="outline"
                onClick={() =>
                  setInput(entry.result ? '我的思路哪里可以改进？' : '给我一点提示，先不要说答案。')
                }
              >
                {entry.result ? '分析我的思路' : '给我一点提示'}
              </button>
              <button
                type="button"
                className="outline"
                onClick={() =>
                  setInput(entry.result ? '这道题对应的核心考点是什么？' : '帮我拆解一下题干的关键条件。')
                }
              >
                {entry.result ? '梳理核心考点' : '拆解题干条件'}
              </button>
            </div>
          )}

          {error && <p role="alert">{error}</p>}

          <form
            className="row tutor-form"
            onSubmit={(e) => {
              e.preventDefault()
              send()
            }}
          >
            <input
              ref={inputRef}
              aria-label="提问内容"
              placeholder={entry.result ? '针对本题继续追问…' : '提问（提交前仅提示思路，不给最终答案）…'}
              maxLength={1500}
              value={input}
              disabled={busy}
              onChange={(e) => setInput(e.target.value)}
            />
            <button className="solid" aria-label="发送问题" disabled={!input.trim() || !keys.ready || busy}>
              <Send size={18} />
              发送
            </button>
          </form>
        </>
      )}
    </section>
  )
}
