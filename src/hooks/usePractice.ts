import type { Bank, Entry, Attempt, Question } from '../type/quiz.ts'
import type { Data } from '../type/data.ts'
import type { Round } from '../type/practice.ts'
import { currentQuestion } from '../features/practice/currentQuestion.ts'
import { useState, useRef, useEffect } from 'react'
import { useQuestionTimer } from './useQuestionTimer.ts'
import { correctAnswer } from '../core/quiz.ts'
import { record } from '../features/practice/progress.ts'
import { grade } from '../api/study.ts'
import { accountOf } from '../features/usage/usage.ts'
import { message } from '../shared/message.ts'
import { saveGeneratedExplanation } from '../features/practice/questionExplanation.ts'
import { replaceReimportedQuestion } from '../features/practice/questionReimport.ts'
import { usePage } from './usePage.ts'

type PracticeOptions = {
  bank?: Bank
  edit: (fn: (b: Bank) => Partial<Bank>, id?: string) => void
  instant?: boolean
  answerMatch?: Data['answerMatch']
  ready: boolean
  busy: boolean
  setBusy: (value: boolean) => void
  visible: boolean
  shortcutsEnabled: boolean
  closeModal: () => void
  openGrading: () => void
  onComplete: (b: Bank, round: Round) => void
}

