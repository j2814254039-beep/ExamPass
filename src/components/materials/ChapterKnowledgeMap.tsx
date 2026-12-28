import type { ChapterNote, Selection } from '../../type/materials.ts'
import { type ReactNode, useState, useRef } from 'react'
import { nodeId } from '../../features/materials/mapLayout.ts'
import { LocateFixed, GitFork, ChevronDown } from 'lucide-react'
import { MindMap } from './MindMap.tsx'
import { categories } from '../../features/reading/reading.ts'
import { PagedStudyText } from '../reading/PagedStudyText.tsx'
import { StudyText } from '../reading/StudyText.tsx'

type Props = { note: ChapterNote; sourceLinks: (refs?: string[]) => ReactNode }

// The diagram and the text address the same fields. Never mount a second copy of an
// annotated passage, even in fullscreen mode.
export function ChapterKnowledgeMap({ note, sourceLinks }: Props) {
  const [selected, setSelected] = useState<Selection>()
  const [expanded, setExpanded] = useState<Set<number>>(() => new Set())
  const [visible, setVisible] = useState(true)
  const section = useRef<HTMLElement>(null)
  const legend = [...new Set(note.keywords?.map((k) => k.kind))]
  function toggleTopic(i: number) {
    const next = new Set(expanded)
    if (next.has(i)) {
      next.delete(i)
      if (selected?.topic === i) setSelected(undefined)
    } else {
      next.add(i)
      setSelected({ topic: i })
    }
    setExpanded(next)
  }
  function read(target?: Selection) {
    requestAnimationFrame(() => {
      const el = section.current?.querySelector<HTMLElement>('[data-passage="' + nodeId(target) + '"]')
      el?.scrollIntoView({ block: 'start' })
      el?.focus({ preventScroll: true })
    })
  }
  function pick(target?: Selection) {
    if (!target) {
      setSelected(undefined)
      return
    }
    if (target.point == null) {
      toggleTopic(target.topic)
      return
    }
    setSelected(nodeId(selected) === nodeId(target) ? { topic: target.topic } : target)
  }
  function locate(target: Selection) {
    setVisible(true)
    setSelected(target)
    requestAnimationFrame(() =>
      section.current?.querySelector<HTMLElement>('.knowledge-node[aria-pressed="true"]')?.focus(),
    )
  }
  function locateButton(target: Selection, title: string) {
    return (
      <button
        className="locate-topic"
        type="button"
        title="在导图中定位"
        aria-label={'在导图中定位：' + title}
        onClick={() => locate(target)}
      >
        <LocateFixed size={16} />
      </button>
    )
  }
  return (
    <section className="chapter-reader stack" ref={section} aria-label="章节导图与正文">
      {!!note.topics.length && (
        <div className="chapter-knowledge-map" aria-label="章节知识结构图">
          <button
            className="map-heading"
            type="button"
            aria-expanded={visible}
            onClick={() => setVisible(!visible)}
          >
            <GitFork size={16} />
            知识结构图
            <small>{visible ? '收起导图' : '展开导图'}</small>
            <ChevronDown size={16} />
          </button>
          {visible && (
            <MindMap
              note={note}
              selected={selected}
              expanded={expanded}
              onPick={pick}
              onRead={() => read(selected)}
              onAll={(open) => {
                setExpanded(new Set(open ? note.topics.map((_, i) => i) : []))
                if (!open) setSelected(undefined)
              }}
            />
          )}
        </div>
      )}
      <div className="chapter-body stack">
        <div
          className="chapter-summary stack"
          data-passage="chapter"
          tabIndex={-1}
          onFocus={() => setSelected(undefined)}
        >
          <div className="chapter-label">
            <strong>章节概览</strong>
            {legend.map((kind) => (
              <small key={kind} data-kind={kind}>
                {categories[kind]}
              </small>
            ))}
          </div>
          <PagedStudyText field="summary" text={note.summary} keywords={note.keywords} />
        </div>
        {note.topics.map((topic, i) => {
          const current = selected?.topic === i
          return (
            <details
              key={i}
              className="note-topic"
              data-branch={i % 6}
              data-current={current}
              open={expanded.has(i)}
            >
              <summary
                className="note-tree-topic"
                data-passage={nodeId({ topic: i })}
                onClick={(e) => {
                  e.preventDefault()
                  if (document.getSelection()?.isCollapsed !== false) toggleTopic(i)
                }}
              >
                <StudyText field={'title-' + i} text={topic.title} keywords={note.keywords} copy={false} />
                {!!topic.points?.length && <small>{topic.points.length} 个细分要点</small>}
              </summary>
              <div className="stack note-topic-content">
                <div className="passage-row" tabIndex={-1} onFocus={() => setSelected({ topic: i })}>
                  <PagedStudyText field={'topic-' + i} text={topic.content} keywords={note.keywords} />
                  {locateButton({ topic: i }, topic.title)}
                </div>
                {sourceLinks(topic.refs)}
                {topic.points?.map((point, j) => (
                  <section
                    key={j}
                    className="chapter-point"
                    tabIndex={-1}
                    data-passage={nodeId({ topic: i, point: j })}
                    data-current={current && selected.point === j}
                    onFocus={() => setSelected({ topic: i, point: j })}
                  >
                    <div className="passage-row">
                      <h4>
                        <StudyText
                          field={`point-title-${i}-${j}`}
                          text={point.title}
                          keywords={note.keywords}
                        />
                      </h4>
                      {locateButton({ topic: i, point: j }, point.title)}
                    </div>
                    <PagedStudyText field={`point-${i}-${j}`} text={point.content} keywords={note.keywords} />
                    {sourceLinks(point.refs)}
                  </section>
                ))}
              </div>
            </details>
          )
        })}
      </div>
    </section>
  )
}
