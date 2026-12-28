import { Pagination } from '../common/Pagination.tsx'
import type { DocEntry, MaterialFocus } from '../../type/materials.ts'
import type { ReplyLimitControl } from '../../type/settings.ts'
import type { Annotation } from '../../type/reading.ts'
import type { Bank } from '../../type/quiz.ts'
import { useState, useRef, useEffect } from 'react'
import type { useMaterialReader } from '../../hooks/useMaterialReader.ts'
import { Trash2, BookOpen } from 'lucide-react'
import { StudyScope } from '../reading/Annotations.tsx'
import { PagedStudyText } from '../reading/PagedStudyText.tsx'
import { StudyAiPanel } from '../ai/StudyAiPanel.tsx'
import { aiScope } from '../../features/ai/requestState.ts'
import { types } from '../../core/defaults.ts'
import { MarkdownText } from '../common/MarkdownText.tsx'

type MaterialFileReaderProps = {
  activeDoc?: DocEntry
  activeId?: string
  activeName?: string
  canDelete: boolean
  deleteScopeLabel: string
  focus: MaterialFocus | null
  reader: ReturnType<typeof useMaterialReader>
  replyLimit: ReplyLimitControl
  keyReady: boolean
  onOpenNotes: (materialId: string) => void
  onDeleteMaterial: (id: string) => void
  onLookup: (text: string) => void
  onAnnotate: (owner: { bankId?: string; materialId?: string }, slot: string, items: Annotation[]) => void
  onOpenSettings: () => void
  onOpenQuestion: (bank: Bank, index: number) => void
  onReturnToMaterial: (el?: HTMLElement | null) => void
}

export function MaterialFileReader({
  activeDoc,
  activeId,
  activeName,
  canDelete,
  deleteScopeLabel,
  focus,
  reader,
  replyLimit,
  keyReady,
  onOpenNotes,
  onDeleteMaterial,
  onLookup,
  onAnnotate,
  onOpenSettings,
  onOpenQuestion,
  onReturnToMaterial,
}: MaterialFileReaderProps) {
  const [deleting, setDeleting] = useState('')
  const highlightRef = useRef<HTMLDivElement>(null)
  const sourcePageRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    setDeleting('')
  }, [activeId, activeDoc?.key])

  useEffect(() => {
    if (focus && highlightRef.current) {
      highlightRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }
  }, [focus, activeDoc?.key])

  const citedSet = new Set(focus && activeDoc?.bank?.id === focus.bankId ? focus.pageIds : [])
  return (
    <section className="card stack mat-reader">
      {activeDoc ? (
        <>
          <div className="between mat-reader-head">
            <div>
              <h3>{activeDoc.file}</h3>
              {activeDoc.materialId && (
                <button className="link" onClick={() => onOpenNotes(activeDoc.materialId!)}>
                  查看或整理章节笔记
                </button>
              )}
              <small>
                所属：{activeDoc.groupLabel} · 共 {activeDoc.pages.length} 页
              </small>
            </div>
            {canDelete && activeId && activeName && (
              <button
                type="button"
                className="icon"
                aria-label={'删除资料 ' + activeName}
                onClick={() => setDeleting(activeId)}
              >
                <Trash2 size={16} />
              </button>
            )}
          </div>
          <div className="stack">
            {activeDoc.materialId && activeId && activeName && deleting === activeId && (
              <div className="soft-note">
                <p>
                  删除「{activeName}」{deleteScopeLabel}及其笔记和标注？
                </p>
                <div className="row">
                  <button className="outline" onClick={() => setDeleting('')}>
                    取消
                  </button>
                  <button
                    className="outline danger"
                    onClick={() => {
                      setDeleting('')
                      onDeleteMaterial(activeId)
                    }}
                  >
                    确认删除
                  </button>
                </div>
              </div>
            )}
            <Pagination control={reader.control} />
            {reader.items.map((p) => {
              const isCited = citedSet.has(p.id)
              const slot = 'page:' + p.id
              const linkedQuestions = activeDoc.bank
                ? activeDoc.bank.questions
                    .map((q, qi) => ({ q, qi }))
                    .filter(
                      ({ q }) =>
                        q.source.refs.includes(p.id) ||
                        q.answer.refs.includes(p.id) ||
                        q.explanation.refs.includes(p.id),
                    )
                : []
              return (
                <div
                  key={activeDoc.key + ':' + p.id}
                  ref={(node) => {
                    sourcePageRef.current = node
                    if (isCited && focus?.pageIds[0] === p.id) highlightRef.current = node
                  }}
                  className={isCited ? 'extract cited material-page-anchor' : 'extract material-page-anchor'}
                >
                  <div className="between">
                    <strong>
                      {p.label}
                      {isCited && (
                        <span className="badge active-badge" style={{ marginLeft: 8 }}>
                          {focus?.chapter ? '本章出处' : '当前题出处'}
                        </span>
                      )}
                    </strong>
                    <small>{p.id}</small>
                  </div>
                  <StudyScope
                    onLookup={onLookup}
                    items={activeDoc.annotations?.[slot]}
                    onSave={(items) =>
                      onAnnotate(
                        { bankId: activeDoc.bank?.id, materialId: activeDoc.materialId },
                        slot,
                        items,
                      )
                    }
                  >
                    <PagedStudyText field="page" text={p.text} label="原文分段目标页码" />
                  </StudyScope>
                  <StudyAiPanel
                    replyLimit={replyLimit}
                    key={activeDoc.key + ':' + p.id}
                    scope={aiScope(
                      'page-qa',
                      activeDoc.bank?.usageId,
                      activeDoc.materialId ? 'mat::' + activeDoc.materialId : activeDoc.key,
                      p.id,
                    )}
                    context={p.label + '\n' + p.text}
                    purpose="资料问答"
                    ready={keyReady}
                    openSettings={onOpenSettings}
                    bankId={activeDoc.bank?.usageId ?? activeDoc.bank?.id}
                    onReturnToMaterial={() => onReturnToMaterial(sourcePageRef.current)}
                  />
                  {!focus && linkedQuestions.length > 0 && activeDoc.bank && (
                    <div className="linked-qs">
                      <small>
                        <BookOpen size={13} /> 关联题目（{linkedQuestions.length}）：
                      </small>
                      <div className="row linked-qs-list">
                        {linkedQuestions.slice(0, 6).map(({ q, qi }) => (
                          <button
                            key={qi}
                            type="button"
                            className="outline"
                            onClick={() => onOpenQuestion(activeDoc.bank!, qi)}
                          >
                            #{qi + 1} {types[q.type]} ·{' '}
                            <MarkdownText text={q.stem.slice(0, 22)} copy={false} />
                            {q.stem.length > 22 ? '…' : ''}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </>
      ) : (
        <div className="empty-state">
          <p className="muted">还没有保存的原始文件，点击右上角「存入资料文件」开始归档。</p>
        </div>
      )}
    </section>
  )
}