export function usePractice({
  bank,
  edit,
  instant,
  answerMatch,
  ready,
  busy,
  setBusy,
  visible,
  shortcutsEnabled,
  closeModal,
  openGrading,
  onComplete,
}: PracticeOptions) {
  const current = currentQuestion(bank)
  const {
    q,
    index,
    entry,
    answered,
    short,
    missing,
    many,
    options,
    activeScope,
    allowed,
    pos,
    next,
    done,
    canSubmit,
    draft,
  } = current
  const [tutorOpen, setTutorOpen] = useState(false)
  const [focus, setFocus] = useState(false)
  const [error, setError] = useState('')
  const card = useRef<HTMLDivElement>(null)
  const tutorWrap = useRef<HTMLDivElement>(null)
  const tutorInput = useRef<HTMLInputElement>(null)
  const [selfCheck, setSelfCheck] = useState(false)
  const gradingClaimed=useRef(false)

  const timer = useQuestionTimer(activeScope?.id, index, visible && !answered && !busy)
  function change(patch: Partial<Entry>) {
    edit((b) => ({ entries: { ...b.entries, [index]: { ...b.entries[index], ...patch } } }))
  }
  function alignQuestion() {
    const paper = card.current
    if (!paper) return
    paper.scrollIntoView({ block: 'start', behavior: 'instant' })
    paper.querySelector<HTMLElement>('.stem')?.focus({ preventScroll: true })
  }
  function go(i: number) {
    if (busy || !allowed.includes(i)) return
    edit((b) => ({ index: i, run: b.run && { ...b.run, cursor: i } }))
    closeModal()
    setError('')
    requestAnimationFrame(alignQuestion)
  }
  function complete() {
    const round = bank?.rounds?.find((r) => r.id === bank.run?.id)
    if (!bank || !round) return
    const ended = { ...round, ended: round.ended ?? Date.now() }
    edit((b) => ({ run: undefined, rounds: b.rounds?.map((r) => (r.id === ended.id ? ended : r)) }))
    setFocus(false)
    onComplete(bank, ended)
  }
  function jumpToTutor() {
    setTutorOpen(true)
    requestAnimationFrame(() => {
      const input = ready ? tutorInput.current : tutorWrap.current?.querySelector<HTMLInputElement>('#secret')
      input?.focus({ preventScroll: true })
      input?.scrollIntoView({
        block: 'center',
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
      })
    })
  }

  function choose(value: string) {
    if (!q) return
    if (answered || busy) return
    const selected = many
      ? draft.includes(value)
        ? draft.filter((v) => v !== value)
        : [...draft, value]
      : [value]
    if (!missing && instant !== false && (q.type === 'single_choice' || q.type === 'true_false'))
      finish({ values: selected, correct: correctAnswer(q, selected, answerMatch) })
    else change({ draft: selected })
    setError('')
  }
  function finish(attempt: Attempt) {
    if (!activeScope || answered) return
    const ms = timer.read()
    const at = Date.now(),
      uid = entry.uid ?? crypto.randomUUID()
    edit((b) =>
      b.run?.id !== activeScope.id || b.entries[index]?.result
        ? {}
        : record(b, index, { ...attempt, ms, at }, ms, at, uid, activeScope.id),
    )
  }
  async function submit(self?: boolean) {
    if (!bank || !q || !canSubmit || answered || busy || gradingClaimed.current) return
    setError('')
    if (!short && !missing) return finish({ values: draft, correct: correctAnswer(q, draft, answerMatch) })
    if (self !== undefined) return finish({ values: draft, correct: self, feedback: '已自行核对' })
    if (!ready) return openGrading()
    gradingClaimed.current=true
    setBusy(true)
    try {
      let usageId:string|undefined
      const result=await grade(q,bank.pages,draft,accountOf(bank),index,r=>usageId=r.id)
      finish({values:draft,...result,usageId})
    } catch (e) {
      setError('待判定 · ' + message(e))
    } finally {
      gradingClaimed.current=false
      setBusy(false)
    }
  }
  function deferGrade() {
    if (!missing || !canSubmit || answered || busy) return
    finish({ values: draft, correct: null, feedback: '已保存作答，暂无参考答案，待补充或重新判定。' })
  }
  function markUnknown() {
    if (answered || busy) return
    setError('')
    finish({ values: ['不会'], correct: false, feedback: '已标记不会并加入本库错题本' })
  }
  function saveExplanation(explanation: Question['explanation']) {
    if (!bank || !q) return
    edit(b=>saveGeneratedExplanation(b,q,entry.uid,explanation),bank.id)
  }
  function replaceQuestion(candidate: Question) {
    if(!bank||!q)return
    edit(b=>replaceReimportedQuestion(b,q,entry.uid,index,candidate),bank.id)
    setSelfCheck(false)
    setError('')
  }
  function readFeedback() {
    const feedback = card.current?.querySelector<HTMLElement>('.feedback')
    feedback?.focus({ preventScroll: true })
    feedback?.scrollIntoView({ block: 'start' })
  }
  function advance() {
    if (done === allowed.length) complete()
    else if (next !== undefined && next !== index) go(next)
  }

  function redo() {
    timer.reset()
    change({ draft: [], result: undefined })
    setSelfCheck(false)
    requestAnimationFrame(alignQuestion)
  }
  function resetQuestion() {
    setSelfCheck(false)
    setTutorOpen(false)
    setError('')
  }
  useEffect(resetQuestion, [bank?.id, index])
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        !shortcutsEnabled ||
        !q ||
        busy ||
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        e.repeat ||
        e.isComposing ||
        e.defaultPrevented ||
        (e.target as HTMLElement).closest(
          'input, textarea, select, [contenteditable], .note-editor, .tutor-card',
        ) ||
        document.getSelection()?.isCollapsed === false
      )
        return
      if (e.key === 'Escape') setFocus(false)
      const target = e.target as HTMLElement
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault()
        const destination = allowed[pos + (e.key === 'ArrowLeft' ? -1 : 1)]
        if (destination !== undefined) go(destination)
      } else if (
        e.key === 'Enter' &&
        !selfCheck &&
        (!target.closest('button') || (answered && target.closest('.options')))
      ) {
        e.preventDefault()
        answered ? advance() : submit()
      } else if (!answered && /^[a-z]$/i.test(e.key)) {
        const option = options.find(
          (o, i) => (q.type === 'true_false' ? 'AB'[i] : o.id.toUpperCase()) === e.key.toUpperCase(),
        )
        if (option) {
          e.preventDefault()
          card.current?.querySelector<HTMLElement>('.stem')?.focus({ preventScroll: true })
          choose(option.id)
        }
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })

  const sheetPage = usePage(allowed, activeScope?.id + '-' + pos, 20, Math.floor(pos / 20))

  return {
    current,
    card,
    tutorWrap,
    tutorInput,
    tutorOpen,
    setTutorOpen,
    focus,
    setFocus,
    busy,
    error,
    setError,
    selfCheck,
    setSelfCheck,
    sheetPage,
    resetQuestion,
    actions: {
      change,
      alignQuestion,
      go,
      complete,
      jumpToTutor,
      choose,
      submit,
      deferGrade,
      markUnknown,
      readFeedback,
      saveExplanation,
      replaceQuestion,
      advance,
      redo,
    },
  }
}
