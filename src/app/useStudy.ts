import {
  newRun,
  roundQuestionIds,
  runQuestionIds,
  sessionProgress,
  validQuestionIds,
  type Round,
} from '../features/practice/progress.ts'
import { useLayoutEffect, useState } from 'react'
import { type SessionConfig } from '../features/practice/session.ts'
import type { Bank } from '../core/quiz.ts'
import { sectionOf } from '../core/quiz.ts'
import { example } from '../features/banks/example.ts'
import { accountOf } from '../features/usage/usage.ts'
import type { AppData } from './useAppData.ts'
import type { Navigation } from './useNavigation.ts'
import { usePractice } from '../features/practice/usePractice.ts'

type PendingSession = {
  bankId: string
  ids: number[]
  label: string
  section: string
  config?: SessionConfig
  batchUsed?: string[]
}

export function useStudy(
  { bank, data, setData, keys, guiding, edit, update }: AppData,
  nav: Navigation,
  busy: boolean,
  setBusy: (value: boolean) => void,
) {
  const {
    view,
    ledger,
    modal,
    setView,
    setModal,
    setMatFocus,
    setManagingId,
    closeModal,
    openModal,
    navigate,
    restoreSourceY,
  } = nav
  const [report, setReport] = useState<{ bankId: string; round: Round }>()
  const [removing, setRemoving] = useState('')
  const [resetTarget, setResetTarget] = useState('')
  const [pendingSession, setPendingSession] = useState<PendingSession>()
  const [lookup, setLookup] = useState<{ initial: string; bankId?: string }>({ initial: '' })

  const practice = usePractice({
    bank,
    edit,
    instant: data.instant,
    answerMatch: data.answerMatch,
    ready: keys.ready,
    busy,
    setBusy,
    visible: view === '练习' && ledger === null,
    shortcutsEnabled: view === '练习' && ledger === null && !modal && !guiding,
    closeModal,
    openGrading: () => openModal('评分设置'),
    onComplete: showReport,
  })
  const { setFocus, setSelfCheck, resetQuestion } = practice
  const { activeScope } = practice.current
  // Only enter at the card for a new question. A citation round-trip restores its own scroll offset.
  useLayoutEffect(() => {
    if (restoreSourceY.current !== null) {
      window.scrollTo(0, restoreSourceY.current)
      restoreSourceY.current = null
    } else if (
      view === '练习' &&
      !guiding &&
      activeScope &&
      window.matchMedia('(max-width: 900px)').matches
    ) {
      practice.actions.alignQuestion()
    }
  }, [view, activeScope?.id, guiding])

  function removeBank() {
    const banks = data.banks.filter((b) => b.id !== removing)
    const active = banks.find((b) => b.id === data.active) ?? banks[0]
    update({ banks, active: active?.id ?? '' })
    if (bank?.id === removing) setFocus(false)
    setManagingId('')
    setResetTarget('')
    setRemoving('')
    navigate('首页')
  }
  function restoreExample() {
    if (data.banks.some((b) => b.id === 'sample')) return
    const sample = { ...example(), usageId: crypto.randomUUID() }
    update({ banks: [...data.banks, sample], active: bank?.id ?? sample.id })
    navigate('首页')
  }
  function launchRun(
    b: Bank,
    ids: number[],
    label: string,
    section: string,
    config?: SessionConfig,
    batchUsed?: string[],
  ) {
    if (!ids.length) return
    const target = newRun(b, ids, label, section, config, batchUsed)
    if (config) target.practice = config
    setData((d) => ({ ...d, active: b.id, banks: d.banks.map((t) => (t.id === b.id ? target : t)) }))
    setPendingSession(undefined)
    setModal(null)
    setView('练习')
    resetQuestion()
    window.scrollTo(0, 0)
  }
  function begin(
    b: Bank,
    ids: number[],
    label: string,
    section = 'all',
    config?: SessionConfig,
    batchUsed?: string[],
  ) {
    const selected = validQuestionIds(b, ids)
    if (!selected.length) return
    launchRun(b, selected, label, section, config, batchUsed)
  }
  function resume(b: Bank) {
    if (!b.run) return
    const info = sessionProgress(b, b.run)
    if (!info.total) return
    setData((d) => ({
      ...d,
      active: b.id,
      banks: d.banks.map((t) =>
        t.id === b.id && t.run ? { ...t, index: info.cursor, run: { ...t.run, cursor: info.cursor } } : t,
      ),
    }))
    setPendingSession(undefined)
    setModal(null)
    setMatFocus(null)
    setView('练习')
    resetQuestion()
    window.scrollTo(0, 0)
  }
  function requestReplayRun(b: Bank) {
    if (!b.run) return
    const ids = runQuestionIds(b, b.run)
    if (!ids.length) return
    setPendingSession({
      bankId: b.id,
      ids,
      label: b.run.label || '未完成练习',
      section: b.run.section || 'all',
      config: b.run.config,
      batchUsed: b.run.batchUsed,
    })
    openModal('场次确认')
  }
  function requestReplayRound(b: Bank, round: Round) {
    const ids = roundQuestionIds(b, round)
    if (!ids.length) return
    setPendingSession({
      bankId: b.id,
      ids,
      label: round.label || '练习场次',
      section: round.section || 'all',
      config: round.config,
      batchUsed: round.batchUsed,
    })
    openModal('场次确认')
  }
  function confirmPendingSession() {
    const pending = pendingSession
    if (!pending) return
    const target = data.banks.find((b) => b.id === pending.bankId)
    const ids = target ? validQuestionIds(target, pending.ids) : []
    if (!target || !ids.length) {
      setPendingSession(undefined)
      setModal(null)
      return
    }
    launchRun(target, ids, pending.label, pending.section, pending.config, pending.batchUsed)
  }
  function cancelPendingSession() {
    setPendingSession(undefined)
  }
  function select(b: Bank, i: number) {
    if (b.run?.ids.includes(i)) {
      edit((t) => ({ index: i, run: t.run && { ...t.run, cursor: i } }), b.id)
      update({ active: b.id })
      setMatFocus(null)
      setView('练习')
      window.scrollTo(0, 0)
    } else begin(b, [i], '单题练习', sectionOf(b.questions[i], b.pages))
  }
  function showReport(b: Bank, r: Round) {
    setReport({ bankId: b.id, round: r })
    navigate('完成')
  }
  function lookupSelection(text: string, owner = view === '练习' ? bank : undefined) {
    if (busy) return
    setLookup({ initial: text.trim().slice(0, 80), bankId: owner ? accountOf(owner) : undefined })
    document.getSelection()?.removeAllRanges()
    openModal('单词查询')
  }

  function resetProgress(resetBankObj: Bank) {
    edit(
      (b) => ({
        index: 0,
        run: undefined,
        entries: Object.fromEntries(
          Object.entries(b.entries).map(([i, e]) => [i, { ...e, draft: [], result: undefined }]),
        ),
      }),
      resetBankObj.id,
    )
    setSelfCheck(false)
    setResetTarget('')
    closeModal()
  }
  function requestReset(id: string) {
    setResetTarget(id)
    openModal('重置进度')
  }
  function requestRemoval(id: string) {
    setRemoving(id)
    openModal('删除题库')
  }
  function resetStudy() {
    setFocus(false)
    setReport(undefined)
  }
  return {
    practice,
    report,
    showReport,
    begin,
    resume,
    requestReplayRun,
    requestReplayRound,
    pendingSession,
    confirmPendingSession,
    cancelPendingSession,
    select,
    resetStudy,
    lookup,
    lookupSelection,
    restoreExample,
    removing,
    resetTarget,
    removeBank,
    resetProgress,
    requestReset,
    requestRemoval,
  }
}
export type Study = ReturnType<typeof useStudy>
