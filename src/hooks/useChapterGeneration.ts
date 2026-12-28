import type { Bank } from '../type/quiz.ts'
import type { MaterialFocus, ChapterNote } from '../type/materials.ts'
import { useMemo, useState, useRef, useEffect } from 'react'
import { aiScope } from '../features/ai/requestState.ts'
import { useAiRequest } from './useAiRequest.ts'
import {
  chapterOptionsFor,
  defaultChapterSelection,
  buildChapterGenerationScope,
  mergeGeneratedChapterNotes,
} from '../features/materials/chapterGeneration.ts'
import { message } from '../shared/message.ts'
import { generateChapterNotes } from '../api/chapters.ts'
import { recordStudyAggregate } from '../api/memory.ts'

export function useChapterGeneration({
  activeBank,
  ownerId,
  focus,
  keyReady,
  onSaveNotes,
  setInfo,
  setError,
}: {
  activeBank?: Bank
  ownerId?: string
  focus: MaterialFocus | null
  keyReady: boolean
  onSaveNotes: (bankId: string, update: (previous?: ChapterNote[]) => ChapterNote[]) => void
  setInfo: (value: string) => void
  setError: (value: string) => void
}) {
  const [selectedSections, setSelectedSections] = useState<Set<string>>(new Set())
  const scopeRef = useRef<HTMLElement>(null)
  const notesTask = useAiRequest<string>(aiScope('generate-notes', ownerId))
  const generating = notesTask.state.busy
  const chapterOptions = useMemo(() => chapterOptionsFor(activeBank), [activeBank])
  const scopeKey = `${activeBank?.id ?? ''}::${chapterOptions.map((option) => option.section).join('\u0001')}::${focus?.chapter ? focus.section : ''}`

  useEffect(() => {
    setSelectedSections(
      new Set(defaultChapterSelection(activeBank, focus?.chapter ? focus.section : undefined)),
    )
  }, [scopeKey])

  const scopedGeneration = useMemo(
    () => buildChapterGenerationScope(activeBank, selectedSections),
    [activeBank, selectedSections],
  )
  const selectedChapterCount = scopedGeneration.sections.length
  async function runGenerateNotes() {
    if (!activeBank || generating) return
    if (!keyReady) {
      setError('请先在设置中配置 DeepSeek API Key，即可一键生成结构化考点资料。')
      return
    }
    const bank = activeBank
    const scope = buildChapterGenerationScope(bank, selectedSections)
    if (!scope.sections.length) {
      setError('请至少勾选一个包含题目的章节。')
      return
    }
    setError('')
    setInfo('')
    await notesTask.run(async () => {
      const notes = await generateChapterNotes(
        scope.questions,
        scope.pages,
        bank.name,
        bank.usageId ?? bank.id,
      )
      const merged = mergeGeneratedChapterNotes(bank.notes, notes, scope.sections)
      if (merged.changed)
        onSaveNotes(bank.id, (previous) => mergeGeneratedChapterNotes(previous, notes, scope.sections).notes)
      if (merged.updated > 0) {
        const partial = scope.sections.length < chapterOptions.length ? '（仅更新所选范围）' : ''
        void recordStudyAggregate(
          '章节整理',
          `整理了「${bank.name.slice(0, 80)}」的 ${merged.updated} 个章节复习资料${partial}。`,
          bank.usageId ?? bank.id,
        )
      }
      const notices = [
        merged.preserved ? `${merged.preserved} 章未成功，已保留原章节笔记。` : '',
        merged.fallback ? `${merged.fallback} 章未成功，已使用题内摘要。` : '',
        merged.missing ? `${merged.missing} 章尚未返回结果。` : '',
      ].filter(Boolean)
      return (
        `已为「${bank.name}」完成 ${merged.updated} / ${scope.sections.length} 章详细总结。` +
        notices.join('')
      )
    }, message)
  }

  function toggleGenerationSection(section: string, checked: boolean) {
    setSelectedSections((previous) => {
      const next = new Set(previous)
      if (checked) next.add(section)
      else next.delete(section)
      return next
    })
  }

  function chooseOnlyGenerationSection(section: string) {
    setSelectedSections(new Set([section]))
    requestAnimationFrame(() => scopeRef.current?.scrollIntoView({ block: 'nearest' }))
  }

  return {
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
  }
}
