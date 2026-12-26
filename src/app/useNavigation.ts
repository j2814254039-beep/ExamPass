import { useState, useRef } from 'react'
import { type ManageTab } from '../features/banks/BankManageView.tsx'
import { type MaterialFocus } from '../features/materials/MaterialsView.tsx'
import { DEFAULT_SESSION_CONFIG, type SessionConfig } from '../features/practice/session.ts'
import type { Bank, Data, Question } from '../core/quiz.ts'
import { sectionOf, citations } from '../core/quiz.ts'

export type Tab = '首页' | '练习' | '记录' | '资料库' | '助手' | '收藏'
export type PageView = Tab | '题库' | '导入资料' | '设置' | '完成' | '核对题目' | '题库管理' | '刷题设置'
export type Modal = '单词查询' | '答题卡' | '重置进度' | '删除题库' | '评分设置' | '场次确认' | null

export function useNavigation(bank: Bank | undefined, busy: boolean, update: (patch: Partial<Data>) => void) {
  const [view, setView] = useState<PageView>('首页')
  const [ledger, setLedger] = useState<string | null>(null)
  const ledgerScroll = useRef(0)
  function openLedger(filter = '') {
    if (ledger === null) ledgerScroll.current = window.scrollY
    setLedger(filter)
    window.scrollTo(0, 0)
  }
  function closeLedger() {
    setLedger(null)
    requestAnimationFrame(() => window.scrollTo(0, ledgerScroll.current))
  }
  const [modal, setModal] = useState<Modal>(null)
  const [managingId, setManagingId] = useState('')
  const [manageTab, setManageTab] = useState<ManageTab>('chapters')
  const fromSource = useRef<{ view: PageView; y: number }>({ view: '首页', y: 0 })
  const [sessionConfig, setSessionConfig] = useState<SessionConfig>(DEFAULT_SESSION_CONFIG)
  const [matFocus, setMatFocus] = useState<MaterialFocus | null>(null)
  const backLabel = bank?.run ? '返回练习' : '返回首页'
  const returnToStudy = () => navigate(bank?.run ? '练习' : '首页')
  function navigate(target: PageView) {
    if (busy) return
    setLedger(null)
    setMatFocus(null)
    setModal(null)
    setView(target === '练习' && !bank?.run ? '题库' : target)
    window.scrollTo(0, 0)
  }
  function openSourceInMaterials(targetBank: Bank, targetQuestion: Question, includeAnswer: boolean) {
    if (busy) return
    fromSource.current = { view, y: window.scrollY }
    const cited = citations(targetQuestion, targetBank.pages, includeAnswer)
    const first = cited[0] || targetBank.pages[0]
    setMatFocus({
      bankId: targetBank.id,
      file: first?.file || targetBank.file,
      pageIds: cited.map((p) => p.id),
      section: sectionOf(targetQuestion, targetBank.pages),
      questionStem: targetQuestion.stem,
    })
    setModal(null)
    setView('资料库')
    window.scrollTo(0, 0)
  }
  function openChapterMaterials(b: Bank, section: string) {
    if (busy) return
    fromSource.current = { view, y: window.scrollY }
    const qs = b.questions.filter((q) => sectionOf(q, b.pages) === section)
    const pageIds = [
      ...new Set([
        ...qs.flatMap((q) => citations(q, b.pages, true).map((p) => p.id)),
        ...(b.notes?.find((n) => n.section === section)?.refs ?? []),
      ]),
    ]
    setMatFocus({ bankId: b.id, file: '', pageIds, section, chapter: true })
    setModal(null)
    setView('资料库')
    window.scrollTo(0, 0)
  }
  const restoreSourceY = useRef<number | null>(null)
  function returnFromSource() {
    if (busy) return
    restoreSourceY.current = fromSource.current.y
    navigate(fromSource.current.view)
  }
  function openModal(target: Modal) {
    if (!busy) setModal(target)
  }
  function closeModal() {
    setModal(null)
  }
  function openBankSetup(targetBank: Bank, section = 'all', type?: SessionConfig['type']) {
    const saved = targetBank.practice
    const selected = type ?? saved?.type ?? 'all'
    setSessionConfig({
      ...DEFAULT_SESSION_CONFIG,
      ...saved,
      section,
      type: targetBank.questions.some((q) => q.type === selected) ? selected : 'all',
    })
    if (busy) return
    if (targetBank.id !== bank?.id) {
      update({ active: targetBank.id })
    }
    setModal(null)
    setView('刷题设置')
    window.scrollTo(0, 0)
  }
  function openBankManage(bankId: string, tab: ManageTab = 'chapters') {
    if (busy) return
    setManagingId(bankId)
    setManageTab(tab)
    setModal(null)
    setView('题库管理')
    window.scrollTo(0, 0)
  }

  return {
    view,
    setView,
    ledger,
    openLedger,
    closeLedger,
    modal,
    setModal,
    openModal,
    closeModal,
    managingId,
    setManagingId,
    manageTab,
    sessionConfig,
    setSessionConfig,
    matFocus,
    setMatFocus,
    fromSource,
    restoreSourceY,
    returnFromSource,
    openSourceInMaterials,
    openChapterMaterials,
    openBankSetup,
    openBankManage,
    backLabel,
    returnToStudy,
    navigate,
  }
}
export type Navigation = ReturnType<typeof useNavigation>
