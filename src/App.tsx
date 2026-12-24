import { HighlightPaletteContext, StudyScope, useStudySelection } from './Annotations.tsx'
import { StudyText, readingStyle, registerCustomFont } from './Reading.tsx'
import { useState, useEffect, useLayoutEffect, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import {
  BookOpen,
  Home,
  Layers,
  FolderOpen,
  Bookmark,
  Plus,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Check,
  Sparkles,
  ArrowUpRight,
  LayoutGrid,
  RotateCcw,
  Expand,
  Minimize,
  CheckCircle2,
  XCircle,
  Trash2,
  ArrowRight,
  CornerDownLeft,
  ArrowLeft,
  Library,
  FileText,
  NotebookPen,
  SlidersHorizontal,
  Wallet,
  MessageCircle,
  Settings as Gear,
} from 'lucide-react'
import { Logo, Books } from './Artwork.tsx'
import { AssistantView, useAssistantRequests } from './AssistantView.tsx'
import { ApiGuide } from './ApiGuide.tsx'
import { Panel, Settings, Tutor, message, KeyForm } from './Panels.tsx'
import { ImportView, ReviewView } from './ImportView.tsx'
import { HomeView } from './HomeView.tsx'
import { UpdateNotice, UpdateSettings, useUpdates } from './UpdateNotice.tsx'
import { QuickStart, isIntroPage, type IntroPage } from './QuickStart.tsx'
import { BankManageView, type ManageTab, type PracticeScope } from './BankManageView.tsx'
import { MaterialsView, type MaterialFocus } from './MaterialsView.tsx'
import { PracticeSetupView } from './PracticeSetupView.tsx'
import { TaskDock } from './TaskDock.tsx'
import { DEFAULT_SESSION_CONFIG, sessionSummary, type SessionConfig } from './session.ts'
import { buildBankFromTask, createTaskManager, type BackgroundTask } from './tasks.ts'
import { grade, hasKey, setAiConfig, setActiveKeySlot } from './ai.ts'
import type { Bank, Entry, Data, Attempt, Question, ThemeId } from './quiz.ts'
import { types, correctAnswer, sectionOf, sortSections, citations, originSummary } from './quiz.ts'
import { example, initialData } from './example.ts'
import { RequestCost, UsageView } from './UsageView.tsx'
import { accountOf, charge, money, onUsage, updateUsage } from './usage.ts'
import { mergeBank } from './merge.ts'
import { loadAllFontBinaries, restore } from './storage.ts'

type Tab = '首页' | '练习' | '题库' | '资料库' | '助手' | '收藏'
const tabs: readonly [Tab, typeof BookOpen, string][] = [
  ['首页', Home, 'main'],
  ['练习', BookOpen, 'write'],
  ['题库', Layers, 'books'],
  ['资料库', FolderOpen, 'read'],
  ['助手', MessageCircle, 'chat'],
  ['收藏', Bookmark, 'love'],
]
type PageView = IntroPage | '核对题目' | '题库管理' | '刷题设置'
type Modal = '答题卡' | '重置进度' | '删除题库' | '练习结果' | '评分设置' | null
const empty: Entry = {}
const icons = __APP_ICONS__

function App({ data: initial, save }: { data: Data; save?: (value: Data) => Promise<void> }) {
  useStudySelection()
  const [data, setData] = useState(initial)
  const assistantRequests = useAssistantRequests(data.assistant)
  const updates = useUpdates()
  const [storageError, setStorageError] = useState(!save)
  const [ready, setReady] = useState(false)
  const [view, setView] = useState<PageView>(
    !initial.introDismissed && isIntroPage(initial.introPage) ? initial.introPage : '首页',
  )
  const guiding = !data.introDismissed
  useEffect(() => {
    if (guiding && isIntroPage(view) && view !== (data.introPage ?? '首页')) {
      setData((d) => ({ ...d, introPage: view }))
    }
  }, [guiding, view, data.introPage])
  const [ledger, setLedger] = useState<string | null>(null)
  const ledgerScroll = useRef(0)
  const usage = data.usage ?? []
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
  const [scope, setScope] = useState<PracticeScope | null>(null)
  const [sessionConfig, setSessionConfig] = useState<SessionConfig>(DEFAULT_SESSION_CONFIG)
  const [matFocus, setMatFocus] = useState<MaterialFocus | null>(null)
  const [tutorOpen, setTutorOpen] = useState(false)
  const [focus, setFocus] = useState(false)
  const [busy, setBusy] = useState(false)
  const [tasks, setTasks] = useState<BackgroundTask[]>([])
  const [reviewData, setReviewData] = useState<{
    taskId: string
    destination?: string
    chooseTarget?: boolean
    bank: Bank
    notice: string
    missedFiles: string[]
    retriedFiles: string[]
  } | null>(null)
  const taskManager = useRef<ReturnType<typeof createTaskManager> | null>(null)
  if (!taskManager.current) taskManager.current = createTaskManager(setTasks)
  const [error, setError] = useState('')
  const [removing, setRemoving] = useState('')
  const [resetTarget, setResetTarget] = useState('')
  const [search, setSearch] = useState('')
  const [bankFilter, setBankFilter] = useState('all')
  const [sgToast, setSgToast] = useState('')
  const logoClicks = useRef<number[]>([])
  const card = useRef<HTMLDivElement>(null)
  const tutorWrap = useRef<HTMLDivElement>(null)
  const tutorInput = useRef<HTMLInputElement>(null)
  const showGuide = useRef<() => void>(null)

  useEffect(() => onUsage((item) => {
    setData((d) => ({ ...d, usage: updateUsage(d.usage ?? [], item) }))
  }), [])
  useEffect(() => {
    loadAllFontBinaries()
      .then((fonts) => Promise.all(fonts.map((f) => registerCustomFont(f.id, f.data).catch(() => {}))))
      .catch(() => {})
  }, [])
  const activeSlot = data.assistant?.activeProfileId || 'default'
  useLayoutEffect(() => {
    setActiveKeySlot(activeSlot)
    setAiConfig(data.ai)
  }, [data.ai, activeSlot])
  useEffect(() => {
    let current = true
    setReady(false)
    hasKey(activeSlot).then(ok => { if (current) setReady(ok) }).catch(() => {})
    return () => { current = false }
  }, [activeSlot])
  useLayoutEffect(() => {
    if (data !== initial) save?.(data).catch(() => setStorageError(true))
  }, [data])
  const currentTheme: ThemeId = data.theme || 'minimal-light'
  const icon = icons[currentTheme] ?? icons['minimal-light']
  useEffect(() => {
    document.documentElement.dataset.theme = currentTheme
    const tabIcon = document.querySelector<HTMLLinkElement>('link[rel="icon"]')
    if (tabIcon) tabIcon.href = icon.tab
  }, [currentTheme, icon])
  useEffect(() => {
    setSearch('')
    setBankFilter('all')
  }, [view])

  const keys = { ready, onKey: setReady, apiUrl: data.ai?.apiUrl }
  const bank = data.banks.find((b) => b.id === data.active) || data.banks.at(0)
  const questions = bank?.questions ?? []
  const entries = bank?.entries ?? {}
  const pages = bank?.pages ?? []
  const backLabel = bank ? '返回练习' : '返回首页'
  const returnToStudy = () => navigate(bank ? '练习' : '首页')
  const activeScope = scope && scope.bankId === bank?.id ? scope : null
  const rawAllowed = activeScope?.ids?.length
    ? activeScope.ids.filter(
        (i) => i >= 0 && i < questions.length && (!bank?.onlyOriginal || questions[i].source.kind === 'original'),
      )
    : questions
        .map((_, i) => i)
        .filter((i) => {
          const item = questions[i]
          if (bank?.onlyOriginal && item.source.kind !== 'original') return false
          if (!activeScope) return true
          if (activeScope.section && sectionOf(item, pages) !== activeScope.section) return false
          if (activeScope.type && item.type !== activeScope.type) return false
          if (activeScope.origin && item.source.kind !== activeScope.origin) return false
          if (activeScope.onlyWrong && !entries[i]?.wrong) return false
          return true
        })
  const allowed = rawAllowed.length ? rawAllowed : questions.map((_, i) => i)
  const index = bank && allowed.includes(bank.index) ? bank.index : allowed[0]
  const q = bank && questions[index]
  const bankSections = sortSections(questions.map((item) => sectionOf(item, pages)))
  const entry = entries[index] || empty
  const result = entry.result
  const draft = entry.draft || []
  const answered = !!result
  const short = q?.type === 'short_answer'
  const many = q?.type === 'multiple_choice'
  const fill = q?.type === 'fill_blank'
  const matching = q?.type === 'matching'
  const options =
    q?.type === 'true_false'
      ? [
          { id: '正确', text: '正确' },
          { id: '错误', text: '错误' },
        ]
      : matching
        ? []
        : q?.options ?? []
  const pos = allowed.indexOf(index)
  const done = allowed.filter((i) => entries[i]?.result).length
  const passed = allowed.filter((i) => entries[i]?.result?.correct).length
  const next = pos < allowed.length - 1 ? allowed[pos + 1] : allowed.find((i) => !entries[i]?.result)
  const canSubmit = !!q && Array.from({ length: fill || matching ? q.answer.values.length : 1 }, (_, i) =>
    draft[i]?.trim(),
  ).every(Boolean)
  const source = q && pages.find((p) => q.source.refs.includes(p.id))
  const isOriginal = q?.source.kind === 'original'
  const hasMixed =
    questions.some((x) => x.source.kind === 'derived') && questions.some((x) => x.source.kind === 'original')

  function update(patch: Partial<Data>) {
    setData((d) => ({ ...d, ...patch }))
  }
  function edit(fn: (b: Bank) => Partial<Bank>, id = bank?.id) {
    setData((d) => ({ ...d, banks: d.banks.map((b) => (b.id === id ? { ...b, ...fn(b) } : b)) }))
  }
  function change(patch: Partial<Entry>) {
    edit((b) => ({ entries: { ...b.entries, [index]: { ...b.entries[index], ...patch } } }))
  }
  function openSetup(action:'guide'|'secret'|'guide-check'){
    if(action==='guide')return showGuide.current?.()
    const el=document.getElementById(action)
    el?.focus({preventScroll:true})
    el?.scrollIntoView({block:'center'})
  }
  function replayIntro() {
    setFocus(false)
    update({ introDismissed: false, introPage: '首页' })
    navigate('首页')
  }
  function navigate(target: PageView) {
    if (busy) return
    setLedger(null)
    if (target !== '资料库') setMatFocus(null)
    setModal(null)
    setView(target)
    window.scrollTo(0, 0)
  }
  function openSourceInMaterials(targetBank: Bank, targetQuestion: Question, includeAnswer: boolean) {
    if (busy) return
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
  function openModal(target: Modal) {
    if (!busy) setModal(target)
  }
  function closeModal() {
    setModal(null)
  }
  function openBankSetup(targetBank: Bank) {
    if (busy) return
    if (targetBank.id !== bank?.id) {
      update({ active: targetBank.id })
      setScope(null)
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
  function removeBank() {
    const banks = data.banks.filter((b) => b.id !== removing)
    const active = banks.find((b) => b.id === data.active) ?? banks[0]
    update({ banks, active: active?.id ?? '' })
    if (scope?.bankId === removing) setScope(null)
    if (bank?.id === removing) setFocus(false)
    setManagingId('')
    setResetTarget('')
    setRemoving('')
    navigate('题库')
  }
  function restoreExample() {
    if (data.banks.some((b) => b.id === 'sample')) return
    const sample = { ...example(), usageId: crypto.randomUUID() }
    update({ banks: [...data.banks, sample], active: bank?.id ?? sample.id })
    navigate(bank ? '题库' : '首页')
  }
  function saveBank(b: Bank, taskId?: string, destination?: string) {
    // Resolve against the latest bank, even if other jobs finished or answers changed during generation.
    setData(d => {
      const target = d.banks.find(item => accountOf(item) === destination)
      if (!target) return { ...d, banks: [b, ...d.banks], active: b.id }
      return {
        ...d,
        active: target.id,
        banks: d.banks.map(item => item === target ? mergeBank(item, b) : item),
        usage: d.usage?.map(row => row.bankId === b.id ? { ...row, bankId: accountOf(target) } : row),
      }
    })
    if (taskId) taskManager.current!.remove(taskId)
    setScope(null)
    setReviewData(null)
    setView('练习')
    window.scrollTo(0, 0)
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
      setModal(null)
      setView('核对题目')
      window.scrollTo(0, 0)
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
  useEffect(() => {
    const win = window as Window & { examBack?: () => boolean }
    win.examBack = () => {
      if (ledger !== null) {
        closeLedger()
        return true
      }
      if (modal) {
        if (!busy) setModal(null)
        return true
      }
      if (view === '题库管理') {
        if (!busy) setView('题库')
        return true
      }
      if (view !== '首页') {
        if (!busy) setView('首页')
        return true
      }
      return false
    }
    return () => {
      delete win.examBack
    }
  }, [view, modal, busy, ledger])

  function go(i: number) {
    if (busy) return
    edit(() => ({ index: i }))
    setModal(null)
    setView('练习')
    setError('')
    window.scrollTo(0, 0)
  }
  function select(b: Bank, i = b.index, targetView: PageView = '练习', nextScope: PracticeScope | null = null) {
    const safeIdx = Math.max(0, Math.min(i, b.questions.length - 1))
    update({
      active: b.id,
      banks: data.banks.map((t) =>
        t.id === b.id
          ? { ...b, index: safeIdx, onlyOriginal: b.onlyOriginal && b.questions[safeIdx].source.kind === 'original' }
          : t,
      ),
    })
    setScope(nextScope)
    setModal(null)
    setView(targetView)
    setError('')
    window.scrollTo(0, 0)
  }
  function jumpToTutor() {
    setTutorOpen(true)
    setTimeout(() => {
      if (ready) tutorInput.current?.focus({ preventScroll: true })
      else (tutorWrap.current?.querySelector('#secret') as HTMLInputElement | null)?.focus({ preventScroll: true })
    }, 80)
  }
  function choose(value: string) {
    if (answered || busy) return
    const selected = many
      ? draft.includes(value)
        ? draft.filter((v) => v !== value)
        : [...draft, value]
      : [value]
    change({ draft: selected })
    setError('')
  }
  function finish(attempt: Attempt) {
    change({
      result: attempt,
      wrong: entry.wrong || !attempt.correct,
      history: [...(entry.history || []), attempt],
    })
  }
  async function submit(self?: boolean) {
    if (!bank || !q || !canSubmit || answered || busy) return
    setError('')
    if (!short) return finish({ values: draft, correct: correctAnswer(q, draft) })
    if (self !== undefined) return finish({ values: draft, correct: self, feedback: '已自行核对' })
    if (!ready) return openModal('评分设置')
    setBusy(true)
    try {
      finish({ values: draft, ...(await grade(q, bank.pages, draft, accountOf(bank), index)) })
    } catch (e) {
      setError('待判定 · ' + message(e))
    } finally {
      setBusy(false)
    }
  }
  function markUnknown() {
    if (answered || busy) return
    setError('')
    finish({ values: ['不会'], correct: false, feedback: '已标记不会并加入本库错题本' })
  }
  function advance() {
    if (done === allowed.length) openModal('练习结果')
    else if (next !== undefined && next !== index) go(next)
  }
  const [selfCheck, setSelfCheck] = useState(false)
  useEffect(() => {
    setSelfCheck(false)
    setTutorOpen(false)
    setError('')
  }, [bank?.id, index])
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        ledger !== null ||
        view !== '练习' ||
        !q ||
        modal ||
        busy ||
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        e.repeat ||
        (e.target as HTMLElement).matches('input, textarea, select')
      )
        return
      if (e.key === 'Escape') setFocus(false)
      if (e.key === 'ArrowLeft' && pos > 0) go(allowed[pos - 1])
      if (e.key === 'ArrowRight' && pos < allowed.length - 1) go(allowed[pos + 1])
      if (e.key === 'Enter' && !(e.target as HTMLElement).matches('button')) answered ? advance() : submit()
      if (/^[a-z]$/i.test(e.key)) {
        const option = options.find((o) => o.id.toUpperCase() === e.key.toUpperCase())
        if (option) choose(option.id)
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })

  const sheet = bank && (
    <>
      <div className="between">
        <h3>
          <LayoutGrid />
          答题卡
        </h3>
        <span className="muted">
          已答 <b>{done}</b> / {allowed.length}
        </span>
      </div>
      <progress aria-label="答题进度" value={done} max={allowed.length} />
      <div className="numbers">
        {allowed.map((i, n) => {
          const r = entries[i]?.result
          return (
            <button
              key={i}
              aria-label={`第 ${n + 1} 题${r ? (r.correct ? ' 正确' : ' 错误') : ' 未答'}`}
              disabled={busy}
              className={r ? (r.correct ? 'right' : 'wrong') : ''}
              aria-current={i === index ? 'step' : undefined}
              onClick={() => go(i)}
            >
              {n + 1}
              {r && (r.correct ? <Check /> : <XCircle />)}
            </button>
          )
        })}
      </div>
      <div className="legend">
        <span>当前</span>
        <span>正确</span>
        <span>错误</span>
        <span>未答</span>
      </div>
      {bankSections.length > 1 && (
        <label className="field sheet-section">
          <small>按章节筛选</small>
          <select
            aria-label="答题卡按章节筛选"
            value={activeScope?.section || 'all'}
            disabled={busy}
            onChange={(e) => {
              const sec = e.target.value
              if (sec === 'all') {
                setScope(null)
              } else {
                const first = questions.findIndex((item) => sectionOf(item, bank.pages) === sec)
                setScope({ bankId: bank.id, section: sec, label: sec })
                if (first >= 0) edit(() => ({ index: first }))
              }
              setModal(null)
            }}
          >
            <option value="all">全部章节（{questions.length} 题）</option>
            {bankSections.map((sec) => (
              <option key={sec} value={sec}>
                {sec}（{questions.filter((item) => sectionOf(item, bank.pages) === sec).length}）
              </option>
            ))}
          </select>
        </label>
      )}
      {hasMixed && (
        <label className="only">
          <input
            type="checkbox"
            checked={!!bank.onlyOriginal}
            disabled={busy}
            onChange={(e) => {
              const on = e.target.checked
              edit(() => ({
                onlyOriginal: on,
                index: on && !isOriginal ? questions.findIndex((x) => x.source.kind === 'original') : index,
              }))
              setModal(null)
            }}
          />
          只看原题
        </label>
      )}
      <div className="sheet-actions">
        <button data-pose="hint" className="outline" disabled={busy} onClick={() => navigate('刷题设置')}>
          <SlidersHorizontal size={15} />
          返回设置
        </button>
        <button className="outline" disabled={busy} onClick={() => openModal('练习结果')}>
          结束本轮
        </button>
      </div>
    </>
  )

  const allItems = data.banks.flatMap((b) =>
    b.questions.map((item, i) => ({ b, item, i, e: b.entries[i] })),
  )
  const savedEntries = allItems.filter(
    ({ b, item, e }) =>
      e?.saved &&
      (bankFilter === 'all' || b.id === bankFilter) &&
      (!search.trim() || item.stem.toLowerCase().includes(search.trim().toLowerCase())),
  )
  const totalWrong = allItems.filter(({ e }) => e?.wrong).length
  const totalSaved = allItems.filter(({ e }) => e?.saved).length
  const totalQuestions = data.banks.reduce((s, b) => s + b.questions.length, 0)
  const totalAnswered = data.banks.reduce(
    (s, b) => s + Object.values(b.entries).filter((e) => e.result).length,
    0,
  )
  const topTab =
    tabs.find((x) => x[0] === view)?.[0] ||
    (view === '题库管理' ? '题库' : view === '刷题设置' ? '练习' : null)
  const showExplanation = answered || selfCheck
  const resetBankObj = data.banks.find((b) => b.id === (resetTarget || bank?.id)) || bank
  const managedBank = data.banks.find((b) => b.id === managingId) || bank

  function onLogoClick() {
    const now = Date.now()
    logoClicks.current = [...logoClicks.current.filter((t) => now - t < 2500), now]
    if (logoClicks.current.length >= 5) {
      logoClicks.current = []
      update({ steinsGateUnlocked: true, theme: 'steins-gate', decorations: true })
      setSgToast('WORLD LINE 1.048596 · 隐藏主题「命运石之门」已激活！El Psy Kongroo.')
      setTimeout(() => setSgToast(''), 4500)
      return
    }
    navigate('首页')
  }

  const minimalTheme = currentTheme === 'minimal-light' || currentTheme === 'minimal-dark'
  const focused = ledger === null && !!bank && focus && view === '练习'
  return (
    <HighlightPaletteContext.Provider
      value={{
        theme: currentTheme,
        customColors: data.reading?.customColors || [],
        onAddCustomColor: (item) =>
          setData((d) => ({
            ...d,
            reading: {
              ...d.reading,
              customColors: [...(d.reading?.customColors || []), item],
            },
          })),
      }}
    >
      <div style={readingStyle(currentTheme, data.reading)} className={focused ? 'app focused' : minimalTheme || data.decorations === false ? 'app' : 'app illustrated'}>
      <aside className="rail" aria-label="主导航">
        <button className="brand" onClick={onLogoClick}>
          <Logo src={icon.logo} />
          <span className="brand-text">
            <b>ExamPass</b>
            <small>
              {currentTheme === 'steins-gate' || currentTheme === 'steins-gate-light'
                ? 'LAB MEM 004 · 1.048596'
                : '漫画复习台'}
            </small>
          </span>
        </button>
        <nav className="rail-nav">
          {tabs.map(([label, Icon, pose]) => (
            <button
              key={label}
              data-pose={pose}
              aria-current={ledger === null && topTab === label ? 'page' : undefined}
              onClick={() => navigate(label)}
            >
              <Icon />
              <span>{label}</span>
            </button>
          ))}
        </nav>
        <div className="rail-foot">
          <button className="meter" aria-label="AI 消费明细" onClick={() => ledger === null ? openLedger() : closeLedger()}>
            <span><Wallet />累计消费</span>
            <b>{money(usage)}</b>
            {usage[0] && <small>本次 · {usage[0].purpose} {charge(usage[0])}</small>}
          </button>
          <button data-pose="books" className="solid rail-import" onClick={() => navigate('导入资料')}>
            <Plus size={19} />
            导入资料
          </button>
          <button
            data-pose="hint"
            className={view === '设置' ? 'outline rail-setting active-setting' : 'outline rail-setting'}
            aria-label="设置"
            title="设置与主题"
            aria-pressed={view === '设置'}
            onClick={() => navigate(view === '设置' ? '首页' : '设置')}
          >
            <Gear size={18} />
            设置
          </button>
        </div>
      </aside>

      <div className="stage">
        <header className="mobile-bar">
          <button className="brand" onClick={onLogoClick}>
            <Logo src={icon.logo} />
            ExamPass
          </button>
          <div className="row actions">
            <button className="icon" aria-label="AI 消费明细" onClick={() => ledger === null ? openLedger() : closeLedger()}>
              <Wallet />
            </button>
            <button
              data-pose="hint"
              className="icon"
              aria-label="打开设置"
              title="设置"
              aria-pressed={view === '设置'}
              onClick={() => navigate(view === '设置' ? '首页' : '设置')}
            >
              <Gear />
            </button>
            <button data-pose="books" className="solid" onClick={() => navigate('导入资料')}>
              <Plus size={18} />
              导入
            </button>
          </div>
        </header>

        {ledger !== null && (
          <main className="wrap">
            <UsageView rows={usage} tasks={tasks} banks={data.banks} initial={ledger} close={closeLedger} />
          </main>
        )}
        <main className="wrap" hidden={ledger !== null}>
        {storageError && <p role="alert">设备存储不可用，当前更改可能无法保留。请检查可用空间与权限。</p>}

        {view === '首页' && <UpdateNotice updates={updates} />}
        {guiding && isIntroPage(view) && !focused && (
          <QuickStart
            page={view}
            bank={bank}
            keys={keys}
            go={(target) => {
              if (target === '资料库' && view === '练习' && bank && q) openSourceInMaterials(bank, q, showExplanation)
              else {setFocus(false);navigate(target)}
            }}
            openSetup={openSetup}
            answered={showExplanation}
            canSubmit={canSubmit}
            short={short}
            cited={!!matFocus}
            dismiss={() => update({ introDismissed: true, introPage: undefined })}
          />
        )}
        {!bank && (view === '首页' || view === '练习' || view === '题库') && (
          <section className="page-view">
            <div className="card empty-state empty-banks stack" data-pose="books">
              <h1>还没有题库</h1>
              <p>导入课件或粘贴题目，创建第一份题库。</p>
              <div className="row">
                <button className="solid" onClick={() => navigate('导入资料')}>
                  <Plus />导入复习资料
                </button>
                <button className="outline" onClick={restoreExample}>
                  <RotateCcw />恢复示例题库
                </button>
              </div>
              <small>示例和带标准答案的本地提取都能离线使用。恢复示例只会重新加入题目，不会恢复旧记录。</small>
              <button className="link" onClick={() => navigate('设置')}>了解并配置 AI</button>
              {!guiding && <button className="link" onClick={replayIntro}>新手引导</button>}
            </div>
          </section>
        )}
        {sgToast && (
          <div className="sg-toast" role="status">
            {sgToast}
          </div>
        )}
        {view === '首页' && bank && (
          <HomeView
            banks={data.banks}
            activeBank={bank}
            theme={currentTheme}
            onReplay={guiding ? undefined : replayIntro}
            onContinuePractice={() => navigate('练习')}
            onOpenSetup={(b) => openBankSetup(b)}
            onPracticeSection={(b, sec, firstIdx) =>
              select(b, firstIdx, '练习', { bankId: b.id, section: sec, label: sec })
            }
            onOpenManage={(id) => openBankManage(id, 'chapters')}
            onOpenWrong={(id) => openBankManage(id, 'wrong')}
            onOpenBanks={() => navigate('题库')}
            onOpenMaterials={() => navigate('资料库')}
          />
        )}

        {view === '导入资料' && (
          <ImportView
            banks={data.banks}
            usage={usage}
            keys={keys}
            backLabel={backLabel}
            close={returnToStudy}
            add={(b, destination) => saveBank(b, undefined, destination)}
            onEnqueue={(task) => taskManager.current!.enqueue(task)}
          />
        )}

        {view === '核对题目' && reviewData && (
          <ReviewView
            key={reviewData.taskId}
            initial={reviewData.bank}
            banks={data.banks}
            usage={usage}
            initialTarget={reviewData.destination}
            chooseTarget={reviewData.chooseTarget}
            notice={reviewData.destination && !data.banks.some(b => accountOf(b) === reviewData.destination)
              ? '原题库已删除，保存时将新建题库。' + reviewData.notice : reviewData.notice}
            missedFiles={reviewData.missedFiles}
            retriedFiles={reviewData.retriedFiles}
            backLabel={backLabel}
            onBack={returnToStudy}
            onSave={(b, destination) => saveBank(b, reviewData.taskId, destination)}
          />
        )}

        {view === '设置' && (
          <div className={guiding?'page-view guided-settings':'page-view'}>
            <div className="page-head between">
              <div className="row">
                <button className="outline" onClick={returnToStudy}>
                  <ArrowLeft />
                  {backLabel}
                </button>
                <div>
                  <h1 data-pose="hint">设置与偏好</h1>
                  <p className="muted">管理 DeepSeek API Key、AI 讲解风格与本地学习备忘</p>
                </div>
              </div>
            </div>
            <ApiGuide key={(guiding ? 'guided' : 'normal') + activeSlot} apiUrl={keys.apiUrl} startOpen={guiding && !ready} showGuide={showGuide}>
              <button className="outline billing-shortcut" onClick={() => openLedger()}>
                <Wallet />AI 消费明细 · {money(usage)}
              </button>
              {!guiding && <button className="link" onClick={() => openSetup('secret')}>填写 API Key</button>}
              {!guiding && <button className="link" onClick={replayIntro}>重看新手引导</button>}
            </ApiGuide>
            <UpdateSettings updates={updates} />
            <Settings
              keys={keys}
              data={data}
              update={update}
              continueGuide={guiding ? () => navigate('导入资料') : undefined}
            />
          </div>
        )}

        {view === '资料库' && (
          <MaterialsView
            banks={data.banks}
            materials={data.materials || []}
            focus={matFocus}
            keyReady={ready}
            onClearFocus={() => setMatFocus(null)}
            onReturnToQuestion={returnToStudy}
            onAddMaterials={(docs) =>
              update({ materials: [...docs, ...(data.materials || [])] })
            }
            onDeleteMaterial={(id) =>
              update({ materials: (data.materials || []).filter((m) => m.id !== id) })
            }
            onSaveNotes={(bankId, notes) => edit(b => ({
              notes: [...notes, ...(b.notes ?? []).filter(n => b.annotations?.['chapter:'+n.section]?.length && !notes.some(next=>next.section===n.section))]
            }), bankId)}
            onAnnotate={(owner, slot, items) => {
              if (owner.bankId) edit(b=>({ annotations:{ ...b.annotations, [slot]:items } }),owner.bankId)
              else setData(d=>({...d,materials:d.materials?.map(m=>m.id===owner.materialId?
                {...m,annotations:{...m.annotations,[slot]:items}}:m)}))
            }}
            onOpenQuestion={(b, qi) => select(b, qi, '练习', null)}
            onOpenSettings={() => navigate('设置')}
          />
        )}

        {view === '刷题设置' && bank && (
          <PracticeSetupView
            key={bank.id}
            bank={bank}
            initialConfig={sessionConfig}
            activeSessionSummary={
              activeScope ? `${activeScope.label}（已答 ${done} / ${allowed.length} 题）` : undefined
            }
            onResume={() => navigate('练习')}
            onOpenManage={() => openBankManage(bank.id, 'chapters')}
            onOpenBanks={() => navigate('题库')}
            onStart={(nextConfig, ids, clearPrev) => {
              setSessionConfig(nextConfig)
              let targetBank = bank
              if (clearPrev) {
                const nextEntries = { ...bank.entries }
                for (const id of ids) {
                  if (nextEntries[id]) nextEntries[id] = { ...nextEntries[id], result: undefined, draft: [] }
                }
                targetBank = { ...bank, entries: nextEntries }
              }
              setSelfCheck(false)
              select(targetBank, ids[0], '练习', {
                bankId: bank.id,
                ids,
                label: sessionSummary(nextConfig, ids.length),
              })
            }}
          />
        )}

        {view === '题库管理' && managedBank && (
          <BankManageView
            key={managedBank.id + '-' + manageTab}
            bank={managedBank}
            initialTab={manageTab}
            keyReady={ready}
            onOpenSettings={() => navigate('设置')}
            onOpenSetup={() => openBankSetup(managedBank)}
            onBack={() => navigate('题库')}
            onPractice={(nextScope, startIndex = managedBank.index, clearWrongResults = false) => {
              let targetBank = managedBank
              if (clearWrongResults) {
                const nextEntries = { ...managedBank.entries }
                Object.entries(nextEntries).forEach(([k, v]) => {
                  if (v?.wrong) nextEntries[Number(k)] = { ...v, result: undefined, draft: [] }
                })
                targetBank = { ...managedBank, entries: nextEntries }
              }
              setSelfCheck(false)
              select(targetBank, startIndex, '练习', nextScope || null)
            }}
            onViewSource={(idx) => {
              const targetQ = managedBank.questions[idx]
              if (targetQ) openSourceInMaterials(managedBank, targetQ, true)
            }}
            onUpdateBank={(fn) => edit(fn, managedBank.id)}
            onReset={() => {
              setResetTarget(managedBank.id)
              openModal('重置进度')
            }}
            onDelete={() => {
              setRemoving(managedBank.id)
              openModal('删除题库')
            }}
          />
        )}

        {view === '题库' && bank && (
          <div className="page-view">
            <div className="page-head between">
              <div>
                <h1 data-pose="books">题库管理</h1>
                <p className="muted">按题库独立管理章节、题型与专属错题本，随时切换或导入新资料</p>
              </div>
              <div className="row manage-head-actions">
                {!data.banks.some((b) => b.id === 'sample') && (
                  <button className="outline" onClick={restoreExample}>
                    <RotateCcw />恢复示例题库
                  </button>
                )}
                <button data-pose="books" className="solid" onClick={() => navigate('导入资料')}>
                  <Plus size={18} />导入资料
                </button>
              </div>
            </div>

            <div className="stat-grid">
              <div className="card stat">
                <span className="muted">题库总数</span>
                <strong>{data.banks.length}</strong>
              </div>
              <div className="card stat">
                <span className="muted">题目总数</span>
                <strong>{totalQuestions}</strong>
              </div>
              <div className="card stat">
                <span className="muted">累计已答</span>
                <strong>{totalAnswered}</strong>
              </div>
              <div className="card stat">
                <span className="muted">错题 / 收藏</span>
                <strong>
                  {totalWrong} / {totalSaved}
                </strong>
              </div>
            </div>

            <div className="bank-grid">
              {data.banks.map((b) => {
                const answeredList = Object.values(b.entries).filter((e) => e.result)
                const bDone = answeredList.length
                const bRight = answeredList.filter((e) => e.result?.correct).length
                const bWrong = Object.values(b.entries).filter((e) => e.wrong).length
                const bSaved = Object.values(b.entries).filter((e) => e.saved).length
                const bOrig = b.questions.filter((x) => x.source.kind === 'original').length
                const bDerived = b.questions.length - bOrig
                const bSections = new Set(b.questions.map((x) => sectionOf(x, b.pages))).size
                const bTypes = new Set(b.questions.map((x) => x.type)).size
                const rate = bDone ? Math.round((bRight / bDone) * 100) : 0
                const isActive = bank.id === b.id
                return (
                  <article key={b.id} className={isActive ? 'card bank-card active' : 'card bank-card'}>
                    <div className="between">
                      <div className="row">
                        <Library size={20} />
                        <h3>{b.name}</h3>
                        {b.id === 'sample' && <span className="badge">示例</span>}
                        {isActive && <span className="badge active-badge">当前练习</span>}
                      </div>
                      <button
                        className="icon"
                        title="删除题库"
                        aria-label={'删除' + b.name}
                        onClick={() => {
                          setRemoving(b.id)
                          openModal('删除题库')
                        }}
                      >
                        <Trash2 />
                      </button>
                    </div>
                    <small className="bank-file">
                      来源：{b.file} · {b.pages.length} 页 · {bSections} 个章节 · {bTypes} 种题型
                    </small>
                    <div className="bank-progress">
                      <div className="between">
                        <small>
                          已答 {bDone} / {b.questions.length} 题
                        </small>
                        <small>{bDone ? `正确率 ${rate}%` : '尚未作答'}</small>
                      </div>
                      <progress value={bDone} max={b.questions.length} />
                    </div>
                    <div className="bank-meta">
                      <span>原题 {bOrig}</span>
                      <span>非原题 {bDerived}</span>
                      <span>错题 {bWrong}</span>
                      <span>收藏 {bSaved}</span>
                    </div>
                    <button className="bank-cost link" onClick={() => openLedger(accountOf(b))}>
                      <Wallet />本库消费 · {money(usage.filter((r) => r.bankId === accountOf(b)))}<ChevronRight />
                    </button>
                    <div className="between bank-actions">
                      <div className="row">
                        <button data-pose="hint" className="outline" onClick={() => openBankManage(b.id, 'chapters')}>
                          <SlidersHorizontal size={15} />
                          管理题库
                        </button>
                        <button
                          data-pose="oops"
                          className={bWrong ? 'outline review-action' : 'outline'}
                          onClick={() => openBankManage(b.id, 'wrong')}
                        >
                          <NotebookPen size={15} />
                          错题本{bWrong > 0 ? ` (${bWrong})` : ''}
                        </button>
                      </div>
                      <button data-pose="go" className={isActive ? 'solid' : 'outline'} onClick={() => openBankSetup(b)}>
                        练习
                        <ChevronRight size={17} />
                      </button>
                    </div>
                  </article>
                )
              })}
            </div>
          </div>
        )}

        {view === '助手' && (
          <AssistantView
            data={data}
            keys={keys}
            requests={assistantRequests}
            updateAssistant={(patch) => setData((d) => {
              const current = d.assistant || {}
              const changes = typeof patch === 'function' ? patch(current) : patch
              return changes ? { ...d, assistant: { ...current, ...changes } } : d
            })}
            onOpenSettings={() => navigate('设置')}
          />
        )}

        {view === '收藏' && (
          <div className="page-view">
            <div className="page-head between">
              <div>
                <h1 data-pose="love">我的收藏</h1>
                <p className="muted">共 {totalSaved} 道已收藏题目，方便考前快速回看重点</p>
              </div>
              <button className="outline" onClick={returnToStudy}>
                <ArrowLeft />
                {backLabel}
              </button>
            </div>

            <div className="card filter-bar">
              <input
                placeholder="按题干关键词搜索…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <select
                aria-label="按题库筛选"
                value={bankFilter}
                onChange={(e) => setBankFilter(e.target.value)}
              >
                <option value="all">全部题库（{data.banks.length}）</option>
                {data.banks.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>

            {!savedEntries.length ? (
              <div className="card empty-state" data-pose={totalSaved ? 'hint' : 'main'}>
                <p className="muted">
                  {search || bankFilter !== 'all'
                    ? '没有匹配的题目，试试清空筛选条件。'
                    : '还没有收藏的题目。练习时点击题目旁的书签图标即可加入这里。'}
                </p>
              </div>
            ) : (
              <div className="record-list stack">
                {savedEntries.map(({ b, i, item, e }) => {
                  const ansText = item.answer.values
                    .map((v, idx) => (item.type === 'matching' ? item.left![idx].id + ' → ' + v : v))
                    .join('、')
                  return (
                    <article className="card record-card stack" key={b.id + '-' + i}>
                      <div className="between record-meta">
                        <div className="row">
                          <span className="badge">{b.name}</span>
                          <span className="badge">{sectionOf(item, b.pages)}</span>
                          <span className="badge">{types[item.type]}</span>
                          <span className={item.source.kind === 'original' ? 'badge' : 'badge derived'}>
                            {item.source.kind === 'original' ? '课件原题' : '非原题'}
                          </span>
                        </div>
                        <small>
                          {e?.result
                            ? e.result.correct
                              ? '最近作答：正确'
                              : '最近作答：有误'
                            : '未作答'}
                        </small>
                      </div>

                      <h3 className="record-stem">{item.stem}</h3>

                      {item.options.length > 0 && item.type !== 'matching' && (
                        <div className="record-options">
                          {item.options.map((o) => (
                            <span key={o.id}>
                              <b>{o.id}.</b> {o.text}
                            </span>
                          ))}
                        </div>
                      )}

                      <details>
                        <summary>查看参考答案与解析</summary>
                        <div className="stack">
                          <p>
                            <b>参考答案：</b>
                            {ansText}
                          </p>
                          <p>
                            <b>解析：</b>
                            {item.explanation.text}
                          </p>
                        </div>
                      </details>

                      <div className="row record-actions">
                        <button data-pose="go" className="solid" onClick={() => select(b, i)}>
                          前往练习
                          <ChevronRight size={17} />
                        </button>
                        <button
                          data-pose="read"
                          className="outline"
                          onClick={() => openSourceInMaterials(b, item, !!e?.result)}
                        >
                          <FileText size={16} />
                          查看原文
                        </button>
                        <button
                          className="link"
                          onClick={() =>
                            update({
                              banks: data.banks.map((t) =>
                                t === b
                                  ? { ...b, entries: { ...b.entries, [i]: { ...e, saved: false } } }
                                  : t,
                              ),
                            })
                          }
                        >
                          取消收藏
                        </button>
                      </div>
                    </article>
                  )
                })}
              </div>
            )}
          </div>
        )}

        {view === '练习' && bank && q && (
          <>
            <div className="heading between">
              <h1>
                <button onClick={() => navigate('题库')}>
                  {bank.name}
                  <ChevronDown />
                </button>
                {bank.id === 'sample' && <small>示例</small>}
              </h1>
              <div className="row heading-tools">
                <button className="outline compact-btn" onClick={() => navigate('刷题设置')}>
                  <ArrowLeft size={15} />
                  返回设置
                </button>
                <button data-pose="books" className="outline compact-btn desktop" onClick={() => openBankManage(bank.id, 'chapters')}>
                  <Layers size={15} />
                  管理题库
                </button>
                <button className="link desktop" onClick={() => setFocus(!focus)}>
                  {focus ? <Minimize /> : <Expand />}
                  {focus ? '退出专注' : '专注模式'}
                </button>
                <button className="link mobile" onClick={() => openModal('答题卡')}>
                  <LayoutGrid />
                  答题卡
                </button>
              </div>
            </div>
            {activeScope && (
              <div className="scope-banner between">
                <span>
                  当前专项范围：<b>{activeScope.label}</b>（共 {allowed.length} 题）
                </span>
                <button className="link" onClick={() => setScope(null)}>
                  退出专项，查看全部
                </button>
              </div>
            )}
            <div className="workspace">
              <section className="practice-col">
                <div className="paper" ref={card}>
                  <div className="meta between">
                    <div className="tags">
                      <span className="number">
                        <b>{String(pos + 1).padStart(2, '0')}</b> / {allowed.length}
                      </span>
                      <span className="section-tag">{sectionOf(q, bank.pages)}</span>
                      <span className="type">{types[q.type]}</span>
                      <button
                        className={isOriginal ? 'origin' : 'origin derived'}
                        aria-label="查看题目出处"
                        onClick={() => openSourceInMaterials(bank, q, showExplanation)}
                      >
                        {isOriginal ? '课件原题' : '非原题 · 依据资料新编'}
                      </button>
                    </div>
                    <div className="row tools">
                      <button
                        data-pose="love"
                        className="icon"
                        title={entry.saved ? '取消收藏' : '收藏本题'}
                        aria-label={entry.saved ? '取消收藏' : '收藏本题'}
                        aria-pressed={!!entry.saved}
                        onClick={() => change({ saved: !entry.saved })}
                      >
                        <Bookmark fill={entry.saved ? 'currentColor' : 'none'} />
                      </button>
                      <button data-pose="chat" className="ask" onClick={jumpToTutor}>
                        <Sparkles size={18} />问 AI
                      </button>
                    </div>
                  </div>
                  <StudyScope key={bank.id+":"+index} items={entry.annotations} onSave={annotations=>change({annotations})}>
                  <h2 className="stem"><StudyText field="stem" text={q.stem}/></h2>
                  {many && <small>可选择多个选项</small>}
                  {matching && <small>为左侧每一项选择对应内容，每个选项限用一次。</small>}
                  <div className="options">
                    {matching &&
                      q.left!.map((item, i) => (
                        <label className="pair" key={item.id}>
                          <span>
                            {item.id}. <StudyText field={"left-"+item.id} text={item.text}/>
                          </span>
                          <select
                            value={draft[i] || ''}
                            aria-label={'配对 ' + item.id}
                            disabled={answered}
                            onChange={(e) => {
                              const values = [...draft]
                              values[i] = e.target.value
                              change({ draft: values })
                            }}
                          >
                            <option value="">选择对应项</option>
                            {q.options.map((o) => (
                              <option
                                key={o.id}
                                value={o.id}
                                disabled={draft.includes(o.id) && draft[i] !== o.id}
                              >
                                {o.id}. {o.text}
                              </option>
                            ))}
                          </select>
                          {draft[i] && (
                            <small
                              className={answered ? (draft[i] === q.answer.values[i] ? 'good' : 'bad') : ''}
                            >
                              {answered ? (draft[i] === q.answer.values[i] ? '正确 · ' : '错误 · ') : ''}
                              {q.options.find((o) => o.id === draft[i])?.text}
                            </small>
                          )}
                        </label>
                      ))}
                    {options.map((o, i) => {
                      const selected = draft.includes(o.id)
                      const right = answered && q.answer.values.includes(o.id)
                      return (
                        <button
                          key={o.id}
                          className={right ? 'right' : answered && selected ? 'wrong' : ''}
                          aria-pressed={selected}
                          aria-disabled={answered}
                          onClick={() => {if(!answered && document.getSelection()?.isCollapsed!==false) choose(o.id)}}
                        >
                          <span className={many ? 'letter square' : 'letter'}>
                            {q.type === 'true_false' ? 'AB'[i] : o.id}
                          </span>
                          <StudyText field={"option-"+o.id} text={o.text}/>
                          {right ? <Check /> : answered && selected ? <XCircle /> : selected ? <Check /> : null}
                        </button>
                      )
                    })}
                    {fill &&
                      q.answer.values.map((_, i) => (
                        <input
                          key={i}
                          aria-label={`第 ${i + 1} 空`}
                          placeholder={`请输入第 ${i + 1} 空的答案`}
                          value={draft[i] || ''}
                          disabled={answered}
                          onChange={(e) => {
                            const values = [...draft]
                            values[i] = e.target.value
                            change({ draft: values })
                          }}
                        />
                      ))}
                    {short && (
                      <textarea
                        aria-label="你的答案"
                        value={draft[0] || ''}
                        placeholder="写下你的理解和推导过程…"
                        maxLength={5000}
                        disabled={answered || busy || selfCheck}
                        onChange={(e) => choose(e.target.value)}
                      />
                    )}
                  </div>
                  {error && <p role="alert">{error}</p>}
                  {showExplanation && (
                    <div className="feedback" aria-live="polite">
                      {result && (
                        <h3
                          className={result.correct ? 'good' : 'bad'}
                          data-pose={result.correct ? 'cheer' : 'oops'}
                        >
                          {result.correct ? <CheckCircle2 /> : <XCircle />}
                          {result.correct ? '回答正确' : short ? '还有遗漏' : '回答错误'}
                        </h3>
                      )}
                      {result?.feedback && <p><StudyText field="feedback" text={result.feedback}/></p>}
                      <p>
                        <b>{q.answer.origin === 'ai' ? 'AI 参考答案' : '参考答案'}　</b>
                        <StudyText field="answer" text={q.answer.values.map((v, i) => (matching ? q.left![i].id + ' → ' + v : v)).join('、')}/>
                      </p>
                      <p>
                        <b>
                          {q.explanation.comparison
                            ? '答案对照'
                            : q.explanation.origin === 'ai'
                              ? 'AI 解析'
                              : '文字解析'}
                          　
                        </b>
                        <StudyText field="explanation" text={q.explanation.text}/>
                      </p>
                      {q.rubric && (
                        <small>
                          {q.rubric.origin === 'ai' ? 'AI 建议得分点' : '得分点'}　
                          <StudyText field="rubric" text={q.rubric.criteria.map((c) => `${c.criterion}（${c.points} 分）`).join('，')}/>
                        </small>
                      )}
                      <div className="row">
                        <button
                          data-pose="read"
                          className="link"
                          onClick={() => openSourceInMaterials(bank, q, showExplanation)}
                        >
                          <FileText />
                          定位到资料库（{originSummary(q, bank)}）
                        </button>
                        {answered && (
                          <button
                            data-pose="write"
                            className="link"
                            onClick={() => {
                              change({ draft: [], result: undefined })
                              setSelfCheck(false)
                            }}
                          >
                            <RotateCcw />
                            重做本题
                          </button>
                        )}
                      </div>
                      {!answered && (
                        <div className="row">
                          <button className="outline review-action" onClick={() => submit(false)}>
                            需要复习
                          </button>
                          <button className="solid" onClick={() => submit(true)}>
                            回答正确
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                  {short && <RequestCost row={usage.find((r) => r.purpose === 'AI 判题' && r.bankId === accountOf(bank) && r.question === index)} />}
                  </StudyScope>
                  <div className="foot between">
                    <button className="outline" disabled={pos === 0 || busy} onClick={() => go(allowed[pos - 1])}>
                      <ChevronLeft />
                      上一题
                    </button>
                    <div className="row foot-right">
                      {!answered && (
                        <button className="link" disabled={busy} onClick={markUnknown}>
                          不会
                        </button>
                      )}
                      {!answered && short && !selfCheck && (
                        <button className="link" disabled={!canSubmit || busy} onClick={() => setSelfCheck(true)}>
                          自行核对
                        </button>
                      )}
                      {!answered && !short && pos < allowed.length - 1 && (
                        <button className="link" onClick={advance}>
                          跳过
                        </button>
                      )}
                      {!answered && !selfCheck ? (
                        <button
                          className="solid submit"
                          data-pose={short ? 'chat' : 'write'}
                          disabled={!canSubmit || busy}
                          onClick={() => submit()}
                        >
                          {short ? (busy ? '判题中…' : 'AI 判题') : '提交答案'}
                        </button>
                      ) : !answered ? (
                        <button className="outline" onClick={() => setSelfCheck(false)}>
                          修改作答
                        </button>
                      ) : (
                        <button data-pose="go" className="solid" onClick={advance}>
                          {done === allowed.length
                            ? '查看结果'
                            : pos < allowed.length - 1
                              ? '下一题'
                              : '回到未答题'}
                          <ChevronRight />
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <div className="keys desktop">
                  {options.length > 0 && q.type !== 'true_false' && (
                    <span>
                      <kbd>A</kbd>–<kbd>{options.at(-1)?.id}</kbd> 选择选项
                    </span>
                  )}
                  <span>
                    <kbd>
                      <ArrowLeft />
                    </kbd>
                    <kbd>
                      <ArrowRight />
                    </kbd>{' '}
                    切换题目
                  </span>
                  <span>
                    <kbd>
                      <CornerDownLeft />
                    </kbd>{' '}
                    {answered ? '下一题' : '提交答案'}
                  </span>
                </div>

                <div ref={tutorWrap}>
                  <Tutor
                    keys={keys}
                    data={data}
                    q={q}
                    bank={bank}
                    entry={entry}
                    change={change}
                    open={tutorOpen}
                    onToggle={() => setTutorOpen((v) => !v)}
                    inputRef={tutorInput}
                  />
                </div>
              </section>
              <aside>
                <section className="sheet desktop">{sheet}</section>
                <button
                  className="source"
                  aria-label="查看原文"
                  onClick={() => openSourceInMaterials(bank, q, showExplanation)}
                >
                  <span>
                    <strong>题目来源</strong>
                    <span className="file" title={source?.file || bank.file}>
                      {source?.file?.split('/').pop() || bank.file}
                    </span>
                    <span>{source?.label}</span>
                    <b>
                      查看原文
                      <ArrowUpRight />
                    </b>
                  </span>
                  <Books />
                </button>
              </aside>
            </div>
          </>
        )}
      </main>
      </div>

      <TaskDock
        accounts={data.banks.map(accountOf)}
        usage={usage}
        tasks={ledger !== null ? [] : view === '核对题目' ? tasks.filter(t => t.id !== reviewData?.taskId) : tasks}
        onStop={(id) => taskManager.current!.stop(id)}
        onRetry={(id) => taskManager.current!.retry(id)}
        onRemove={(id) => taskManager.current!.remove(id)}
        onReview={openTaskReview}
        onSave={saveTaskDirect}
      />

      {modal && (
        <Panel key={modal} title={modal} close={closeModal}>
          {modal === '答题卡' && <div className="sheet">{sheet}</div>}
          {modal === '评分设置' && (
            <>
              <p>AI 判题需要提交本题、作答、参考答案和评分标准。也可以关闭此窗口，选择「自行核对」。</p>
              <KeyForm keys={keys} />
              {ready && (
                <button className="solid" onClick={closeModal}>
                  返回答题
                </button>
              )}
            </>
          )}
          {modal === '删除题库' && (
            <>
              <p>
                从本机删除「{data.banks.find((b) => b.id === removing)?.name}
                」及其资料片段、作答、对话、错题、收藏和个人笔记？
              </p>
              {removing === 'sample' && <small>以后可以恢复示例题目，已删除的练习记录无法恢复。</small>}
              <small>本机累计仍保留匿名消费记录。</small>
              <button className="danger" onClick={removeBank}>
                确认删除
              </button>
            </>
          )}
          {modal === '练习结果' && bank && (
            <>
              <h3 data-pose={done && passed === done ? 'cheer' : 'write'}>{bank.name}</h3>
              <p>
                本轮共 {allowed.length} 题：已答 {done} 题，答对 {passed} 题（正确率{' '}
                {done ? Math.round((passed / done) * 100) : 0}%）。
                {passed !== done ? '答错与不会的题目已自动收进本库错题本。' : '已答题目全部正确。'}
              </p>
              <button
                className="solid"
                onClick={() => {
                  closeModal()
                  navigate('刷题设置')
                }}
              >
                新建一轮刷题
              </button>
              <button
                className="outline"
                onClick={() => {
                  closeModal()
                  openBankManage(bank.id, 'wrong')
                }}
              >
                查看本库错题
              </button>
              <button
                className="outline"
                onClick={() => {
                  closeModal()
                  openBankManage(bank.id, 'chapters')
                }}
              >
                管理本题库
              </button>
              <button
                className="link"
                onClick={() => {
                  setResetTarget(bank.id)
                  openModal('重置进度')
                }}
              >
                重置整库进度
              </button>
            </>
          )}
          {modal === '重置进度' && resetBankObj && (
            <>
              <p>清除「{resetBankObj.name}」本轮作答，保留历史、错题、对话、收藏和个人笔记。</p>
              <button
                className="solid"
                onClick={() => {
                  edit(
                    (b) => ({
                      index: 0,
                      entries: Object.fromEntries(
                        Object.entries(b.entries).map(([i, e]) => [i, { ...e, draft: [], result: undefined }]),
                      ),
                    }),
                    resetBankObj.id,
                  )
                  setSelfCheck(false)
                  setResetTarget('')
                  closeModal()
                }}
              >
                重新开始
              </button>
            </>
          )}
        </Panel>
      )}
      </div>
    </HighlightPaletteContext.Provider>
  )
}

const root = createRoot(document.getElementById('root')!)
restore()
  .then((state) => root.render(<App {...state} />))
  .catch(() => root.render(<App data={initialData()} />))
