import { createContext, useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { Highlighter, NotebookPen, X } from 'lucide-react'
import {
  colorLabel,
  isHexColor,
  isPresetColor,
  saveAnnotation,
  swatches,
  type Anchor,
  type Annotation,
  type Color,
  type PresetColor,
} from './annotations.ts'

export const StudyContext = createContext<{ owner?: string; items: Annotation[] }>({ items: [] })

type Rect = { left: number; top: number; right: number; bottom: number }
type Picked = { anchor: Anchor; rect: Rect }
const listeners = new Map<string, (selection?: Picked) => void>()

// A single listener covers all pages, including touch selections across colored spans.
export function useStudySelection() {
  useEffect(() => {
    let active: string | undefined
    function read() {
      const selected = document.getSelection()
      const range = selected?.rangeCount ? selected.getRangeAt(0) : undefined
      const host = (node: Node) =>
        (node instanceof Element ? node : node.parentElement)?.closest<HTMLElement>('[data-study-owner]')
      const el = range && !range.collapsed ? host(range.startContainer) : undefined
      const owner = el?.dataset.studyOwner
      if (active && active !== owner) listeners.get(active)?.()
      active = owner
      if (!owner || !el || !range) return
      const notify = listeners.get(owner)
      const quote = range.toString()
      if (host(range.endContainer) !== el || !quote.trim()) return notify?.()
      const prefix = document.createRange()
      prefix.selectNodeContents(el)
      prefix.setEnd(range.startContainer, range.startOffset)
      const r = range.getBoundingClientRect()
      notify?.({
        anchor: { field: el.dataset.studyField!, start: prefix.toString().length, quote },
        rect: { left: r.left, top: r.top, right: r.right, bottom: r.bottom },
      })
    }
    document.addEventListener('selectionchange', read)
    return () => document.removeEventListener('selectionchange', read)
  }, [])
}

function Time({ at }: { at: number }) {
  const d = new Date(at)
  return <time dateTime={d.toISOString()}>{d.toLocaleString('zh-CN', { hour12: false })}</time>
}

function hlProps(color: Color): { 'data-highlight': string; style?: CSSProperties } {
  if (isPresetColor(color)) return { 'data-highlight': color }
  return {
    'data-highlight': 'custom',
    style: isHexColor(color) ? ({ '--highlight': color } as CSSProperties) : undefined,
  }
}

function popoverPos(rect: Rect, width: number, approxHeight: number): CSSProperties {
  const vw = typeof window !== 'undefined' ? window.innerWidth : 390
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800
  const pad = 12
  const w = Math.min(width, vw - pad * 2)
  const center = (rect.left + rect.right) / 2
  const left = Math.max(pad, Math.min(vw - w - pad, center - w / 2))
  const fitsBelow = rect.bottom + 10 + approxHeight <= vh - pad
  const top = fitsBelow
    ? Math.max(pad, rect.bottom + 10)
    : Math.max(pad, Math.min(vh - approxHeight - pad, rect.top - approxHeight - 10))
  return { left, top, width: w }
}

function pillPos(rect: Rect): CSSProperties {
  const vw = typeof window !== 'undefined' ? window.innerWidth : 390
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800
  const pad = 12
  const estWidth = 170
  const center = (rect.left + rect.right) / 2
  const left = Math.max(pad, Math.min(vw - estWidth - pad, center - estWidth / 2))
  const above = rect.top > 72
  const top = above ? Math.max(pad, rect.top - 48) : Math.min(vh - 56, rect.bottom + 10)
  return { left, top }
}

export function StudyScope({
  items = [],
  onSave,
  children,
}: {
  items?: Annotation[]
  onSave: (items: Annotation[]) => void
  children: ReactNode
}) {
  const owner = useId()
  const [picked, setPicked] = useState<Picked>()
  const [draft, setDraft] = useState<{ anchor?: Anchor; original?: Annotation; rect?: Rect }>()
  const [text, setText] = useState('')
  const [color, setColor] = useState<Color>('gold')
  const [expanded, setExpanded] = useState(false)
  const [removing, setRemoving] = useState('')
  const editor = useRef<HTMLDivElement>(null)

  useEffect(() => {
    listeners.set(owner, setPicked)
    return () => {
      listeners.delete(owner)
    }
  }, [owner])

  useEffect(() => {
    if (!draft?.rect) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDraft(undefined)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [draft?.rect])

  function begin(anchor?: Anchor, original?: Annotation, rect?: Rect) {
    setPicked(undefined)
    document.getSelection()?.removeAllRanges()
    setRemoving('')
    setText(original?.text ?? '')
    setColor(original?.color ?? 'gold')
    setDraft({ anchor, original, rect })
    if (!rect) requestAnimationFrame(() => editor.current?.scrollIntoView({ block: 'center' }))
  }

  function commit() {
    if (!draft || (!text.trim() && !draft.anchor)) return
    onSave(saveAnnotation(items, text, color, draft.anchor, draft.original))
    setExpanded(true)
    setDraft(undefined)
  }

  const customValue = isHexColor(color) ? color : '#7dd3fc'
  const editorContent = draft && (
    <div
      className={draft.rect ? 'note-editor floating stack' : 'note-editor stack'}
      ref={editor}
      role={draft.rect ? 'dialog' : undefined}
      aria-label={draft.rect ? '标注与笔记窗口' : undefined}
      style={draft.rect ? popoverPos(draft.rect, 320, 290) : undefined}
    >
      {draft.rect && (
        <div className="between popover-head">
          <strong>
            <Highlighter size={15} />
            标注选中文字
          </strong>
          <button type="button" className="icon" aria-label="关闭标注窗口" onClick={() => setDraft(undefined)}>
            <X size={16} />
          </button>
        </div>
      )}
      {draft.anchor && (
        <>
          <div className="excerpt" {...hlProps(color)}>
            {draft.anchor.quote}
          </div>
          <div className="row mark-colors">
            {(Object.keys(swatches) as PresetColor[]).map((c) => (
              <button
                key={c}
                type="button"
                data-highlight={c}
                aria-pressed={c === color}
                onClick={() => setColor(c)}
              >
                {swatches[c]}
              </button>
            ))}
            <label
              className={isHexColor(color) ? 'custom-swatch active' : 'custom-swatch'}
              title="自定义标注颜色"
            >
              <input
                type="color"
                aria-label="自定义标注颜色"
                value={customValue}
                onChange={(e) => setColor(e.target.value)}
              />
              <span>自定义</span>
            </label>
          </div>
        </>
      )}
      <textarea
        aria-label="个人笔记"
        rows={3}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={draft.anchor ? '写下想法，留空只保存标注' : '写下你的理解、疑问或复习提示…'}
      />
      <div className="between">
        <small>仅保存在本机</small>
        <div className="row">
          <button type="button" className="link" onClick={() => setDraft(undefined)}>
            取消
          </button>
          <button
            type="button"
            className="solid"
            disabled={!text.trim() && !draft.anchor}
            onClick={commit}
          >
            {draft.original ? '保存修改' : text.trim() ? '保存笔记' : '保存标注'}
          </button>
        </div>
      </div>
    </div>
  )

  return (
    <StudyContext.Provider value={{ owner, items }}>
      {children}
      <div className="study-tools">
        {!draft && (
          <div className="between">
            <button type="button" className="link" onClick={() => begin()}>
              <NotebookPen size={16} />
              写笔记
            </button>
            {items.length ? (
              <button
                type="button"
                className="link"
                aria-expanded={expanded}
                onClick={() => setExpanded(!expanded)}
              >
                {expanded ? '收起记录' : '标注与笔记'} · {items.length}
              </button>
            ) : (
              <small>选中文字可标注</small>
            )}
          </div>
        )}
        {picked && !draft && (
          <button
            type="button"
            className="solid mark-selection"
            style={pillPos(picked.rect)}
            onPointerDown={(e) => e.preventDefault()}
            onClick={() => begin(picked.anchor, undefined, picked.rect)}
          >
            <Highlighter size={16} />
            标注选中文字
          </button>
        )}
        {draft?.rect ? (
          <>
            <div className="popover-backdrop" onClick={() => setDraft(undefined)} />
            {editorContent}
          </>
        ) : (
          editorContent
        )}
        {!draft &&
          expanded &&
          items.map((item) => (
            <div className="personal-note" key={item.id}>
              {item.anchor && (
                <div className="excerpt" {...hlProps(item.color)}>
                  {item.anchor.quote}
                </div>
              )}
              {item.text && <div className="study-text">{item.text}</div>}
              <small>
                创建于 <Time at={item.created} />
                {!!item.history.length && (
                  <>
                    {' '}
                    · 修改于 <Time at={item.at} />
                  </>
                )}
              </small>
              {!!item.history.length && (
                <details>
                  <summary>历史版本（{item.history.length}）</summary>
                  {item.history.map((v, i) => (
                    <div key={i} className="revision">
                      <small>
                        <Time at={v.at} />
                        {item.anchor && ' · ' + colorLabel(v.color)}
                      </small>
                      <div>{v.text || '仅标注'}</div>
                    </div>
                  ))}
                </details>
              )}
              {removing === item.id ? (
                <div className="row">
                  <small>删除记录和历史？</small>
                  <button type="button" className="link" onClick={() => setRemoving('')}>
                    取消
                  </button>
                  <button
                    type="button"
                    className="link bad"
                    onClick={() => {
                      onSave(items.filter((i) => i.id !== item.id))
                      setRemoving('')
                    }}
                  >
                    确认删除
                  </button>
                </div>
              ) : (
                <div className="row">
                  <button type="button" className="link" onClick={() => begin(item.anchor, item)}>
                    编辑
                  </button>
                  <button type="button" className="link" onClick={() => setRemoving(item.id)}>
                    删除
                  </button>
                </div>
              )}
            </div>
          ))}
      </div>
    </StudyContext.Provider>
  )
}
