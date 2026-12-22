import {
  BookOpen,
  Bookmark,
  ChevronRight,
  FolderOpen,
  Layers,
  NotebookPen,
  Play,
  Plus,
  Settings as Gear,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react'
import { sectionOf, sortSections, type Bank } from './quiz.ts'

export function HomeView({
  banks,
  activeBank,
  materialCount,
  onContinuePractice,
  onOpenSetup,
  onPracticeSection,
  onOpenManage,
  onOpenWrong,
  onOpenBanks,
  onOpenMaterials,
  onOpenSaved,
  onOpenImport,
  onOpenSettings,
}: {
  banks: Bank[]
  activeBank: Bank
  materialCount: number
  onContinuePractice: () => void
  onOpenSetup: (bank: Bank) => void
  onPracticeSection: (bank: Bank, section: string, firstIdx: number) => void
  onOpenManage: (bankId: string) => void
  onOpenWrong: (bankId: string) => void
  onOpenBanks: () => void
  onOpenMaterials: () => void
  onOpenSaved: () => void
  onOpenImport: () => void
  onOpenSettings: () => void
}) {
  const totalQuestions = banks.reduce((s, b) => s + b.questions.length, 0)
  const totalAnswered = banks.reduce(
    (s, b) => s + Object.values(b.entries).filter((e) => e.result).length,
    0,
  )
  const totalCorrect = banks.reduce(
    (s, b) => s + Object.values(b.entries).filter((e) => e.result?.correct).length,
    0,
  )
  const totalWrong = banks.reduce(
    (s, b) => s + Object.values(b.entries).filter((e) => e.wrong).length,
    0,
  )
  const totalSaved = banks.reduce(
    (s, b) => s + Object.values(b.entries).filter((e) => e.saved).length,
    0,
  )
  const totalNotes = banks.reduce((s, b) => s + (b.notes?.length || 0), 0)
  const overallRate = totalAnswered ? Math.round((totalCorrect / totalAnswered) * 100) : 0

  const activeSections = sortSections(activeBank.questions.map((q) => sectionOf(q, activeBank.pages)))
  const activeDone = Object.values(activeBank.entries).filter((e) => e.result).length
  const activeWrong = Object.values(activeBank.entries).filter((e) => e.wrong).length

  return (
    <div className="page-view home-view">
      <section className="home-hero">
        <div className="hero-copy stack">
          <span className="hero-eyebrow">EXAMPASS · 本地 AI 复习工作台</span>
          <h1>{activeBank.name}</h1>
          <p>
            当前题库共 {activeBank.questions.length} 题（{activeSections.length} 个章节），已答{' '}
            {activeDone} 题{activeWrong ? `，待巩固错题 ${activeWrong} 道` : ''}。所有学习记录均保存在本机。
          </p>
          <div className="row hero-actions">
            <button className="solid hero-light" onClick={() => onOpenSetup(activeBank)}>
              <Play size={17} />
              配置并开始刷题
            </button>
            <button className="outline hero-ghost" onClick={onContinuePractice}>
              <BookOpen size={17} />
              继续当前题目
            </button>
            <button className="outline hero-ghost" onClick={onOpenImport}>
              <Plus size={17} />
              导入新资料
            </button>
          </div>
        </div>
      </section>

      <div className="stat-grid">
        <button type="button" className="card stat stat-btn" onClick={onOpenBanks}>
          <span className="muted">题库 / 总题数</span>
          <strong>
            {banks.length} · {totalQuestions}
          </strong>
          <small>点击管理全部题库</small>
        </button>
        <button type="button" className="card stat stat-btn" onClick={onContinuePractice}>
          <span className="muted">已答 / 正确率</span>
          <strong className="good">
            {totalAnswered} · {totalAnswered ? `${overallRate}%` : '--'}
          </strong>
          <small>点击继续练习</small>
        </button>
        <button
          type="button"
          className="card stat stat-btn"
          onClick={() => onOpenWrong(activeBank.id)}
        >
          <span className="muted">待复习错题</span>
          <strong className={totalWrong ? 'bad' : ''}>{totalWrong}</strong>
          <small>查看当前题库错题本</small>
        </button>
        <button type="button" className="card stat stat-btn" onClick={onOpenMaterials}>
          <span className="muted">考点资料 / 收藏</span>
          <strong>
            {totalNotes + materialCount} · {totalSaved}
          </strong>
          <small>进入资料库速查考点</small>
        </button>
      </div>

      <section className="stack">
        <div className="between">
          <div>
            <h2>当前题库 · 章节索引</h2>
            <small>按 1、2、3 自然顺序排列，点击任意章节直接专项练习</small>
          </div>
          <div className="row">
            <button className="outline compact-btn" onClick={onOpenMaterials}>
              <FolderOpen size={15} />
              考点资料
            </button>
            <button className="outline compact-btn" onClick={() => onOpenManage(activeBank.id)}>
              <SlidersHorizontal size={15} />
              管理本题库
            </button>
          </div>
        </div>
        <div className="chapter-grid">
          {activeSections.map((sec, idx) => {
            const list = activeBank.questions
              .map((q, i) => ({ q, i }))
              .filter(({ q }) => sectionOf(q, activeBank.pages) === sec)
            const secDone = list.filter(({ i }) => activeBank.entries[i]?.result).length
            const secWrong = list.filter(({ i }) => activeBank.entries[i]?.wrong).length
            const note = activeBank.notes?.find((n) => n.section === sec)
            return (
              <button
                key={sec}
                type="button"
                className="card chapter-card"
                onClick={() => onPracticeSection(activeBank, sec, list[0]?.i ?? 0)}
              >
                <span className="ch-no">{String(idx + 1).padStart(2, '0')}</span>
                <div className="chapter-body">
                  <strong>{sec}</strong>
                  <small className="chapter-sub">
                    {note?.summary || `包含 ${list.length} 道练习题`}
                  </small>
                  <div className="chapter-progress">
                    <progress value={secDone} max={Math.max(1, list.length)} />
                    <small>
                      {secDone}/{list.length} 题{secWrong > 0 ? ` · 错题 ${secWrong}` : ''}
                    </small>
                  </div>
                </div>
              </button>
            )
          })}
        </div>
      </section>

      <section className="stack">
        <div className="between">
          <h2>全部题库</h2>
          <button className="link" onClick={onOpenBanks}>
            查看全部（{banks.length}）
            <ChevronRight size={16} />
          </button>
        </div>
        <div className="bank-grid">
          {banks.slice(0, 4).map((b) => {
            const bDone = Object.values(b.entries).filter((e) => e.result).length
            const bWrong = Object.values(b.entries).filter((e) => e.wrong).length
            const bSecs = new Set(b.questions.map((q) => sectionOf(q, b.pages))).size
            const isCurrent = b.id === activeBank.id
            return (
              <article key={b.id} className={isCurrent ? 'card bank-card active' : 'card bank-card'}>
                <div className="between">
                  <div className="row">
                    <h3>{b.name}</h3>
                    {isCurrent && <span className="badge active-badge">当前</span>}
                  </div>
                  <small>{bSecs} 章 · {b.questions.length} 题</small>
                </div>
                <div className="bank-progress">
                  <div className="between">
                    <small>已答 {bDone} / {b.questions.length}</small>
                    <small>错题 {bWrong}</small>
                  </div>
                  <progress value={bDone} max={Math.max(1, b.questions.length)} />
                </div>
                <div className="between bank-actions">
                  <button className="outline" onClick={() => onOpenManage(b.id)}>
                    管理题库
                  </button>
                  <button className={isCurrent ? 'solid' : 'outline'} onClick={() => onOpenSetup(b)}>
                    练习
                    <ChevronRight size={16} />
                  </button>
                </div>
              </article>
            )
          })}
        </div>
      </section>

      <section className="stack">
        <h2>功能索引</h2>
        <div className="quick-index-grid">
          <button type="button" className="card quick-tile" onClick={onOpenImport}>
            <Sparkles size={20} />
            <strong>导入资料与 AI 出题</strong>
            <small>多文件并发处理、模板仿题与自动归纳章节</small>
          </button>
          <button type="button" className="card quick-tile" onClick={onOpenMaterials}>
            <FolderOpen size={20} />
            <strong>资料库与考点速查</strong>
            <small>浏览 AI 生成的章节笔记，全文检索并与题目双向定位</small>
          </button>
          <button type="button" className="card quick-tile" onClick={onOpenSaved}>
            <Bookmark size={20} />
            <strong>我的收藏（{totalSaved}）</strong>
            <small>考前快速回看标记的重点与难题</small>
          </button>
          <button type="button" className="card quick-tile" onClick={() => onOpenWrong(activeBank.id)}>
            <NotebookPen size={20} />
            <strong>本库错题本（{activeWrong}）</strong>
            <small>集中重练答错和标记不会的题目</small>
          </button>
          <button type="button" className="card quick-tile" onClick={onOpenBanks}>
            <Layers size={20} />
            <strong>题库管理中心</strong>
            <small>按章节、题型管理题库并支持实验性 AI 提示词整理</small>
          </button>
          <button type="button" className="card quick-tile" onClick={onOpenSettings}>
            <Gear size={20} />
            <strong>模型与偏好设置</strong>
            <small>配置 DeepSeek API Key、AI 讲解风格与学习备忘</small>
          </button>
        </div>
      </section>
    </div>
  )
}
