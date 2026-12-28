import type { Bank, Question } from '../type/quiz.ts'
import { useState } from 'react'
import { useAiRequest } from './useAiRequest.ts'
import { aiScope } from '../features/ai/requestState.ts'
import { organizeSections } from '../api/chapters.ts'
import { recordStudyAggregate } from '../api/memory.ts'
import { message } from '../shared/message.ts'
import { questionRecallKey } from '../features/banks/edit.ts'

export function useBankOrganization(
  bank: Bank,
  keyReady: boolean,
  onUpdateBank: (fn: (b: Bank) => Partial<Bank>) => void,
  setSectionFilter: (value: string) => void,
) {
  const orgTask = useAiRequest<{ backup: Question[] | null; info: string }>(
    aiScope('organize-bank', bank.usageId ?? bank.id),
  )
  const organizing = orgTask.state.busy
  const [orgPrompt, setOrgPrompt] = useState('')
  const [localOrgErr, setOrgErr] = useState('')
  const orgErr = localOrgErr || orgTask.state.error
  const orgBackup = orgTask.state.value?.backup
  const orgMsg = !organizing ? orgTask.state.value?.info : undefined
  async function runOrganize() {
    if (organizing || bank.questions.length < 2) return
    if (!keyReady) {
      setOrgErr('请先在设置中配置 DeepSeek API Key 后再使用 AI 整理题库。')
      return
    }
    setOrgErr('')
    const snapshot = bank.questions.map((q) => ({ ...q }))
    await orgTask.run(async () => {
      const nextSections = await organizeSections(
        bank.questions,
        bank.pages,
        bank.name,
        undefined,
        orgPrompt.trim(),
        bank.usageId ?? bank.id,
      )
      onUpdateBank((b) =>
        b.questions === bank.questions
          ? {
              questions: b.questions.map((q, i) => ({ ...q, section: nextSections[i] || q.section })),
            }
          : {},
      )
      setSectionFilter('all')
      void recordStudyAggregate(
        '题库整理',
        `重新整理了「${bank.name.slice(0, 80)}」的 ${bank.questions.length} 道题，归为 ${new Set(nextSections).size} 个章节/知识点。`,
        bank.usageId ?? bank.id,
      )
      return {
        backup: snapshot,
        info: `已按你的要求重新整理为 ${new Set(nextSections).size} 个章节/知识点。`,
      }
    }, message)
  }

  function undoOrganize() {
    if (!orgBackup) return
    const sections = new Map(orgBackup.map((q) => [questionRecallKey(q), q.section]))
    onUpdateBank((b) => ({
      questions: b.questions.map((q) => {
        const key = questionRecallKey(q)
        return sections.has(key) ? { ...q, section: sections.get(key) } : q
      }),
    }))
    orgTask.setValue({ backup: null, info: '已撤销上次 AI 整理，恢复为原来的章节分类。' })
  }

  return { organizing, orgPrompt, setOrgPrompt, orgErr, orgBackup, orgMsg, runOrganize, undoOrganize }
}
