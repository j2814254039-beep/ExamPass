import { createContext, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { Highlighter, NotebookPen } from 'lucide-react'
import { saveAnnotation, swatches, type Annotation, type Color, type Anchor } from './annotations.ts'

export const StudyContext = createContext<{ owner?: string; items: Annotation[] }>({ items: [] })
const listeners = new Map<string, (selection?: Anchor) => void>()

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
      notify?.({ field: el.dataset.studyField!, start: prefix.toString().length, quote })
    }
    document.addEventListener('selectionchange', read)
    return () => document.removeEventListener('selectionchange', read)
  }, [])
}

function Time({ at }: { at: number }) {
  const d = new Date(at)
  return <time dateTime={d.toISOString()}>{d.toLocaleString('zh-CN', { hour12: false })}</time>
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
  const [picked, setPicked] = useState<Anchor>()
  const [draft, setDraft] = useState<{ anchor?: Anchor; original?: Annotation }>()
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
  function begin(anchor?: Anchor, original?: Annotation) {
    setPicked(undefined)
    document.getSelection()?.removeAllRanges()
    setRemoving('')
    setText(original?.text ?? '')
    setColor(original?.color ?? 'gold')
    setDraft({ anchor, original })
    requestAnimationFrame(() => editor.current?.scrollIntoView({ block: 'center' }))
  }
  function commit() {
    if (!draft || (!text.trim() && !draft.anchor)) return
    onSave(saveAnnotation(items, text, color, draft.anchor, draft.original))
    setExpanded(true)
    setDraft(undefined)
  }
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
            onPointerDown={(e) => e.preventDefault()}
            onClick={() => begin(picked)}
          >
            <Highlighter size={17} />
            标注选中文字
          </button>
        )}
        {draft && (
          <div className="note-editor stack" ref={editor}>
            {draft.anchor && (
              <>
                <div className="excerpt" data-highlight={color}>
                  {draft.anchor.quote}
                </div>
                <div className="row mark-colors">
                  {(Object.keys(swatches) as Color[]).map((c) => (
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
        )}
        {!draft &&
          expanded &&
          items.map((item) => (
            <div className="personal-note" key={item.id}>
              {item.anchor && (
                <div className="excerpt" data-highlight={item.color}>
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
                        {item.anchor && ' · ' + swatches[v.color]}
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
