import { newRun, type Round } from '../features/practice/progress.ts'
import { useLayoutEffect, useState } from 'react'
import { type SessionConfig } from '../features/practice/session.ts'
import type { Bank } from '../core/quiz.ts'
import { sectionOf } from '../core/quiz.ts'
import { example } from '../features/banks/example.ts'
import { accountOf } from '../features/usage/usage.ts'
import type { AppData } from './useAppData.ts'
import type { Navigation } from './useNavigation.ts'
import { usePractice } from '../features/practice/usePractice.ts'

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
  function begin(
    b: Bank,
    ids: number[],
    label: string,
    section = 'all',
    config?: SessionConfig,
    batchUsed?: string[],
  ) {
    if (!ids.length) return
    const target = newRun(b, ids, label, section, config, batchUsed)
    if (config) target.practice = config
    setData((d) => ({ ...d, active: b.id, banks: d.banks.map((t) => (t.id === b.id ? target : t)) }))
    setModal(null)
    setView('练习')
    resetQuestion()
    window.scrollTo(0, 0)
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
