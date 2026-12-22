import { useState, useEffect, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import {
  BookOpen,
  Layers,
  NotebookPen,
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
  Settings as Gear,
} from 'lucide-react'
import { Logo, Books } from './Artwork.tsx'
import { Panel, Settings, Sources, Tutor, message, KeyForm } from './Panels.tsx'
import { ImportView, ReviewView } from './ImportView.tsx'
import { TaskDock } from './TaskDock.tsx'
import { buildBankFromTask, createTaskManager, type BackgroundTask } from './tasks.ts'
import { grade, hasKey } from './ai.ts'
import type { Bank, Entry, Data, Attempt } from './quiz.ts'
import { types, correctAnswer } from './quiz.ts'
import { initialData } from './example.ts'
import { restore } from './storage.ts'

const tabs = [
  ['练习', BookOpen],
  ['题库', Layers],
  ['错题本', NotebookPen],
  ['收藏', Bookmark],
] as const
type Tab = (typeof tabs)[number][0]
type PageView = Tab | '导入资料' | '设置' | '课件原文' | '核对题目'
type Modal = '答题卡' | '重置进度' | '删除题库' | '练习结果' | '评分设置' | null
const empty: Entry = {}

function App({ data: initial, save }: { data: Data; save?: (value: Data) => Promise<void> }) {
  const [data, setData] = useState(initial)
  const [storageError, setStorageError] = useState(!save)
  const [ready, setReady] = useState(false)
  const [view, setView] = useState<PageView>('练习')
  const [modal, setModal] = useState<Modal>(null)
  const [focus, setFocus] = useState(false)
  const [busy, setBusy] = useState(false)
  const [tasks, setTasks] = useState<BackgroundTask[]>([])
  const [reviewData, setReviewData] = useState<{ taskId: string; bank: Bank; notice: string } | null>(null)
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
  useEffect(() => {
    setSearch('')
    setBankFilter('all')
  }, [view])

  const keys = { ready, onKey: setReady }
  const bank = data.banks.find((b) => b.id === data.active) || data.banks[0]
  const { questions, entries, index } = bank
  const q = questions[index]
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
  const allowed = questions
    .map((_, i) => i)
    .filter((i) => !bank.onlyOriginal || questions[i].source.kind === 'original')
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
    setModal(null)
    setView(target)
    window.scrollTo(0, 0)
  }
  function openModal(target: Modal) {
    if (!busy) setModal(target)
  }
  function closeModal() {
    setModal(null)
  }
  function saveBank(b: Bank, taskId?: string) {
    update({ banks: [b, ...data.banks], active: b.id })
    if (taskId) taskManager.current!.remove(taskId)
    setReviewData(null)
    setView('练习')
    window.scrollTo(0, 0)
  }
  function openTaskReview(task: BackgroundTask) {
    try {
      const { bank: built, notice } = buildBankFromTask(task)
      setReviewData({ taskId: task.id, bank: built, notice })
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
      if (view !== '练习') {
        if (!busy) setView('练习')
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
  function select(b: Bank, i = b.index, targetView: PageView = '练习') {
    update({
      active: b.id,
      banks: data.banks.map((t) =>
        t.id === b.id
          ? { ...b, index: i, onlyOriginal: b.onlyOriginal && b.questions[i].source.kind === 'original' }
          : t,
      ),
    })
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
    </>
  )

  const allItems = data.banks.flatMap((b) =>
    b.questions.map((item, i) => ({ b, item, i, e: b.entries[i] })),
  )
  const listEntries = allItems.filter(
    ({ b, item, e }) =>
      (view === '收藏' ? e?.saved : e?.wrong) &&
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
  const topTab = tabs.find((x) => x[0] === view)?.[0] || (view === '课件原文' ? '练习' : null)
  const showExplanation = answered || selfCheck
  const resetBankObj = data.banks.find((b) => b.id === (resetTarget || bank.id)) || bank

  return (
    <div className={focus && view === '练习' ? 'app focused' : 'app'}>
      <header className="top">
        <div className="wrap">
          <button className="brand" onClick={() => navigate('练习')}>
            <Logo />
            ExamPass
          </button>
          <nav>
            {tabs.map(([label, Icon]) => (
              <button
                key={label}
                aria-current={topTab === label ? 'page' : undefined}
                onClick={() => navigate(label)}
              >
                <Icon />
                {label}
              </button>
            ))}
          </nav>
          <div className="row actions">
            <button
              className="icon"
              aria-label="设置"
              title="设置"
              aria-pressed={view === '设置'}
              onClick={() => navigate(view === '设置' ? '练习' : '设置')}
            >
              <Gear />
            </button>
            <button className="solid" onClick={() => navigate('导入资料')}>
              <Plus size={20} />
              导入资料
            </button>
          </div>
        </div>
      </header>

      <main className="wrap">
        {storageError && <p role="alert">设备存储不可用，当前更改可能无法保留。请检查可用空间与权限。</p>}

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

        {view === '课件原文' && (
          <div className="page-view">
            <div className="page-head between">
              <div className="row">
                <button className="outline" onClick={() => navigate('练习')}>
                  <ArrowLeft />
                  返回当前题
                </button>
                <div>
                  <h1>课件原文</h1>
                  <p className="muted">
                    {bank.name} · 第 {pos + 1} 题（{types[q.type]}）
                  </p>
                </div>
              </div>
            </div>
            <section className="card stack">
              <div className="between">
                <span className="badge">{isOriginal ? '课件原题' : '非原题 · 依据资料新编'}</span>
                <small>{source?.label || ''}</small>
              </div>
              <p className="source-stem">{q.stem}</p>
            </section>
            <section className="card">
              <Sources bank={bank} q={q} answered={showExplanation} showAll={true} />
            </section>
          </div>
        )}

        {view === '题库' && (
          <div className="page-view">
            <div className="page-head between">
              <div>
                <h1>题库管理</h1>
                <p className="muted">查看各题库练习进度、原题占比与来源资料，随时切换或导入新资料</p>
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
                      来源：{b.file} · 共 {b.pages.length} 页资料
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
                      <button
                        className="link"
                        onClick={() => {
                          setResetTarget(b.id)
                          openModal('重置进度')
                        }}
                      >
                        <RotateCcw size={16} />
                        重置进度
                      </button>
                      <button className={isActive ? 'solid' : 'outline'} onClick={() => select(b)}>
                        {isActive ? '继续练习' : '开始练习'}
                        <ChevronRight size={17} />
                      </button>
                    </div>
                  </article>
                )
              })}
            </div>
          </div>
        )}

        {(view === '错题本' || view === '收藏') && (
          <div className="page-view">
            <div className="page-head between">
              <div>
                <h1>{view === '错题本' ? '错题本' : '我的收藏'}</h1>
                <p className="muted">
                  {view === '错题本'
                    ? `共 ${totalWrong} 道待巩固错题，保留每次作答记录，支持针对性重练`
                    : `共 ${totalSaved} 道已收藏题目，方便考前快速回看重点`}
                </p>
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

            {!listEntries.length ? (
              <div className="card empty-state">
                <p className="muted">
                  {search || bankFilter !== 'all'
                    ? '没有匹配的题目，试试清空筛选条件。'
                    : view === '收藏'
                      ? '还没有收藏的题目。练习时点击题目旁的书签图标即可加入这里。'
                      : '当前没有错题。练习中答错的题目会自动收集在这里。'}
                </p>
              </div>
            ) : (
              <div className="record-list stack">
                {listEntries.map(({ b, i, item, e }) => {
                  const ansText = item.answer.values
                    .map((v, idx) => (item.type === 'matching' ? item.left![idx].id + ' → ' + v : v))
                    .join('、')
                  return (
                    <article className="card record-card stack" key={b.id + '-' + i}>
                      <div className="between record-meta">
                        <div className="row">
                          <span className="badge">{b.name}</span>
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

                      {view === '错题本' && e?.history && e.history.length > 0 && (
                        <details>
                          <summary>历史作答记录（{e.history.length} 次）</summary>
                          <div className="stack">
                            {e.history.map((a, n) => (
                              <p key={n} className={a.correct ? 'good' : 'bad'}>
                                第 {n + 1} 次：{a.correct ? '正确' : '有误'}　作答：{a.values.join('、')}
                              </p>
                            ))}
                          </div>
                        </details>
                      )}

                      <div className="row record-actions">
                        {view === '错题本' ? (
                          <>
                            <button
                              className="solid"
                              onClick={() => {
                                select(
                                  {
                                    ...b,
                                    entries: { ...b.entries, [i]: { ...e, result: undefined, draft: [] } },
                                  },
                                  i,
                                )
                                setSelfCheck(false)
                              }}
                            >
                              重新练习
                            </button>
                            <button
                              className="outline"
                              onClick={() => select(b, i, '课件原文')}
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
                                      ? { ...b, entries: { ...b.entries, [i]: { ...e, wrong: false } } }
                                      : t,
                                  ),
                                })
                              }
                            >
                              标记掌握
                            </button>
                          </>
                        ) : (
                          <>
                            <button className="solid" onClick={() => select(b, i)}>
                              前往练习
                              <ChevronRight size={17} />
                            </button>
                            <button
                              className="outline"
                              onClick={() => select(b, i, '课件原文')}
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
                          </>
                        )}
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
              <button className="link desktop" onClick={() => setFocus(!focus)}>
                {focus ? <Minimize /> : <Expand />}
                {focus ? '退出专注' : '专注模式'}
              </button>
              <button className="link mobile" onClick={() => openModal('答题卡')}>
                <LayoutGrid />
                答题卡
              </button>
            </div>
            <div className="workspace">
              <section className="practice-col">
                <div className="paper" ref={card}>
                  <div className="meta between">
                    <div className="tags">
                      <span className="number">
                        <b>{String(pos + 1).padStart(2, '0')}</b> / {allowed.length}
                      </span>
                      <span className="type">{types[q.type]}</span>
                      <button
                        className={isOriginal ? 'origin' : 'origin derived'}
                        aria-label="查看题目出处"
                        onClick={() => navigate('课件原文')}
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
                      <button className="ask" onClick={jumpToTutor}>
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
                        <h3 className={result.correct ? 'good' : 'bad'}>
                          {result.correct ? <CheckCircle2 /> : <XCircle />}
                          {result.correct ? '回答正确' : short ? '还有遗漏' : '回答错误'}
                        </h3>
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
                        <button className="link" onClick={() => navigate('课件原文')}>
                          <FileText />
                          核对原文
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
                    <div className="row">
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
                        <button className="solid submit" disabled={!canSubmit || busy} onClick={() => submit()}>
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
                <button className="source" aria-label="查看原文" onClick={() => navigate('课件原文')}>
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
                已答 {done} 题，答对 {passed} 题。
                {passed !== done ? '需要巩固的题目已收进错题本。' : '本轮全部答对。'}
              </p>
              <button
                className="outline"
                onClick={() => {
                  closeModal()
                  navigate('错题本')
                }}
              >
                查看错题
              </button>
              <button
                className="solid"
                onClick={() => {
                  setResetTarget(bank.id)
                  openModal('重置进度')
                }}
              >
                再练一次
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
