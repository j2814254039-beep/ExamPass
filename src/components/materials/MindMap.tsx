import type { ChapterNote, Selection, Layout } from '../../type/materials.ts'
import type { MarkdownPart } from '../../type/markdown.ts'
import { markdownParts } from '../../shared/markdown.ts'
import { useState, useRef, useMemo, useLayoutEffect, type PointerEvent } from 'react'
import { mapLayout, nodeId } from '../../features/materials/mapLayout.ts'
import { Minus, Plus, Scan, RotateCcw, Minimize, Expand, ChevronDown, BookOpen } from 'lucide-react'
import { MarkdownText } from '../common/MarkdownText.tsx'

type Props = {
  note: ChapterNote
  selected?: Selection
  expanded: Set<number>
  onPick: (target?: Selection) => void
  onAll: (open: boolean) => void
  onRead: () => void
}

// Read a short, plain excerpt without introducing another annotatable copy of the passage.
function excerpt(content: string) {
  const text = content.slice(0, 512)
  function flatten(part: MarkdownPart): string {
    if (part.kind === 'block' || part.kind === 'table' || part.kind === 'rule') return ' '
    return part.children?.map(flatten).join('') ?? text.slice(part.start, part.end)
  }
  const line = markdownParts(text).map(flatten).join(' ').replace(/\s+/g, ' ').trim()
  return line.length > 96 ? line.slice(0, 96) + '…' : line
}

