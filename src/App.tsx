import { useState, useEffect, useRef } from 'react'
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
  Palette,
  SlidersHorizontal,
  Settings as Gear,
} from 'lucide-react'
import { Logo, Books } from './Artwork.tsx'
import { STICKERS, type StickerId } from './stickers.ts'
import { Panel, Settings, Tutor, message, KeyForm } from './Panels.tsx'
import { ImportView, ReviewView } from './ImportView.tsx'
import { HomeView } from './HomeView.tsx'
import { BankManageView, type ManageTab, type PracticeScope } from './BankManageView.tsx'
import { MaterialsView, type MaterialFocus } from './MaterialsView.tsx'
import { PracticeSetupView } from './PracticeSetupView.tsx'
import { TaskDock } from './TaskDock.tsx'
import { DEFAULT_SESSION_CONFIG, sessionSummary, type SessionConfig } from './session.ts'
import { buildBankFromTask, createTaskManager, type BackgroundTask } from './tasks.ts'
import { grade, hasKey } from './ai.ts'
import type { Bank, Entry, Data, Attempt, Question, ThemeId } from './quiz.ts'
import { types, correctAnswer, sectionOf, sortSections, citations, originSummary, THEMES } from './quiz.ts'
import { initialData } from './example.ts'
import { restore } from './storage.ts'

const tabs: readonly [string, typeof BookOpen, StickerId][] = [
  ['首页', Home, 'wave'],
  ['练习', BookOpen, 'study'],
  ['题库', Layers, 'books'],
  ['资料库', FolderOpen, 'think'],
  ['收藏', Bookmark, 'cheer'],
] as const
type Tab = '首页' | '练习' | '题库' | '资料库' | '收藏'
type PageView = Tab | '导入资料' | '设置' | '核对题目' | '题库管理' | '刷题设置'
type Modal = '答题卡' | '重置进度' | '删除题库' | '练习结果' | '评分设置' | null
const empty: Entry = {}

