import { MarkdownText } from '../../shared/MarkdownText.tsx'
import { createContext, useContext, useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { GripHorizontal, Highlighter, NotebookPen, Plus, X } from 'lucide-react'
import { THEMES, type ThemeId } from '../../core/quiz.ts'
import {
  colorLabel,
  isHexColor,
  isPresetColor,
  resolveCustomColor,
  saveAnnotation,
  swatches,
  visibleCustomColors,
  type Anchor,
  type Annotation,
  type Color,
  type CustomHighlightColor,
  type MarkStyle,
  type PresetColor,
} from './annotations.ts'

export const StudyContext = createContext<{ owner?: string; items: Annotation[] }>({ items: [] })

export const HighlightPaletteContext = createContext<{
  theme: ThemeId
  customColors: CustomHighlightColor[]
  onAddCustomColor?: (item: CustomHighlightColor) => void
}>({ theme: 'minimal-light', customColors: [] })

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
      let start=prefix.toString().length, anchoredQuote=quote
      const raw=el.dataset.studyRaw
      if(raw!==undefined){
        const offset=(node:Node,n:number)=>{
          const token=(node instanceof Element?node:node.parentElement)?.closest<HTMLElement>('[data-raw-start]')
          if(!token||!el.contains(token))return undefined
          const part=document.createRange();part.selectNodeContents(token);part.setEnd(node,n)
          return Number(token.dataset.rawStart)+part.toString().length
        }
        const a=offset(range.startContainer,range.startOffset),b=offset(range.endContainer,range.endOffset)
        if(a===undefined||b===undefined||a>=b)return notify?.()
        start=a;anchoredQuote=raw.slice(a,b)
      }
      const r = range.getBoundingClientRect()
      notify?.({
        anchor: { field: el.dataset.studyField!, start: start + Number(el.dataset.studyOffset || 0), quote:anchoredQuote },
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

export function highlightAttrs(
  color: Color,
  customColors: CustomHighlightColor[] = [],
  markStyle: MarkStyle = 'fill',
): { 'data-highlight': string; 'data-mark-style'?: MarkStyle; style?: CSSProperties } {
  const extra = markStyle === 'underline' ? { 'data-mark-style': 'underline' as const } : {}
  if (isPresetColor(color)) return { 'data-highlight': color, ...extra }
  const found = resolveCustomColor(color, customColors)
  const hex = found?.hex || (isHexColor(color) ? color : undefined)
  return {
    'data-highlight': 'custom',
    ...extra,
    style: hex ? ({ '--highlight': hex } as CSSProperties) : undefined,
  }
}

function initialPopoverPos(rect: Rect, width: number, approxHeight: number) {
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

function pillPos(rect: Rect, withLookup: boolean): CSSProperties {
  const vw = typeof window !== 'undefined' ? window.innerWidth : 390
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800
  const pad = 12
  const estWidth = withLookup ? 226 : 170
  const center = (rect.left + rect.right) / 2
  const left = Math.max(pad, Math.min(vw - estWidth - pad, center - estWidth / 2))
  const above = rect.top > 72
  const top = above ? Math.max(pad, rect.top - 48) : Math.min(vh - 56, rect.bottom + 10)
  return { left, top }
}

export function StudyScope({
  items = [],
  onSave,
  onLookup,
  children,
}: {
  items?: Annotation[]
  onSave: (items: Annotation[]) => void
  onLookup?: (text: string) => void
  children: ReactNode
}) {
  const owner = useId()
  const { theme, customColors, onAddCustomColor } = useContext(HighlightPaletteContext)
  const availableCustom = visibleCustomColors(customColors, theme)
  const themeName = THEMES.find((t) => t.id === theme)?.name || '当前主题'

  const [picked, setPicked] = useState<Picked>()
  const [draft, setDraft] = useState<{ anchor?: Anchor; original?: Annotation; rect?: Rect }>()
  const [pos, setPos] = useState<{ left: number; top: number; width: number }>()
  const [text, setText] = useState('')
  const [color, setColor] = useState<Color>('gold')
  const [markStyle, setMarkStyle] = useState<MarkStyle>('fill')
  const [addingColor, setAddingColor] = useState(false)
  const [newName, setNewName] = useState('')
  const [newHex, setNewHex] = useState('#7dd3fc')
  const [newScope, setNewScope] = useState<'global' | ThemeId>('global')
  const [expanded, setExpanded] = useState(false)
  const [removing, setRemoving] = useState('')
  const editor = useRef<HTMLDivElement>(null)
  const drag = useRef<{ dx: number; dy: number } | null>(null)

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
    setAddingColor(false)
    setText(original?.text ?? '')
    setColor(original?.color ?? 'gold')
    setMarkStyle(original?.style ?? 'fill')
    setDraft({ anchor, original, rect })
    if (rect) setPos(initialPopoverPos(rect, 332, 310))
    else setPos(undefined)
  }

  function commit() {
    if (!draft || (!text.trim() && !draft.anchor)) return
    onSave(saveAnnotation(items, text, color, draft.anchor, draft.original, markStyle))
    setExpanded(true)
    setDraft(undefined)
  }

  function addCustom() {
    const name = newName.trim()
    if (!name || !isHexColor(newHex) || !onAddCustomColor) return
    const item: CustomHighlightColor = {
      id: crypto.randomUUID().slice(0, 8),
      name: name.slice(0, 16),
      hex: newHex,
      scope: newScope,
    }
    onAddCustomColor(item)
    setColor('custom:' + item.id)
    setNewName('')
    setAddingColor(false)
  }

  function startDrag(e: React.PointerEvent<HTMLDivElement>) {
    if ((e.target as HTMLElement).closest('button') || !pos) return
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { dx: e.clientX - pos.left, dy: e.clientY - pos.top }
  }
  function moveDrag(e: React.PointerEvent<HTMLDivElement>) {
    if (!drag.current || !pos) return
    const vw = window.innerWidth
    const vh = window.innerHeight
    const pad = 8
    const left = Math.max(pad, Math.min(vw - pos.width - pad, e.clientX - drag.current.dx))
    const top = Math.max(pad, Math.min(vh - 64, e.clientY - drag.current.dy))
    setPos({ ...pos, left, top })
  }
  function endDrag() {
    drag.current = null
  }

  const editorContent = draft && (
    <div
      className={draft.rect ? 'note-editor floating stack' : 'note-editor stack'}
      ref={editor}
      role={draft.rect ? 'dialog' : undefined}
      aria-label={draft.rect ? '标注与笔记窗口' : undefined}
      style={draft.rect && pos ? { left: pos.left, top: pos.top, width: pos.width } : undefined}
    >
      {draft.rect && (
        <div
          className="between popover-head draggable"
          onPointerDown={startDrag}
          onPointerMove={moveDrag}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
        >
          <strong>
            <GripHorizontal size={15} />
            标注选中文字
          </strong>
          <button type="button" className="icon" aria-label="关闭标注窗口" onClick={() => setDraft(undefined)}>
            <X size={16} />
          </button>
        </div>
      )}
      {draft.anchor && (
        <>
          <div className="excerpt" {...highlightAttrs(color, customColors, markStyle)}>
            {draft.anchor.quote}
          </div>
          <div className="row mark-style-toggle" role="group" aria-label="标注样式">
            <button
              type="button"
              className={markStyle === 'fill' ? 'solid' : 'outline'}
              aria-pressed={markStyle === 'fill'}
              onClick={() => setMarkStyle('fill')}
            >
              荧光底色
            </button>
            <button
              type="button"
              className={markStyle === 'underline' ? 'solid' : 'outline'}
              aria-pressed={markStyle === 'underline'}
              onClick={() => setMarkStyle('underline')}
            >
              文字+下划线
            </button>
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
            {availableCustom.map((c) => (
              <button
                key={c.id}
                type="button"
                data-highlight="custom"
                style={{ '--highlight': c.hex } as CSSProperties}
                aria-pressed={color === 'custom:' + c.id}
                onClick={() => setColor('custom:' + c.id)}
              >
                {c.name}
              </button>
            ))}
            {onAddCustomColor && (
              <button
                type="button"
                className="outline add-swatch-btn"
                aria-expanded={addingColor}
                onClick={() => setAddingColor((v) => !v)}
              >
                <Plus size={14} />
                新增颜色
              </button>
            )}
          </div>
          {addingColor && onAddCustomColor && (
            <div className="quick-color-form">
              <input
                type="color"
                aria-label="新标注颜色色值"
                value={newHex}
                onChange={(e) => setNewHex(e.target.value)}
              />
              <input
                type="text"
                aria-label="新标注颜色名称"
                maxLength={16}
                placeholder="命名，如：公式"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
              />
              <select
                aria-label="新标注颜色归属"
                value={newScope}
                onChange={(e) => setNewScope(e.target.value as 'global' | ThemeId)}
              >
                <option value="global">全局</option>
                <option value={theme}>仅{themeName}</option>
              </select>
              <button type="button" className="solid" disabled={!newName.trim()} onClick={addCustom}>
                添加
              </button>
            </div>
          )}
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
          <div
            className="mark-selection"
            style={pillPos(picked.rect, !!onLookup)}
            onPointerDown={(e) => e.preventDefault()}
          >
            <button type="button" className="solid" onClick={() => begin(picked.anchor, undefined, picked.rect)}>
              <Highlighter size={16} />
              标注选中文字
            </button>
            {onLookup && (
              <button type="button" className="outline" onClick={() => onLookup(picked.anchor.quote)}>查词</button>
            )}
          </div>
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
                <div className="excerpt" {...highlightAttrs(item.color, customColors, item.style)}>
                  {item.anchor.quote}
                </div>
              )}
              {item.text && <div className="study-text"><MarkdownText text={item.text}/></div>}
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
                        {item.anchor && ' · ' + colorLabel(v.color, customColors)}
                      </small>
                      <div><MarkdownText text={v.text || '仅标注'}/></div>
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
