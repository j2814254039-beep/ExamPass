import type { ReplyLimitControl } from '../../type/settings.ts'
import type { Bank } from '../../type/quiz.ts'
import type { Usage } from '../../type/usage.ts'
import type { MaterialDoc, MaterialFocus, ChapterNote } from '../../type/materials.ts'
import type { Annotation } from '../../type/reading.ts'
import { ChevronDown, ChevronRight, AlertTriangle } from 'lucide-react'
import { MarkdownText } from '../common/MarkdownText.tsx'
import { StudyScope } from '../reading/Annotations.tsx'
import { ChapterKnowledgeMap } from './ChapterKnowledgeMap.tsx'
import { PagedStudyText } from '../reading/PagedStudyText.tsx'
import { LinkedNoteCost } from '../usage/RequestCost.tsx'
import { StudyAiPanel } from '../ai/StudyAiPanel.tsx'

type ChapterListProps = {
  active: Bank | MaterialDoc
  sortedActiveNotes: ChapterNote[]
  focus: MaterialFocus | null
  openChapters: Set<string>
  setOpenChapters: React.Dispatch<React.SetStateAction<Set<string>>>
  chapterRefs: React.RefObject<Map<string, HTMLElement>>
  lookup: (text: string) => void
  sourceLinks: (refs?: string[]) => React.ReactNode
  replyLimit: ReplyLimitControl
  usage: Usage[]
  keyReady: boolean
  onOpenSettings: () => void
  returnToMaterial: (el?: HTMLElement | null) => void
  onAnnotate: (owner: { bankId?: string; materialId?: string }, slot: string, items: Annotation[]) => void
}
export function ChapterList({
  active,
  sortedActiveNotes,
  focus,
  openChapters,
  setOpenChapters,
  chapterRefs,
  lookup,
  sourceLinks,
  replyLimit,
  usage,
  keyReady,
  onOpenSettings,
  returnToMaterial,
  onAnnotate,
}: ChapterListProps) {
  const activeBank = 'questions' in active ? active : undefined
  const ownerId = activeBank?.usageId ?? active.id
  function toggleChapter(section: string) {
    setOpenChapters((prev) => {
      const next = new Set(prev)
      if (next.has(section)) next.delete(section)
      else next.add(section)
      return next
    })
  }

  return (
    <>
      <div className="row chapter-tree-tools">
        <button
          type="button"
          className="outline"
          onClick={() => setOpenChapters(new Set(sortedActiveNotes.map((n) => n.section)))}
        >
          展开全部章节
        </button>
        <button type="button" className="outline" onClick={() => setOpenChapters(new Set())}>
          折叠全部章节
        </button>
      </div>
      {sortedActiveNotes.map((note) => {
        const slot = 'chapter:' + note.section
        const isFocusedSection = focus?.section === note.section
        const opened = openChapters.has(note.section)
        return (
          <article
            key={active.id + ':' + note.section}
            ref={(node) => {
              if (node) chapterRefs.current.set(note.section, node)
              else chapterRefs.current.delete(note.section)
            }}
            className={isFocusedSection ? 'card note-card active-note stack' : 'card note-card stack'}
          >
            <button
              type="button"
              className="note-tree-toggle"
              aria-expanded={opened}
              onClick={() => toggleChapter(note.section)}
            >
              {opened ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
              <span className="note-title">
                <MarkdownText text={note.section} copy={false} />
              </span>
              <small>{note.topics.length} 个重点</small>
            </button>
            {opened && (
              <>
                <StudyScope
                  onLookup={lookup}
                  items={active.annotations?.[slot]}
                  onSave={(items) =>
                    onAnnotate(activeBank ? { bankId: active.id } : { materialId: active.id }, slot, items)
                  }
                >
                  <ChapterKnowledgeMap note={note} sourceLinks={sourceLinks} />
                  {note.trap && (
                    <div className="trap-box">
                      <strong>
                        <AlertTriangle size={15} /> 易错提醒
                      </strong>
                      <PagedStudyText field="trap" text={note.trap} keywords={note.keywords} />
                    </div>
                  )}
                  {note.code && <PagedStudyText field="code" text={note.code} code />}
                </StudyScope>
                {sourceLinks(note.refs)}
                <LinkedNoteCost rows={usage} ids={note.usageIds} />
                <StudyAiPanel
                  replyLimit={replyLimit}
                  key={active.id + ':' + note.section}
                  scope={JSON.stringify(['chapter-qa', ownerId, note.section])}
                  context={JSON.stringify({
                    section: note.section,
                    summary: note.summary,
                    topics: note.topics,
                    trap: note.trap,
                    code: note.code,
                  })}
                  purpose="资料问答"
                  ready={keyReady}
                  openSettings={onOpenSettings}
                  bankId={ownerId}
                  onReturnToMaterial={() => returnToMaterial(chapterRefs.current.get(note.section))}
                />
              </>
            )}
          </article>
        )
      })}
    </>
  )
}