function App({ data: initial, save }: { data: Data; save?: (value: Data) => Promise<void> }) {
  const [data, setData] = useState(initial)
  const [storageError, setStorageError] = useState(!save)
  const [ready, setReady] = useState(false)
  const [view, setView] = useState<PageView>('首页')
  const [modal, setModal] = useState<Modal>(null)
  const [managingId, setManagingId] = useState('')
  const [manageTab, setManageTab] = useState<ManageTab>('chapters')
  const [scope, setScope] = useState<PracticeScope | null>(null)
  const [sessionConfig, setSessionConfig] = useState<SessionConfig>(DEFAULT_SESSION_CONFIG)
  const [matFocus, setMatFocus] = useState<MaterialFocus | null>(null)
  const [focus, setFocus] = useState(false)
  const [busy, setBusy] = useState(false)
  const [tasks, setTasks] = useState<BackgroundTask[]>([])
  const [reviewData, setReviewData] = useState<{
    taskId: string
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
  const card = useRef<HTMLDivElement>(null)
  const tutorWrap = useRef<HTMLDivElement>(null)
  const tutorInput = useRef<HTMLInputElement>(null)

  useEffect(() => {
    hasKey()
      .then(setReady)
      .catch(() => setReady(false))
  }, [])
  useEffect(() => {
    if (data !== initial) save?.(data).catch(() => setStorageError(true))
  }, [data])
  const currentTheme: ThemeId = data.theme || 'anime'
  const themeMeta = THEMES.find((t) => t.id === currentTheme) || THEMES[0]
  useEffect(() => {
    document.documentElement.dataset.theme = currentTheme
  }, [currentTheme])
  function cycleTheme() {
    const idx = THEMES.findIndex((t) => t.id === currentTheme)
    const nextTheme = THEMES[(idx + 1) % THEMES.length].id
    update({ theme: nextTheme })
  }
  useEffect(() => {
    setSearch('')
    setBankFilter('all')
  }, [view])

  const keys = { ready, onKey: setReady }
  const bank = data.banks.find((b) => b.id === data.active) || data.banks[0]
  const { questions, entries } = bank
  const activeScope = scope && scope.bankId === bank.id ? scope : null
  const rawAllowed = activeScope?.ids?.length
    ? activeScope.ids.filter(
        (i) => i >= 0 && i < questions.length && (!bank.onlyOriginal || questions[i].source.kind === 'original'),
      )
    : questions
        .map((_, i) => i)
        .filter((i) => {
          const item = questions[i]
          if (bank.onlyOriginal && item.source.kind !== 'original') return false
          if (!activeScope) return true
          if (activeScope.section && sectionOf(item, bank.pages) !== activeScope.section) return false
          if (activeScope.type && item.type !== activeScope.type) return false
          if (activeScope.origin && item.source.kind !== activeScope.origin) return false
          if (activeScope.onlyWrong && !entries[i]?.wrong) return false
          return true
        })
  const allowed = rawAllowed.length ? rawAllowed : questions.map((_, i) => i)
  const index = allowed.includes(bank.index) ? bank.index : allowed[0]
  const q = questions[index]
  const bankSections = sortSections(questions.map((item) => sectionOf(item, bank.pages)))
  const entry = entries[index] || empty
  const result = entry.result
  const draft = entry.draft || []
  const answered = !!result
  const short = q.type === 'short_answer'
  const many = q.type === 'multiple_choice'
  const fill = q.type === 'fill_blank'
  const matching = q.type === 'matching'
  const options =
    q.type === 'true_false'
      ? [
          { id: '正确', text: '正确' },
          { id: '错误', text: '错误' },
        ]
      : matching
        ? []
        : q.options
  const pos = allowed.indexOf(index)
  const done = allowed.filter((i) => entries[i]?.result).length
  const passed = allowed.filter((i) => entries[i]?.result?.correct).length
  const next = pos < allowed.length - 1 ? allowed[pos + 1] : allowed.find((i) => !entries[i]?.result)
  const canSubmit = Array.from({ length: fill || matching ? q.answer.values.length : 1 }, (_, i) =>
    draft[i]?.trim(),
  ).every(Boolean)
  const source = bank.pages.find((p) => q.source.refs.includes(p.id))
  const isOriginal = q.source.kind === 'original'
  const hasMixed =
    questions.some((x) => x.source.kind === 'derived') && questions.some((x) => x.source.kind === 'original')

  function update(patch: Partial<Data>) {
    setData((d) => ({ ...d, ...patch }))
  }
  function edit(fn: (b: Bank) => Partial<Bank>, id = bank.id) {
    setData((d) => ({ ...d, banks: d.banks.map((b) => (b.id === id ? { ...b, ...fn(b) } : b)) }))
  }
  function change(patch: Partial<Entry>) {
    edit((b) => ({ entries: { ...b.entries, [index]: { ...b.entries[index], ...patch } } }))
  }
  function navigate(target: PageView) {
    if (busy) return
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
    if (targetBank.id !== bank.id) {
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
  function saveBank(b: Bank, taskId?: string) {
    update({ banks: [b, ...data.banks], active: b.id })
    if (taskId) taskManager.current!.remove(taskId)
    setScope(null)
    setReviewData(null)
    setView('练习')
    window.scrollTo(0, 0)
  }
  function openTaskReview(task: BackgroundTask) {
    try {
      const { bank: built, notice } = buildBankFromTask(task)
      setReviewData({
        taskId: task.id,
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
      saveBank(built, task.id)
    } catch (e) {
      setError(message(e))
    }
  }
  useEffect(() => {
    const win = window as Window & { examBack?: () => boolean }
    win.examBack = () => {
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
  }, [view, modal, busy])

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
    tutorWrap.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    setTimeout(() => {
      if (ready) tutorInput.current?.focus()
      else (tutorWrap.current?.querySelector('#secret') as HTMLInputElement | null)?.focus()
    }, 180)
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
    setTimeout(() => {
      const el = card.current?.querySelector('.feedback')
      if (el && el.getBoundingClientRect().bottom > window.innerHeight - 100)
        el.scrollIntoView({ block: 'center' })
    }, 80)
  }
  async function submit(self?: boolean) {
    if (!canSubmit || answered || busy) return
    setError('')
    if (!short) return finish({ values: draft, correct: correctAnswer(q, draft) })
    if (self !== undefined) return finish({ values: draft, correct: self, feedback: '已自行核对' })
    if (!ready) return openModal('评分设置')
    setBusy(true)
    try {
      finish({ values: draft, ...(await grade(q, bank.pages, draft)) })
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
    setError('')
  }, [bank.id, index])
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        view !== '练习' ||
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

  const sheet = (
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
        <button className="outline" disabled={busy} onClick={() => navigate('刷题设置')}>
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
  const resetBankObj = data.banks.find((b) => b.id === (resetTarget || bank.id)) || bank
  const managedBank = data.banks.find((b) => b.id === managingId) || bank

  return (
    <div className={focus && view === '练习' ? 'app focused' : 'app'}>
      <aside className="rail" aria-label="主导航">
        <button className="brand" onClick={() => navigate('首页')}>
          <Logo />
          <span className="brand-text">
            <b>ExamPass</b>
            <small>漫画复习台</small>
          </span>
        </button>
        <nav className="rail-nav">
          {tabs.map(([label, Icon, sticker]) => (
            <button
              key={label}
              className="nav-companion"
              aria-current={topTab === label ? 'page' : undefined}
              onClick={() => navigate(label as Tab)}
            >
              <Icon />
              <span>{label}</span>
              <img className="nav-sticker" src={STICKERS[sticker]} alt="" aria-hidden="true" />
            </button>
          ))}
        </nav>
        <div className="rail-foot">
          <button className="solid rail-import always-sticker-btn" onClick={() => navigate('导入资料')}>
            <img className="always-sticker" src={STICKERS.badge} alt="" aria-hidden="true" />
            <Plus size={19} />
            导入资料
          </button>
          <button
            className="outline rail-setting"
            aria-label="切换主题"
            title="点击切换主题风格"
            onClick={cycleTheme}
          >
            <Palette size={17} />
            主题 · {themeMeta.name}
          </button>
          <button
            className={view === '设置' ? 'outline rail-setting active-setting' : 'outline rail-setting'}
            aria-label="设置"
            title="设置"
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
          <button className="brand" onClick={() => navigate('首页')}>
            <Logo />
            ExamPass
          </button>
          <div className="row actions">
            <button
              className="icon"
              aria-label="切换主题"
              title={`切换主题（当前：${themeMeta.name}）`}
              onClick={cycleTheme}
            >
              <Palette />
            </button>
            <button
              className="icon"
              aria-label="打开设置"
              title="设置"
              aria-pressed={view === '设置'}
              onClick={() => navigate(view === '设置' ? '首页' : '设置')}
            >
              <Gear />
            </button>
            <button className="solid" onClick={() => navigate('导入资料')}>
              <Plus size={18} />
              导入
            </button>
          </div>
        </header>

        <main className="wrap">
        {storageError && <p role="alert">设备存储不可用，当前更改可能无法保留。请检查可用空间与权限。</p>}

        {view === '首页' && (
          <HomeView
            banks={data.banks}
            activeBank={bank}
            materialCount={(data.materials || []).length}
            onContinuePractice={() => navigate('练习')}
            onOpenSetup={(b) => openBankSetup(b)}
            onPracticeSection={(b, sec, firstIdx) =>
              select(b, firstIdx, '练习', { bankId: b.id, section: sec, label: sec })
            }
            onOpenManage={(id) => openBankManage(id, 'chapters')}
            onOpenWrong={(id) => openBankManage(id, 'wrong')}
            onOpenBanks={() => navigate('题库')}
            onOpenMaterials={() => navigate('资料库')}
            onOpenImport={() => navigate('导入资料')}
          />
        )}

        {view === '导入资料' && (
          <ImportView
            keys={keys}
            close={() => navigate('练习')}
            add={(b) => saveBank(b)}
            onEnqueue={(task) => taskManager.current!.enqueue(task)}
          />
        )}

        {view === '核对题目' && reviewData && (
          <ReviewView
            initial={reviewData.bank}
            notice={reviewData.notice}
            missedFiles={reviewData.missedFiles}
            retriedFiles={reviewData.retriedFiles}
            backLabel="返回练习"
            onBack={() => navigate('练习')}
            onSave={(b) => saveBank(b, reviewData.taskId)}
          />
        )}

        {view === '设置' && (
          <div className="page-view">
            <div className="page-head between">
              <div className="row">
                <button className="outline" onClick={() => navigate('练习')}>
                  <ArrowLeft />
                  返回练习
                </button>
                <div>
                  <h1>设置与偏好</h1>
                  <p className="muted">管理 DeepSeek API Key、AI 讲解风格与本地学习备忘</p>
                </div>
              </div>
            </div>
            <Settings keys={keys} data={data} update={update} />
          </div>
        )}

        {view === '资料库' && (
          <MaterialsView
            banks={data.banks}
            materials={data.materials || []}
            focus={matFocus}
            keyReady={ready}
            onClearFocus={() => setMatFocus(null)}
            onReturnToQuestion={() => navigate('练习')}
            onAddMaterials={(docs) =>
              update({ materials: [...docs, ...(data.materials || [])] })
            }
            onDeleteMaterial={(id) =>
              update({ materials: (data.materials || []).filter((m) => m.id !== id) })
            }
            onSaveNotes={(bankId, notes) => edit(() => ({ notes }), bankId)}
            onOpenQuestion={(b, qi) => select(b, qi, '练习', null)}
            onOpenSettings={() => navigate('设置')}
          />
        )}

        {view === '刷题设置' && (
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

        {view === '题库管理' && (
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
            onDelete={
              managedBank.id !== 'sample'
                ? () => {
                    setRemoving(managedBank.id)
                    openModal('删除题库')
                  }
                : undefined
            }
          />
        )}

        {view === '题库' && (
          <div className="page-view">
            <div className="page-head between">
              <div>
                <h1>题库管理</h1>
                <p className="muted">按题库独立管理章节、题型与专属错题本，随时切换或导入新资料</p>
              </div>
              <button className="solid" onClick={() => navigate('导入资料')}>
                <Plus size={18} />
                导入资料
              </button>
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
                      {b.id !== 'sample' && (
                        <button
                          className="icon"
                          aria-label={'删除' + b.name}
                          onClick={() => {
                            setRemoving(b.id)
                            openModal('删除题库')
                          }}
                        >
                          <Trash2 />
                        </button>
                      )}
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
                    <div className="between bank-actions">
                      <div className="row">
                        <button className="outline" onClick={() => openBankManage(b.id, 'chapters')}>
                          <SlidersHorizontal size={15} />
                          管理题库
                        </button>
                        <button className="outline" onClick={() => openBankManage(b.id, 'wrong')}>
                          <NotebookPen size={15} />
                          错题本{bWrong > 0 ? ` (${bWrong})` : ''}
                        </button>
                      </div>
                      <button className={isActive ? 'solid' : 'outline'} onClick={() => openBankSetup(b)}>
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

        {view === '收藏' && (
          <div className="page-view">
            <div className="page-head between">
              <div>
                <h1>我的收藏</h1>
                <p className="muted">共 {totalSaved} 道已收藏题目，方便考前快速回看重点</p>
              </div>
              <button className="outline" onClick={() => navigate('练习')}>
                <ArrowLeft />
                返回练习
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
              <div className="card empty-state">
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
                        <button className="solid" onClick={() => select(b, i)}>
                          前往练习
                          <ChevronRight size={17} />
                        </button>
                        <button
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

        {view === '练习' && (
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
                <button className="outline compact-btn desktop" onClick={() => openBankManage(bank.id, 'chapters')}>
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
                        className="icon"
                        title={entry.saved ? '取消收藏' : '收藏本题'}
                        aria-label={entry.saved ? '取消收藏' : '收藏本题'}
                        aria-pressed={!!entry.saved}
                        onClick={() => change({ saved: !entry.saved })}
                      >
                        <Bookmark fill={entry.saved ? 'currentColor' : 'none'} />
                      </button>
                      <button className="ask sticker-btn" onClick={jumpToTutor}>
                        <img className="btn-sticker" src={STICKERS.think} alt="" aria-hidden="true" />
                        <Sparkles size={18} />问 AI
                      </button>
                    </div>
                  </div>
                  <h2 className="stem">{q.stem}</h2>
                  {many && <small>可选择多个选项</small>}
                  {matching && <small>为左侧每一项选择对应内容，每个选项限用一次。</small>}
                  <div className="options">
                    {matching &&
                      q.left!.map((item, i) => (
                        <label className="pair" key={item.id}>
                          <span>
                            {item.id}. {item.text}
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
                          disabled={answered}
                          onClick={() => choose(o.id)}
                        >
                          <span className={many ? 'letter square' : 'letter'}>
                            {q.type === 'true_false' ? 'AB'[i] : o.id}
                          </span>
                          {o.text}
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
                        <div className="between feedback-head">
                          <h3 className={result.correct ? 'good' : 'bad'}>
                            {result.correct ? <CheckCircle2 /> : <XCircle />}
                            {result.correct ? '回答正确' : short ? '还有遗漏' : '回答错误'}
                          </h3>
                          <img
                            className="feedback-sticker"
                            src={result.correct ? STICKERS.cheer : STICKERS.sweat}
                            alt=""
                            aria-hidden="true"
                          />
                        </div>
                      )}
                      {result?.feedback && <p>{result.feedback}</p>}
                      <p>
                        <b>{q.answer.origin === 'ai' ? 'AI 参考答案' : '参考答案'}　</b>
                        {q.answer.values.map((v, i) => (matching ? q.left![i].id + ' → ' + v : v)).join('、')}
                      </p>
                      <p>
                        <b>
                          {q.explanation.comparison
                            ? '答案对照'
                            : q.explanation.origin === 'ai'
                              ? 'AI 解析'
                              : '文字解析'}
                          　
                        </b>
                        {q.explanation.text}
                      </p>
                      {q.rubric && (
                        <small>
                          {q.rubric.origin === 'ai' ? 'AI 建议得分点' : '得分点'}　
                          {q.rubric.criteria.map((c) => `${c.criterion}（${c.points} 分）`).join('，')}
                        </small>
                      )}
                      <div className="row">
                        <button
                          className="link"
                          onClick={() => openSourceInMaterials(bank, q, showExplanation)}
                        >
                          <FileText />
                          定位到资料库（{originSummary(q, bank)}）
                        </button>
                        {answered && (
                          <button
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
                          <button className="outline" onClick={() => submit(false)}>
                            需要复习
                          </button>
                          <button className="solid" onClick={() => submit(true)}>
                            回答正确
                          </button>
                        </div>
                      )}
                    </div>
                  )}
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
                          className="solid submit sticker-btn"
                          disabled={!canSubmit || busy}
                          onClick={() => submit()}
                        >
                          <img className="btn-sticker" src={STICKERS.study} alt="" aria-hidden="true" />
                          {short ? (busy ? '判题中…' : 'AI 判题') : '提交答案'}
                        </button>
                      ) : !answered ? (
                        <button className="outline" onClick={() => setSelfCheck(false)}>
                          修改作答
                        </button>
                      ) : (
                        <button className="solid" onClick={advance}>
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
        tasks={tasks}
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
                」及其资料片段、作答、对话、错题和收藏？
              </p>
              <button
                className="danger"
                onClick={() => {
                  update({
                    banks: data.banks.filter((b) => b.id !== removing),
                    active: bank.id === removing ? 'sample' : data.active,
                  })
                  if (managingId === removing) setView('题库')
                  closeModal()
                }}
              >
                确认删除
              </button>
            </>
          )}
          {modal === '练习结果' && (
            <>
              <h3>{bank.name}</h3>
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
          {modal === '重置进度' && (
            <>
              <p>清除「{resetBankObj.name}」本轮作答，保留历史、错题、对话和收藏。</p>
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
  )
}

const root = createRoot(document.getElementById('root')!)
restore()
  .then((state) => root.render(<App {...state} />))
  .catch(() => root.render(<App data={initialData()} />))
