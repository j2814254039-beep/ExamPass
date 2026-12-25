import { MarkdownText } from '../shared/MarkdownText.tsx'
import {WordLookup} from '../features/dictionary/WordLookup.tsx'
import {Dashboard, LearningHistory, RoundDetail, usePage} from '../features/practice/StudyViews.tsx'
import {newRun, record,type Round} from '../features/practice/progress.ts'
import { HighlightPaletteContext, StudyScope, useStudySelection } from '../features/reading/Annotations.tsx'
import { StudyText, readingStyle, registerCustomFont } from '../features/reading/Reading.tsx'
import { useState, useEffect, useLayoutEffect, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import {
  BookOpen,
  Languages,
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
import { Logo, Books } from '../themes/Artwork.tsx'
import { LaunchMotion, WorldlineMotion } from '../themes/Motion.tsx'
import { LabTerminal } from '../themes/LabMeter.tsx'
import { AssistantView, useAssistantRequests } from '../features/ai/AssistantView.tsx'
import { ApiGuide } from '../features/settings/ApiGuide.tsx'
import { Panel, Settings, Tutor, message, KeyForm } from '../shared/Panels.tsx'
import { ImportView, ReviewView } from '../features/import/ImportView.tsx'
import { HomeView } from '../features/home/HomeView.tsx'
import { UpdateNotice, UpdateSettings, useUpdates } from '../features/updates/UpdateNotice.tsx'
import { QuickStart } from '../features/home/QuickStart.tsx'
import { BankManageView, type ManageTab, type PracticeScope } from '../features/banks/BankManageView.tsx'
import { MaterialsView, type MaterialFocus } from '../features/materials/MaterialsView.tsx'
import { PracticeSetupView } from '../features/practice/PracticeSetupView.tsx'
import { TaskDock } from '../features/import/TaskDock.tsx'
import { DEFAULT_SESSION_CONFIG, sessionSummary, type SessionConfig } from '../features/practice/session.ts'
import { buildBankFromTask, createTaskManager, type BackgroundTask } from '../features/import/tasks.ts'
import { grade, hasKey, setAiConfig, setActiveKeySlot, bindMemoryRuntime, organizeGlobalMemory } from '../features/ai/ai.ts'
import { storeOf, organizationDue } from '../features/ai/globalMemory.ts'
import type { Bank, Entry, Data, Attempt, Question, ThemeId } from '../core/quiz.ts'
import { types, correctAnswer, sectionOf, citations, originSummary, hasAnswer, responseCount } from '../core/quiz.ts'
import { example, initialData } from '../features/banks/example.ts'
import { RequestCost, UsageView } from '../features/usage/UsageView.tsx'
import { accountOf, charge, money, onUsage, updateUsage } from '../features/usage/usage.ts'
import { mergeBank } from '../features/banks/merge.ts'
import { loadAllFontBinaries, restore } from '../core/storage.ts'

type Tab = '首页' | '练习' | '记录' | '资料库' | '助手' | '收藏'
const tabs: readonly [Tab, typeof BookOpen, string][] = [
  ['首页', Home, 'main'],
  ['练习', BookOpen, 'write'],
  ['记录', Layers, 'books'],
  ['资料库', FolderOpen, 'read'],
  ['助手', MessageCircle, 'chat'],
  ['收藏', Bookmark, 'love'],
]
type PageView = Tab | '题库' | '导入资料' | '设置' | '完成' | '核对题目' | '题库管理' | '刷题设置'
function activeTab(view: PageView): Tab {
  switch (view) {
    case '题库':
    case '题库管理':
    case '刷题设置':
      return '练习'
    case '完成':
      return '记录'
    case '导入资料':
    case '核对题目':
    case '设置':
      return '首页'
    default:
      return view
  }
}
type Modal = '单词查询' | '答题卡' | '重置进度' | '删除题库' | '评分设置' | null
const empty: Entry = {}
const icons = __APP_ICONS__

function App({ data: initial, save }: { data: Data; save?: (value: Data) => Promise<void> }) {
  useStudySelection()
  const [stored,setStored]=useState(initial)
  const guiding=!stored.introDismissed
  const [step,setStep]=useState(0)
  function sample(){
    const demo=initialData()
    demo.banks[0].questions=demo.banks[0].questions.slice(0,1)
    demo.banks[0].practice={...DEFAULT_SESSION_CONFIG,count:1}
    return demo
  }
  const [demo,setDemo]=useState(sample)
  const data=guiding?{...demo,theme:stored.theme,decorations:stored.decorations}:stored
  const setData=guiding?setDemo:setStored
  const assistantRequests = useAssistantRequests(data.assistant)
  const updates = useUpdates()
  const [storageError, setStorageError] = useState(!save)
  const [ready, setReady] = useState(false)
  const [view,setView]=useState<PageView>('首页')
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
  const [report,setReport]=useState<{bankId:string,round:Round}>()
  const fromSource=useRef<{view:PageView,y:number}>({view:'首页',y:0})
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
  const [launchMotion,setLaunchMotion]=useState(true)
  const [worldlineMotion,setWorldlineMotion]=useState(0)
  useEffect(()=>{const timer=setTimeout(()=>setLaunchMotion(false),720);return()=>clearTimeout(timer)},[])
  useEffect(()=>{if(!worldlineMotion)return;const timer=setTimeout(()=>setWorldlineMotion(0),1250);return()=>clearTimeout(timer)},[worldlineMotion])
  const logoClicks = useRef<number[]>([])
  const card = useRef<HTMLDivElement>(null)
  const tutorWrap = useRef<HTMLDivElement>(null)
  const tutorInput = useRef<HTMLInputElement>(null)
  const [lookup, setLookup] = useState<{ initial: string; bankId?: string }>({ initial: '' })
  const showGuide = useRef<() => void>(null)

  useLayoutEffect(() => {
    bindMemoryRuntime(stored, fn => setStored(d => ({ ...d, assistant: fn(d.assistant || {}) })))
  }, [stored])
  const globalMemory = storeOf(stored.assistant, stored.ai?.apiUrl)
  useEffect(() => {
    const check = () => {
      if (!guiding && ready && document.visibilityState === 'visible' && organizationDue(globalMemory))
        void organizeGlobalMemory().catch(() => {})
    }
    check()
    const timer = setInterval(check, 60000)
    return () => clearInterval(timer)
  }, [globalMemory, guiding, ready])

  useEffect(() => onUsage((item) => {
    setStored((d) => ({ ...d, usage: updateUsage(d.usage ?? [], item) }))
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
    if (stored !== initial) save?.(stored).catch(() => setStorageError(true))
  }, [stored])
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
  const backLabel = bank?.run ? '返回练习' : '返回首页'
  const returnToStudy = () => navigate(bank?.run ? '练习' : '首页')
  const activeScope=bank?.run
  const allowed=activeScope?.ids.filter(i=>questions[i])??[]
  const index = activeScope && allowed.includes(activeScope.cursor) ? activeScope.cursor : allowed[0] ?? bank?.index ?? 0
  const q = bank && questions[index]
  const entry = entries[index] || empty
  const result = entry.result
  const draft = entry.draft || []
  const answered = !!result
  const short = q?.type === 'short_answer'
  const missing = !!q && !hasAnswer(q)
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
  const next = pos < allowed.length - 1 ? allowed[pos + 1] : allowed.find((i) => !entries[i]?.result)
  const canSubmit = !!q && Array.from({ length: fill || matching ? responseCount(q) : 1 }, (_, i) =>
    draft[i]?.trim(),
  ).every(Boolean)
  const source = q && pages.find((p) => q.source.refs.includes(p.id))
  const isOriginal = q?.source.kind === 'original'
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
  const snapshots=useRef<Array<{data:Data,view:PageView,focus:MaterialFocus|null}>>([])
  function resetTour(dismissed:boolean){
    setFocus(false)
    setStep(0)
    setDemo(sample())
    setStored(d=>({...d,introDismissed:dismissed,introPage:undefined}))
    snapshots.current=[]
    setReport(undefined)
    setSessionConfig(DEFAULT_SESSION_CONFIG)
    navigate('首页')
  }
  function replayIntro(){resetTour(false)}
  function tourMove(delta:number){
    if(delta<0){
      const prev=snapshots.current.pop()
      if(!prev)return
      setDemo(prev.data)
      setView(prev.view)
      setMatFocus(prev.focus)
    }else{
      snapshots.current.push({data:demo,view,focus:matFocus})
      if(step===10)navigate('资料库')
      if(step===11)navigate('设置')
      if(step===13)navigate('导入资料')
    }
    setStep(step+delta)
  }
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
    fromSource.current={view,y:window.scrollY}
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
  function openChapterMaterials(b:Bank,section:string) {
    if(busy)return
    fromSource.current={view,y:window.scrollY}
    const qs=b.questions.filter(q=>sectionOf(q,b.pages)===section)
    const pageIds=[...new Set([...qs.flatMap(q=>citations(q,b.pages,true).map(p=>p.id)),...(b.notes?.find(n=>n.section===section)?.refs??[])])]
    setMatFocus({bankId:b.id,file:'',pageIds,section,chapter:true})
    setModal(null);setView('资料库');window.scrollTo(0,0)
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
  function openBankSetup(targetBank:Bank,section='all',type?:SessionConfig['type']) {
    const saved=targetBank.practice
    const selected=type??saved?.type??'all'
    setSessionConfig({...DEFAULT_SESSION_CONFIG,...saved,section,type:targetBank.questions.some(q=>q.type===selected)?selected:'all'})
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
    setReviewData(null)
    setView('首页')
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
      if(guiding){if(step)tourMove(-1);else resetTour(true);return true}
      if (ledger !== null) {
        closeLedger()
        return true
      }
      if (modal) {
        if (!busy) setModal(null)
        return true
      }
      if (view==='资料库' && matFocus){returnFromSource();return true}
      if (view==='练习'&&bank){openBankSetup(bank,bank.run?.section);return true}
      if (view === '题库管理'||view==='刷题设置') {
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
  }, [view, modal, busy, ledger, matFocus,bank,guiding,step])

  function alignQuestion() {
    const paper = card.current
    if (!paper) return
    paper.scrollIntoView({ block: 'start', behavior: 'instant' })
    paper.querySelector<HTMLElement>('.stem')?.focus({ preventScroll: true })
  }
  // Only enter at the card for a new question. A citation round-trip restores its own scroll offset.
  useLayoutEffect(() => {
    if (restoreSourceY.current !== null) {
      window.scrollTo(0, restoreSourceY.current)
      restoreSourceY.current = null
    } else if (view === '练习' && !guiding && activeScope && window.matchMedia('(max-width: 900px)').matches) {
      alignQuestion()
    }
  }, [view, activeScope?.id, guiding])

  function go(i:number) {
    if(busy||!allowed.includes(i))return
    edit(b=>({index:i,run:b.run&&{...b.run,cursor:i}}))
    setModal(null)
    setError('')
    requestAnimationFrame(alignQuestion)
  }
  function begin(b:Bank,ids:number[],label:string,section='all',config?:SessionConfig,batchUsed?:string[]){
    if(!ids.length)return
    const target=newRun(b,ids,label,section,config,batchUsed)
    if(config)target.practice=config
    setData(d=>({...d,active:b.id,banks:d.banks.map(t=>t.id===b.id?target:t)}))
    setModal(null)
    setView('练习')
    setSelfCheck(false)
    setTutorOpen(false)
    setError('')
    window.scrollTo(0,0)
  }
  function select(b:Bank,i:number){
    if(b.run?.ids.includes(i)){
      edit(t=>({index:i,run:t.run&&{...t.run,cursor:i}}),b.id)
      update({active:b.id})
      setMatFocus(null)
      setView('练习')
      window.scrollTo(0,0)
    }else begin(b,[i],'单题练习',sectionOf(b.questions[i],b.pages))
  }
  function showReport(b:Bank,r:Round){
    setReport({bankId:b.id,round:r})
    navigate('完成')
  }
  function complete(){
    const round=bank?.rounds?.find(r=>r.id===bank.run?.id)
    if(!bank||!round)return
    const ended={...round,ended:round.ended??Date.now()}
    edit(b=>({run:undefined,rounds:b.rounds?.map(r=>r.id===ended.id?ended:r)}))
    setFocus(false)
    showReport(bank,ended)
  }
  const timer=useRef({key:'',ms:0,start:0})
  const elapsed=useRef(new Map<number,number>())
  useLayoutEffect(()=>{elapsed.current.clear()},[activeScope?.id])
  useLayoutEffect(()=>{
    const key=activeScope?.id+'-'+index
    if(timer.current.key!==key)timer.current={key,ms:elapsed.current.get(index)??0,start:0}
    if(view!=='练习'||answered||ledger!==null||busy||!activeScope)return
    const t=timer.current
    const stop=()=>{if(t.start)t.ms+=performance.now()-t.start;t.start=0}
    const tick=()=>{stop();if(!document.hidden)t.start=performance.now()}
    tick()
    document.addEventListener('visibilitychange',tick)
    return ()=>{stop();elapsed.current.set(index,t.ms);document.removeEventListener('visibilitychange',tick)}
  },[view,index,activeScope?.id,answered,ledger,busy])
  function jumpToTutor() {
    setTutorOpen(true)
    requestAnimationFrame(() => {
      const input = ready ? tutorInput.current : tutorWrap.current?.querySelector<HTMLInputElement>('#secret')
      input?.focus({ preventScroll: true })
      input?.scrollIntoView({ block: 'center', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' })
    })
  }
  function lookupSelection(text: string, owner = view === '练习' ? bank : undefined) {
    if (busy) return
    setLookup({ initial: text.trim().slice(0, 80), bankId: owner ? accountOf(owner) : undefined })
    document.getSelection()?.removeAllRanges()
    openModal('单词查询')
  }
  function choose(value: string) {
    if (!q)return
    if (answered || busy) return
    const selected = many
      ? draft.includes(value)
        ? draft.filter((v) => v !== value)
        : [...draft, value]
      : [value]
    if(!missing && data.instant!==false&&(q.type==='single_choice'||q.type==='true_false'))finish({values:selected,correct:correctAnswer(q,selected,data.answerMatch)})
    else change({ draft: selected })
    setError('')
  }
  function finish(attempt: Attempt) {
    if(!activeScope||answered)return
    const t=timer.current
    const ms=Math.round(t.ms+(t.start?performance.now()-t.start:0))
    const at=Date.now(),uid=entry.uid??crypto.randomUUID()
    edit(b=>b.run?.id!==activeScope.id||b.entries[index]?.result?{}:record(b,index,{...attempt,ms,at},ms,at,uid,activeScope.id))
  }
  async function submit(self?: boolean) {
    if (!bank || !q || !canSubmit || answered || busy) return
    setError('')
    if (!short && !missing) return finish({ values: draft, correct: correctAnswer(q, draft, data.answerMatch) })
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
  function deferGrade() {
    if(!missing || !canSubmit || answered || busy) return
    finish({values:draft,correct:null,feedback:'已保存作答，暂无参考答案，待补充或重新判定。'})
  }
  function markUnknown() {
    if (answered || busy) return
    setError('')
    finish({ values: ['不会'], correct: false, feedback: '已标记不会并加入本库错题本' })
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
        guiding || view !== '练习' ||
        !q ||
        modal ||
        busy ||
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        e.repeat || e.isComposing || e.defaultPrevented ||
        (e.target as HTMLElement).closest('input, textarea, select, [contenteditable], .note-editor, .tutor-card') ||
        document.getSelection()?.isCollapsed === false
      )
        return
      if (e.key === 'Escape') setFocus(false)
      const target = e.target as HTMLElement
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault()
        const destination = allowed[pos + (e.key === 'ArrowLeft' ? -1 : 1)]
        if (destination !== undefined) go(destination)
      } else if (e.key === 'Enter' && !selfCheck && (!target.closest('button') || (answered && target.closest('.options')))) {
        e.preventDefault()
        answered ? advance() : submit()
      } else if (!answered && /^[a-z]$/i.test(e.key)) {
        const option = options.find((o, i) => (q.type === 'true_false' ? 'AB'[i] : o.id.toUpperCase()) === e.key.toUpperCase())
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

  const sheetPage=usePage(allowed,activeScope?.id+'-'+pos,20,Math.floor(pos/20))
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
        {sheetPage.items.map((i, offset) => {
          const n=sheetPage.start+offset
          const r = entries[i]?.result
          return (
            <button
              key={i}
              aria-label={`第 ${n + 1} 题${r ? (r.correct===null ? ' 待判定' : r.correct ? ' 正确' : ' 错误') : ' 未答'}`}
              disabled={busy}
              className={r ? (r.correct===null ? 'pending' : r.correct ? 'right' : 'wrong') : ''}
              aria-current={i === index ? 'step' : undefined}
              onClick={() => go(i)}
            >
              {n + 1}
              {r && (r.correct===null ? <span>?</span> : r.correct ? <Check /> : <XCircle />)}
            </button>
          )
        })}
      </div>
      {sheetPage.controls}
      <div className="legend">
        <span>当前</span>
        <span>正确</span>
        <span>错误</span>
        <span>未答</span>
      </div>
      <div className="sheet-actions">
        <button data-pose="hint" className="outline" disabled={busy} onClick={() => openBankSetup(bank!,activeScope?.section)}>
          <SlidersHorizontal size={15} />
          返回设置
        </button>
        <button className="outline" disabled={busy||!done} onClick={complete}>
          结束本轮
        </button>
      </div>
    </>
  )

  const allItems = (view==='收藏'?data.banks:[]).flatMap((b) =>
    b.questions.map((item, i) => ({ b, item, i, e: b.entries[i] })),
  )
  const savedEntries = allItems.filter(
    ({ b, item, e }) =>
      e?.saved &&
      (bankFilter === 'all' || b.id === bankFilter) &&
      (!search.trim() || item.stem.toLowerCase().includes(search.trim().toLowerCase())),
  )
  const totalSaved = allItems.filter(({ e }) => e?.saved).length
  const favorites=usePage(savedEntries,bankFilter+search)
  const reporting=data.banks.find(b=>b.id===report?.bankId)
  const topTab = activeTab(view)
  const showExplanation = answered || selfCheck
  const resetBankObj = data.banks.find((b) => b.id === (resetTarget || bank?.id)) || bank
  const managedBank = data.banks.find((b) => b.id === managingId) || bank

  function onLogoClick() {
    const now = Date.now()
    logoClicks.current = [...logoClicks.current.filter((t) => now - t < 2500), now]
    if (logoClicks.current.length >= 5) {
      logoClicks.current = []
      update({ steinsGateUnlocked: true, theme: 'steins-gate', decorations: true })
      setWorldlineMotion(now)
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
      {launchMotion && <LaunchMotion logo={icon.logo}/>}
      {!!worldlineMotion && <WorldlineMotion key={worldlineMotion}/>}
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
        {(currentTheme === 'steins-gate' || currentTheme === 'steins-gate-light') && data.decorations !== false && !focused && <LabTerminal variant="rail"/>}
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
        {guiding&&<QuickStart step={step} move={tourMove} exit={()=>resetTour(true)}/>}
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
        {view==='首页'&&bank&&<Dashboard banks={data.banks} theme={currentTheme}
          open={b=>{update({active:b.id});navigate('题库')}}
          resume={b=>select(b,b.run!.cursor)}
          actions={b=><div className="between"><button className="bank-cost link" onClick={()=>openLedger(accountOf(b))}><Wallet/>本库消费 · {money(usage.filter(r=>r.bankId===accountOf(b)))}</button>
            <button className="link" onClick={()=>{update({active:b.id});openBankManage(b.id)}}>管理题库</button></div>}
          replay={replayIntro} restore={restoreExample} history={()=>navigate('记录')}/>}
        {view==='记录'&&<LearningHistory banks={data.banks} open={showReport} ready={ready} openSettings={()=>navigate('设置')}/>}
        {view==='完成'&&report&&reporting&&<RoundDetail bank={reporting} banks={data.banks} round={report.round}
          retry={ids=>begin(reporting,ids,'重练错题',report.round.section)}
          ready={ready} openSettings={()=>navigate('设置')} history={()=>navigate('记录')} next={sec=>openBankSetup(reporting,sec)}
          continueBatch={(config,ids,used)=>begin(reporting,ids,sessionSummary(config,ids.length),config.section,config,used)}
          back={()=>{update({active:reporting.id});navigate('题库')}}/>}
        {view === '题库' && bank && (
          <HomeView
            activeBank={bank}
            theme={currentTheme}
            onContinuePractice={() => navigate('练习')}
            onOpenSetup={(b) => openBankSetup(b)}
            onPracticeSection={(b, sec) =>openBankSetup(b,sec)}
            onOpenManage={(id) => openBankManage(id, 'chapters')}
            onOpenWrong={(id) => openBankManage(id, 'wrong')}
            onOpenBanks={() => navigate('首页')}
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
            <ApiGuide key={(guiding ? 'guided' : 'normal') + activeSlot} apiUrl={keys.apiUrl} startOpen={false} showGuide={showGuide}>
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
              onUpdateAssistant={patch => setData(d=>({...d,assistant:{...d.assistant,...patch}}))}
              continueGuide={guiding ? () => navigate('导入资料') : undefined}
            />
          </div>
        )}

        {view === '资料库' && (
          <MaterialsView
            banks={data.banks}
            materials={data.materials || []}
            focus={matFocus}
            backLabel={matFocus ? (fromSource.current.view==='练习'?'返回当前题':'返回上一页') : backLabel}
            keyReady={ready}
            onClearFocus={() => setMatFocus(null)}
            onReturnToQuestion={matFocus?returnFromSource:returnToStudy}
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
            onOpenQuestion={(b, qi) => select(b,qi)}
            onOpenSettings={() => navigate('设置')}
            onLookup={lookupSelection}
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
            ready={ready} openSettings={()=>navigate('设置')}
            instant={data.instant!==false}
            toggle={instant=>update({instant})}
            onRead={config=>{
              setSessionConfig(config)
              const section=config.section
              openChapterMaterials(bank,section)
            }}
            onStart={(config, ids) => {
              setSessionConfig(config)
              begin(bank,ids,sessionSummary(config,ids.length),config.section,config)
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
            onPractice={(scope, start=managedBank.index) => {
              if(scope?.ids)begin(managedBank,scope.ids,scope.label,scope.section)
              else if(scope?.onlyWrong)begin(managedBank,[start],'错题重练',sectionOf(managedBank.questions[start],managedBank.pages))
              else openBankSetup(managedBank,scope?.section,scope?.type)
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
                {favorites.controls}
                {favorites.items.map(({ b, i, item, e }) => {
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
                            ? e.result.correct===null ? '最近作答：待判定' : e.result.correct
                              ? '最近作答：正确'
                              : '最近作答：有误'
                            : '未作答'}
                        </small>
                      </div>

                      <h3 className="record-stem"><MarkdownText text={item.stem}/></h3>

                      {item.options.length > 0 && item.type !== 'matching' && (
                        <div className="record-options">
                          {item.options.map((o) => (
                            <span key={o.id}>
                              <b>{o.id}.</b> <MarkdownText text={o.text}/>
                            </span>
                          ))}
                        </div>
                      )}

                      <details>
                        <summary>查看参考答案与解析</summary>
                        <div className="stack">
                          <p>
                            <b>参考答案：</b>
                            <MarkdownText text={ansText}/>
                          </p>
                          <p>
                            <b>解析：</b>
                            <MarkdownText text={item.explanation.text}/>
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
                <button className="outline compact-btn" onClick={() => openBankSetup(bank!,activeScope?.section)}>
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
              </div>
            </div>
            {activeScope && (
              <div className="scope-banner between">
                <span>
                  <b>{activeScope.label}</b>
                </span>
                <button className="link" onClick={() => navigate('题库')}>
                  章节列表
                </button>
                <button className="link" onClick={()=>openChapterMaterials(bank,sectionOf(q,bank.pages))}>本章资料</button>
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
                      <span className="section-tag" title={sectionOf(q, bank.pages)}>{sectionOf(q, bank.pages)}</span>
                      <span className="type">{types[q.type]}</span>
                      <button
                        className={isOriginal ? 'origin' : 'origin derived'}
                        aria-label="查看题目出处"
                        onClick={() => openSourceInMaterials(bank, q, showExplanation)}
                      >
                        {isOriginal ? '课件原题' : <span>非原题<span className="desktop-detail"> · 依据资料新编</span></span>}
                      </button>
                      <button className="sheet-toggle mobile" disabled={busy} onClick={() => openModal('答题卡')}>
                        <LayoutGrid />答题卡
                      </button>
                    </div>
                  </div>
                  <div className="question-progress">
                    <progress value={done} max={Math.max(allowed.length, 1)} aria-label="本轮答题进度" />
                    <small>已答 {done}/{allowed.length}</small>
                  </div>
                  <div className="question-tools row">
                    {(q.type === 'single_choice' || q.type === 'true_false') && (
                      <label className="row instant-switch">
                        <input type="checkbox" checked={data.instant !== false} aria-label="点选后立即判题"
                          onChange={e => update({ instant: e.target.checked })} />
                        即时判题
                      </label>
                    )}
                    <div className="row tools">
                      <button className="link lookup" aria-label="查单词" title="查单词"
                        onPointerDown={e => e.preventDefault()}
                        onClick={() => lookupSelection(document.getSelection()?.toString() ?? '')}>
                        <Languages />查词
                      </button>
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
                  <StudyScope key={bank.id+":"+index} items={entry.annotations} onSave={annotations=>change({annotations})} onLookup={lookupSelection}>
                  <h2 className="stem" tabIndex={-1}><StudyText field="stem" text={q.stem}/></h2>
                  {many && <small>可选择多个选项</small>}
                  {matching && <small>为左侧每一项选择对应内容，每个选项限用一次。</small>}
                  <div className="options">
                    {matching &&
                      q.left!.map((item, i) => (
                        <label className="pair" key={item.id}>
                          <span>
                            {item.id}. <StudyText field={"left-"+item.id} text={item.text} copy={false}/>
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
                              className={answered && !missing ? (draft[i] === q.answer.values[i] ? 'good' : 'bad') : ''}
                            >
                              {answered && !missing ? (draft[i] === q.answer.values[i] ? '正确 · ' : '错误 · ') : ''}
                              <MarkdownText text={q.options.find((o) => o.id === draft[i])?.text ?? ""} copy={false}/>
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
                          className={right ? 'right' : answered && !missing && selected ? 'wrong' : ''}
                          aria-pressed={selected}
                          aria-disabled={answered}
                          onClick={() => {if(!answered && document.getSelection()?.isCollapsed!==false) choose(o.id)}}
                        >
                          <span className={many ? 'letter square' : 'letter'}>
                            {q.type === 'true_false' ? 'AB'[i] : o.id}
                          </span>
                          <StudyText field={"option-"+o.id} text={o.text} copy={false}/>
                          <span className="choice-state">
                            {right ? <Check /> : answered && !missing && selected ? <XCircle /> : selected ? <Check /> : null}
                          </span>
                        </button>
                      )
                    })}
                    {fill &&
                      Array.from({length: responseCount(q)}, (_, i) => (
                        <input
                          key={i}
                          aria-label={`第 ${i + 1} 空`}
                          placeholder={`请输入第 ${i + 1} 空的答案`}
                          value={draft[i] || ''}
                          disabled={answered || busy}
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
                  <div className="foot between" data-answered={answered} data-missing={missing}>
                    <button className="outline prev-question" aria-label="上一题" disabled={pos === 0 || busy} onClick={() => go(allowed[pos - 1])}>
                      <ChevronLeft />
                      <span>上一题</span>
                    </button>
                    {result && (
                      <button className="link jump-feedback" aria-label="查看解析"
                        onClick={readFeedback}>
                        查看解析 <ChevronDown />
                      </button>
                    )}
                    <div className="row foot-right">
                      {!answered && (
                        <button className="link" disabled={busy} onClick={markUnknown}>
                          不会
                        </button>
                      )}
                      {!answered && short && !missing && !selfCheck && (
                        <button className="link" disabled={!canSubmit || busy} onClick={() => {
                          setSelfCheck(true)
                          requestAnimationFrame(readFeedback)
                        }}>
                          自行核对
                        </button>
                      )}
                      {!answered && missing && (
                        <button className="outline" disabled={!canSubmit || busy} onClick={deferGrade}>暂存待判定</button>
                      )}
                      {!answered && !short && next !== undefined && next !== index && (
                        <button className="link" disabled={busy} onClick={advance}>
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
                          {short || missing ? (busy ? '判题中…' : 'AI 判题') : '提交答案'}
                        </button>
                      ) : !answered ? (
                        <button className="outline" onClick={() => { setSelfCheck(false); requestAnimationFrame(alignQuestion) }}>
                          修改作答
                        </button>
                      ) : (
                        <button className={done < allowed.length && pos === allowed.length - 1 ? 'solid return-skipped' : 'solid'} onClick={advance}>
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
                  {error && <p role="alert">{error}</p>}
                  {showExplanation && (
                    <div className="feedback polished-feedback" data-grade={result?.correct === null ? 'pending' : result?.correct ? 'good' : result ? 'bad' : 'review'} aria-live="polite" tabIndex={-1}>
                      {result && (
                        <h3
                          className={'grade-chip ' + (result.correct === null ? 'muted' : result.correct ? 'good' : 'bad')}
                          data-pose={result.correct===null ? 'hint' : result.correct ? 'cheer' : 'oops'}
                        >
                          {result.correct===null ? null : result.correct ? <CheckCircle2 /> : <XCircle />}
                          {result.correct===null ? '待判定' : result.correct ? '回答正确' : short ? '还有遗漏' : '回答错误'}
                        </h3>
                      )}
                      <div className="answer-comparison">
                        <div className="answer-pane">
                          <small>你的作答</small>
                          <StudyText field="user-answer" text={(result?.values ?? draft).map((value, i) => {
                            if (matching) return (q.left?.[i]?.id ?? String(i + 1)) + ' → ' + value
                            const option = many || q.type === 'single_choice' ? options.find(o => o.id === value) : undefined
                            return option ? value + '. ' + option.text : value
                          }).join(short ? '\n' : '、') || '尚未作答'} />
                        </div>
                        <div className="answer-pane reference-pane">
                          <small>{q.answer.origin === 'ai' ? 'AI 参考答案' : q.answer.origin==='user' ? '手动补充答案' : '参考答案'}</small>
                          {missing && <p>暂无参考答案，可在题库管理中补充。</p>}
                          <StudyText field="answer" text={q.answer.values.map((v, i) => (matching ? q.left![i].id + ' → ' + v : v)).join('、')}/>
                          {!missing && (q.type==='single_choice'||q.type==='multiple_choice') && <small className="answer-detail">{q.options.filter(o=>q.answer.values.includes(o.id)).map(o=>o.text).join('；')}</small>}
                        </div>
                      </div>
                      <div className="explanation-pane">
                        <h4>{q.explanation.comparison?'答案对照':q.explanation.origin==='ai'?'AI 解析':'文字解析'}</h4>
                        {result?.feedback && <p className="grading-note"><StudyText field="feedback" text={result.feedback}/></p>}
                        {q.explanation.text?<p><StudyText field="explanation" text={q.explanation.text}/></p>:<p className="muted">暂无解析，可通过「问 AI」继续了解。</p>}
                      </div>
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
                              timer.current.ms=0
                              elapsed.current.delete(index)
                              change({ draft: [], result: undefined })
                              setSelfCheck(false)
                              requestAnimationFrame(alignQuestion)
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
                  {(short || missing) && <RequestCost row={usage.find((r) => r.purpose === 'AI 判题' && r.bankId === accountOf(bank) && r.question === index)} />}
                  </StudyScope>
                </div>

                <div className="keys desktop">
                  {options.length > 0 && (
                    <span>
                      <kbd>A</kbd>–<kbd>{q.type === 'true_false' ? 'B' : options.at(-1)?.id}</kbd> 选择选项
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
                    {answered ? (done === allowed.length ? '查看结果' : '下一题') : '提交答案'}
                  </span>
                </div>

                <div ref={tutorWrap}>
                  <Tutor
                    key={bank.id + ":" + index}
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
          {modal === '单词查询' && <WordLookup ready={ready} {...lookup} additions={stored.dictionaryAdditions ?? {}}
            onAdd={(word, explanation) => setStored(d => ({ ...d, dictionaryAdditions: { ...d.dictionaryAdditions, [word]: explanation } }))}/>}
          {modal === '答题卡' && <div className="sheet">{sheet}</div>}
          {modal === '评分设置' && (
            <>
              <p>AI 判题需要提交本题、作答、参考答案和评分标准。也可以关闭此窗口，有参考答案时自行核对，无参考答案时暂存待判定。</p>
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
          {modal === '重置进度' && resetBankObj && (
            <>
              <p>清除「{resetBankObj.name}」本轮作答，保留历史、错题、对话、收藏和个人笔记。</p>
              <button
                className="solid"
                onClick={() => {
                  edit(
                    (b) => ({
                      index: 0,run:undefined,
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
