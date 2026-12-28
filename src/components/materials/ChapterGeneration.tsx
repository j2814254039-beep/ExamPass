import type { useChapterGeneration } from '../../hooks/useChapterGeneration.ts'
import type { Bank } from '../../type/quiz.ts'
import type { MaterialFocus } from '../../type/materials.ts'
import { Sparkles } from 'lucide-react'
import { CharacterLoader } from '../themes/Motion.tsx'
import { ChapterGenerationScopePanel } from './ChapterGenerationScopePanel.tsx'

export function ChapterGeneration({
  generation,
  activeBank,
  focus,
  error,
  keyReady,
  onOpenSettings,
}: {
  generation: ReturnType<typeof useChapterGeneration>
  activeBank: Bank
  focus: MaterialFocus | null
  error: string
  keyReady: boolean
  onOpenSettings: () => void
}) {
  const {
    notesTask,
    generating,
    chapterOptions,
    scopeKey,
    scopedGeneration,
    selectedChapterCount,
    selectedSections,
    setSelectedSections,
    scopeRef,
    runGenerateNotes,
    toggleGenerationSection,
    chooseOnlyGenerationSection,
  } = generation
  return (
    <>
      <div className="card between note-generation-summary">
        <div>
          <h3>章节复习资料</h3>
          <small>
            {activeBank.notes?.length
              ? `共 ${activeBank.notes.length} 章，可按章整理`
              : `共 ${chapterOptions.length} 个可选章节，每章调用一次 AI`}
          </small>
        </div>
        <button
          type="button"
          className={activeBank.notes?.length ? 'outline' : 'solid'}
          disabled={generating || !scopedGeneration.questions.length}
          onClick={runGenerateNotes}
        >
          {generating ? <CharacterLoader size={16} /> : <Sparkles size={16} />}
          {generating
            ? 'AI 生成资料中…'
            : activeBank.notes?.length
              ? selectedChapterCount > 1
                ? `重新生成资料（${selectedChapterCount} 章）`
                : '重新生成资料'
              : selectedChapterCount > 0 && selectedChapterCount < chapterOptions.length
                ? `生成所选章节资料（${selectedChapterCount} 章）`
                : 'AI 生成考点资料'}
        </button>
      </div>

      {focus && !generating && notesTask.state.value && (
        <p role="status" className="info-banner">
          {notesTask.state.value}
        </p>
      )}
      {focus && notesTask.state.error && (
        <p role="alert" className="error-banner">
          {notesTask.state.error}
        </p>
      )}
      {focus && error && (
        <div className="soft-note between">
          <span>{error}</span>
          {!keyReady && (
            <button className="link" onClick={onOpenSettings}>
              去设置密钥
            </button>
          )}
        </div>
      )}

      {chapterOptions.length > 0 && (
        <ChapterGenerationScopePanel
          scopeRef={scopeRef}
          scopeKey={scopeKey}
          chapterOptions={chapterOptions}
          selectedSections={selectedSections}
          scopedGeneration={scopedGeneration}
          generating={generating}
          onSelectAll={() => setSelectedSections(new Set(chapterOptions.map((option) => option.section)))}
          onClearAll={() => setSelectedSections(new Set())}
          onToggleSection={toggleGenerationSection}
          onChooseOnlySection={chooseOnlyGenerationSection}
        />
      )}
    </>
  )
}
