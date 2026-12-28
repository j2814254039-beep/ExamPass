import type { Bank } from '../type/quiz.ts'
import { type Dispatch, type SetStateAction, useState } from 'react'
import type { Data } from '../type/data.ts'
import type { BackgroundTask } from '../type/tasks.ts'
import { createTaskManager, buildBankFromTask } from '../features/import/tasks.ts'
import { accountOf } from '../features/usage/usage.ts'
import { mergeBank } from '../features/banks/merge.ts'
import { sectionOf } from '../core/sections.ts'
import { recordStudyAggregate } from '../api/memory.ts'
import { message } from '../shared/message.ts'

type ReviewData = {
  taskId: string
  destination?: string
  chooseTarget?: boolean
  bank: Bank
  notice: string
  missedFiles: string[]
  retriedFiles: string[]
}

export function useImportTasks(
  setData: Dispatch<SetStateAction<Data>>,
  onSaved: () => void,
  onReview: () => void,
  setError: (text: string) => void,
) {
  const [tasks, setTasks] = useState<BackgroundTask[]>([])
  const [reviewData, setReviewData] = useState<ReviewData | null>(null)
  const [manager] = useState(() => createTaskManager(setTasks))

  function saveBank(b: Bank, taskId?: string, destination?: string) {
    // Resolve against the latest bank, even if other jobs finished or answers changed during generation.
    setData((d) => {
      const target = d.banks.find((item) => accountOf(item) === destination)
      if (!target) return { ...d, banks: [b, ...d.banks], active: b.id }
      return {
        ...d,
        active: target.id,
        banks: d.banks.map((item) => (item === target ? mergeBank(item, b) : item)),
        usage: d.usage?.map((row) => (row.bankId === b.id ? { ...row, bankId: accountOf(target) } : row)),
      }
    })
    const sections=new Set(b.questions.map(q=>sectionOf(q,b.pages)))
    const files=new Set(b.pages.map(p=>p.file||b.file))
    void recordStudyAggregate('资料导入',`整理了「${b.name.slice(0,80)}」，导入 ${b.questions.length} 道题、${sections.size} 个章节、${files.size} 份资料。`,destination||accountOf(b),taskId||b.id)
    if (taskId) manager.remove(taskId)
    setReviewData(null)
    onSaved()
  }

  function openTaskReview(task: BackgroundTask, chooseTarget = false) {
    try {
      const { bank: built, notice } = buildBankFromTask(task)
      setReviewData({
        taskId: task.id,
        destination: task.plan.merge?.account,
        chooseTarget,
        bank: built,
        notice,
        missedFiles: task.missedFiles,
        retriedFiles: task.retriedFiles,
      })
      onReview()
    } catch (e) {
      setError(message(e))
    }
  }

  function saveTaskDirect(task: BackgroundTask) {
    try {
      const { bank: built } = buildBankFromTask(task)
      saveBank(built, task.id, task.plan.merge?.account)
    } catch (e) {
      setError(message(e))
    }
  }

  return { tasks, reviewData, manager, saveBank, openTaskReview, saveTaskDirect }
}
