import type { RefObject } from 'react'
import type {
  chapterOptionsFor,
  buildChapterGenerationScope,
} from '../../features/materials/chapterGeneration.ts'
import { MarkdownText } from '../common/MarkdownText.tsx'

type ChapterGenerationScopePanelProps = {
  scopeRef: RefObject<HTMLElement | null>
  scopeKey: string
  chapterOptions: ReturnType<typeof chapterOptionsFor>
  selectedSections: Set<string>
  scopedGeneration: ReturnType<typeof buildChapterGenerationScope>
  generating: boolean
  onSelectAll: () => void
  onClearAll: () => void
  onToggleSection: (section: string, checked: boolean) => void
  onChooseOnlySection: (section: string) => void
}

export function ChapterGenerationScopePanel({
  scopeRef,
  scopeKey,
  chapterOptions,
  selectedSections,
  scopedGeneration,
  generating,
  onSelectAll,
  onClearAll,
  onToggleSection,
  onChooseOnlySection,
}: ChapterGenerationScopePanelProps) {
  const selectedChapterCount = scopedGeneration.sections.length

  return (
    <section ref={scopeRef} className="card note-generation-panel" aria-label="资料生成范围与预览">
      <details key={scopeKey}>
        <summary>
          整理范围 ·{' '}
          {selectedChapterCount === 1
            ? scopedGeneration.sections[0]
            : `已选 ${selectedChapterCount} / ${chapterOptions.length} 章`}
        </summary>
        <div className="stack">
          <div className="between note-generation-head">
            <div>
              <small>只整理所选章节，其他章节保留原样。</small>
            </div>
            <div className="row">
              <button type="button" className="link" disabled={generating} onClick={onSelectAll}>
                全部章节
              </button>
              <button
                type="button"
                className="link"
                disabled={generating || !selectedChapterCount}
                onClick={onClearAll}
              >
                清空
              </button>
            </div>
          </div>
          <div className="note-scope-list">
            {chapterOptions.map((option) => {
              const checked = selectedSections.has(option.section)
              return (
                <div key={option.section} className={checked ? 'note-scope-row selected' : 'note-scope-row'}>
                  <label className="note-scope-option">
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={generating}
                      aria-label={`选择章节：${option.section}`}
                      onChange={(event) => onToggleSection(option.section, event.target.checked)}
                    />
                    <span>
                      <strong>
                        <MarkdownText text={option.section} copy={false} />
                      </strong>
                      <small>
                        {option.questionCount} 题 · {option.pageCount} 页资料 ·{' '}
                        {option.hasExistingNote ? '将替换已有笔记' : '尚未生成'}
                      </small>
                    </span>
                  </label>
                  <button
                    type="button"
                    className="link"
                    disabled={generating}
                    aria-label={`仅选择本章：${option.section}`}
                    onClick={() => onChooseOnlySection(option.section)}
                  >
                    仅此章
                  </button>
                </div>
              )
            })}
          </div>
          <div className="note-scope-preview" aria-live="polite">
            {selectedChapterCount ? (
              <>
                <strong>
                  本次整理{' '}
                  {selectedChapterCount === chapterOptions.length
                    ? `全部 ${selectedChapterCount}`
                    : `${selectedChapterCount} / ${chapterOptions.length}`}{' '}
                  章
                </strong>
                <p className="muted">
                  仅传所选章节的 {scopedGeneration.questions.length} 道题与 {scopedGeneration.pages.length}{' '}
                  页资料中的必要片段，每章一次 AI 请求。
                </p>
                <div className="note-scope-tags">
                  {scopedGeneration.sections.slice(0, 12).map((section) => (
                    <span key={section}>{section}</span>
                  ))}
                  {selectedChapterCount > 12 && <span>另 {selectedChapterCount - 12} 章</span>}
                </div>
                <small>整理失败时保留该章原有笔记。</small>
              </>
            ) : (
              <>
                <strong>尚未选择章节</strong>
                <p className="muted">请至少勾选一章。未选章节及其笔记、批注保持不变。</p>
              </>
            )}
          </div>
        </div>
      </details>
    </section>
  )
}