export function MindMap({ note, selected, expanded, onPick, onAll, onRead }: Props) {
  const [layout, setLayout] = useState<Layout>('mind')
  const [manualZoom, setZoom] = useState<number>()
  const [full, setFull] = useState(false)
  const [viewportWidth, setViewportWidth] = useState(0)
  const compact = viewportWidth < 560
  const dialog = useRef<HTMLDialogElement>(null)
  const viewport = useRef<HTMLDivElement>(null)
  const pan = useRef<{ id: number; x: number; y: number } | null>(null)
  const map = useMemo(() => mapLayout(note, expanded, layout, compact), [note, expanded, layout, compact])
  const selectedId = nodeId(selected)
  // Fit small chapters on first open. Larger maps remain readable and can be panned.
  const zoom = manualZoom ?? Math.max(78, Math.min(100, Math.floor((100 * viewportWidth) / map.width)))
  const scale = zoom / 100
  const limit = (z: number) => Math.min(220, Math.max(30, Math.round(z)))
  const active = map.nodes.find((n) => n.id === selectedId) ?? map.nodes[0]
  const topic = selected && note.topics[selected.topic]
  const passage = selected?.point == null ? topic : topic?.points?.[selected.point]
  const preview = useMemo(() => excerpt(passage?.content ?? ''), [passage?.content])
  const anchor = useRef<{ x: number; y: number; left: number; top: number } | null>(null)

  function zoomAt(next: number, left?: number, top?: number) {
    const el = viewport.current
    const value = limit(next)
    if (!el || value === zoom) return
    const x = left ?? el.clientWidth / 2,
      y = top ?? el.clientHeight / 2
    anchor.current = {
      x: (el.scrollLeft + x - Math.max(0, (el.clientWidth - map.width * scale) / 2)) / scale,
      y: (el.scrollTop + y - Math.max(0, (el.clientHeight - map.height * scale) / 2)) / scale,
      left: x,
      top: y,
    }
    setZoom(value)
  }
  function center() {
    const el = viewport.current!
    el.scrollLeft = active.x * scale - el.clientWidth / 2
    el.scrollTop = active.y * scale - el.clientHeight / 2
  }
  function fit() {
    const el = viewport.current!
    const height = parseFloat(getComputedStyle(el).maxHeight) || el.clientHeight
    const target = limit(Math.floor(Math.min(el.clientWidth / map.width, height / map.height, 1) * 100))
    if (target === zoom) center()
    else setZoom(target)
  }
  useLayoutEffect(() => {
    if (full) dialog.current?.showModal()
    const el = viewport.current!
    const observer = new ResizeObserver(() => setViewportWidth(el.clientWidth))
    observer.observe(el)
    setViewportWidth(el.clientWidth)
    return () => observer.disconnect()
  }, [full])
  useLayoutEffect(() => {
    const el = viewport.current!
    const a = anchor.current
    if (!a) center()
    else {
      el.scrollLeft = a.x * scale - a.left
      el.scrollTop = a.y * scale - a.top
      anchor.current = null
    }
  }, [active.x, active.y, selectedId, map.width, map.height, layout, scale, full, viewportWidth])

  // Only claim two-finger gestures. A single finger still scrolls the page and canvas natively.
  const pinch = useRef<{ distance: number; zoom: number } | null>(null)
  useLayoutEffect(() => {
    const el = viewport.current!
    function gesture(e: TouchEvent) {
      if (e.touches.length !== 2) {
        pinch.current = null
        return
      }
      if (e.cancelable) e.preventDefault()
      const [a, b] = e.touches
      const distance = Math.hypot(b.clientX - a.clientX, b.clientY - a.clientY)
      if (!pinch.current) {
        if (distance > 0) pinch.current = { distance, zoom }
        return
      }
      const box = el.getBoundingClientRect()
      zoomAt(
        (pinch.current.zoom * distance) / pinch.current.distance,
        (a.clientX + b.clientX) / 2 - box.left,
        (a.clientY + b.clientY) / 2 - box.top,
      )
    }
    const events = ['touchstart', 'touchmove', 'touchend', 'touchcancel'] as const
    for (const name of events) el.addEventListener(name, gesture, { passive: false })
    return () => {
      for (const name of events) el.removeEventListener(name, gesture)
    }
  })

  function startPan(e: PointerEvent<HTMLDivElement>) {
    if (e.pointerType !== 'mouse' || e.button !== 0 || (e.target as Element).closest('button')) return
    const el = e.currentTarget
    pan.current = { id: e.pointerId, x: e.clientX + el.scrollLeft, y: e.clientY + el.scrollTop }
    el.setPointerCapture(e.pointerId)
    el.dataset.dragging = 'true'
    e.preventDefault()
  }
  function movePan(e: PointerEvent<HTMLDivElement>) {
    const prior = pan.current
    if (prior?.id !== e.pointerId) return
    e.currentTarget.scrollLeft = prior.x - e.clientX
    e.currentTarget.scrollTop = prior.y - e.clientY
  }
  function endPan(e: PointerEvent<HTMLDivElement>) {
    if (pan.current?.id !== e.pointerId) return
    pan.current = null
    delete e.currentTarget.dataset.dragging
  }
  function switchLayout(next: Layout) {
    setLayout(next)
    setZoom(100)
  }

  const content = (
    <>
      <div className="knowledge-toolbar">
        <div className="knowledge-controls" role="group" aria-label="导图布局">
          <button
            className="knowledge-tool"
            aria-pressed={layout === 'mind'}
            onClick={() => switchLayout('mind')}
          >
            思维导图
          </button>
          <button
            className="knowledge-tool"
            aria-pressed={layout === 'tree'}
            onClick={() => switchLayout('tree')}
          >
            纵向树
          </button>
        </div>
        <div className="knowledge-controls">
          <button
            className="knowledge-tool"
            disabled={expanded.size === note.topics.length}
            onClick={() => onAll(true)}
          >
            全部展开
          </button>
          <button className="knowledge-tool" disabled={!expanded.size} onClick={() => onAll(false)}>
            全部收起
          </button>
        </div>
        <div className="knowledge-controls knowledge-zoom">
          <button
            className="knowledge-tool"
            aria-label="缩小导图"
            disabled={zoom <= 30}
            onClick={() => zoomAt(zoom - 20)}
          >
            <Minus />
          </button>
          <output aria-label="导图缩放比例">{zoom}%</output>
          <button
            className="knowledge-tool"
            aria-label="放大导图"
            disabled={zoom >= 220}
            onClick={() => zoomAt(zoom + 20)}
          >
            <Plus />
          </button>
          <button className="knowledge-tool" aria-label="适应画布" title="适应画布" onClick={fit}>
            <Scan />
          </button>
          <button
            className="knowledge-tool"
            aria-label="重置导图视图"
            title="重置导图视图"
            onClick={() => (zoom === 100 ? center() : setZoom(100))}
          >
            <RotateCcw />
          </button>
          <button
            className="knowledge-tool"
            aria-label={full ? '退出全屏' : '全屏查看导图'}
            title={full ? '退出全屏' : '全屏查看导图'}
            onClick={() => setFull(!full)}
          >
            {full ? <Minimize /> : <Expand />}
          </button>
        </div>
      </div>
      <div
        className="knowledge-map-viewport"
        ref={viewport}
        tabIndex={0}
        aria-label="可滑动的知识导图"
        onPointerDown={startPan}
        onPointerMove={movePan}
        onPointerUp={endPan}
        onPointerCancel={endPan}
        onLostPointerCapture={endPan}
      >
        <div className="knowledge-bounds" style={{ width: map.width * scale, height: map.height * scale }}>
          <div
            className="knowledge-map-canvas"
            data-layout={layout}
            style={{ width: map.width, height: map.height, transform: 'scale(' + scale + ')' }}
          >
            <svg aria-hidden="true" width={map.width} height={map.height}>
              {map.links.map((link) => (
                <path
                  key={link.id}
                  data-branch={link.target.topic % 6}
                  d={link.path}
                  fill="none"
                  stroke="var(--branch)"
                  strokeWidth={link.target.point == null ? 3 : 2}
                  opacity={selected && selected.topic !== link.target.topic ? 0.48 : 1}
                />
              ))}
            </svg>
            {map.nodes.map((n) => {
              const { target } = n
              const topic = target && note.topics[target.topic]
              const group = target && target.point == null
              const count = group ? topic?.points?.length : 0
              const isOpen = !!target && expanded.has(target.topic)
              return (
                <button
                  type="button"
                  key={n.id}
                  data-branch={target && target.topic % 6}
                  title={n.title}
                  className={
                    'knowledge-node ' +
                    (!target
                      ? 'knowledge-root-node'
                      : group
                        ? 'knowledge-topic-node'
                        : 'knowledge-point-node')
                  }
                  aria-pressed={n.id === active.id}
                  aria-expanded={count ? isOpen : undefined}
                  style={{
                    left: n.x - n.width / 2,
                    top: n.y - n.height / 2,
                    width: n.width,
                    height: n.height,
                  }}
                  onClick={() => onPick(target)}
                >
                  <span>
                    <MarkdownText text={n.title} copy={false} />
                  </span>
                  {!!count && <ChevronDown size={14} aria-hidden="true" />}
                </button>
              )
            })}
          </div>
        </div>
      </div>
      <div className="map-caption" data-branch={selected && selected.topic % 6}>
        <span aria-live="polite">
          <MarkdownText text={active.title} copy={false} />
          {preview && <span className="map-excerpt">{preview}</span>}
        </span>
        <button
          type="button"
          className="link"
          onClick={() => {
            setFull(false)
            onRead()
          }}
        >
          <BookOpen />
          阅读正文
        </button>
      </div>
    </>
  )
  return full ? (
    <dialog className="knowledge-full" aria-label="全屏思维导图" ref={dialog} onCancel={() => setFull(false)}>
      {content}
    </dialog>
  ) : (
    <div className="knowledge-board">{content}</div>
  )
}
