import { BookOpen, ChevronRight, FolderOpen, NotebookPen, Play, SlidersHorizontal } from 'lucide-react'
import { sectionOf, sortSections, type Bank } from './quiz.ts'

const chapterPoses = ['read', 'hint', 'books']

export function QuickStart({
  hasBank,
  practice,
  settings,
  startImport,
  skip,
}: {
  hasBank: boolean
  practice: () => void
  settings: () => void
  startImport: () => void
  skip: () => void
}) {
  const steps = [
    {
      title: hasBank ? '先做一道题' : '恢复示例题库',
      text: '选好答案再提交，点「课件原题」看出处。离线也能看解析。',
      action: practice,
    },
    {
      title: '连接 DeepSeek（可选）',
      text: '想让 AI 出题或讲题？跟着设置里的图解获取并保存密钥。',
      action: settings,
    },
    {
      title: '用自己的资料练习',
      text: '导入课件或文件夹，选好出题方式，核对后保存到题库。',
      action: startImport,
    },
  ]
  return (
    <section className="card quick-start" aria-label="新手引导">
      <div className="between">
        <h2>第一次用 ExamPass？</h2>
        <button className="link" onClick={skip}>跳过引导</button>
      </div>
      <ol>
        {steps.map(({ title, text, action }, i) => (
          <li key={title}>
            <button onClick={action} aria-label={title} aria-describedby={'intro-step-' + i}>
              <span aria-hidden="true">{i + 1}</span>
              <b>{title}</b>
              <ChevronRight size={17} />
            </button>
            <p id={'intro-step-' + i}>{text}</p>
          </li>
        ))}
      </ol>
    </section>
  )
}

export function HomeView({
  banks,
  activeBank,
  onContinuePractice,
  onOpenSetup,
  onPracticeSection,
  onOpenManage,
  onOpenWrong,
  onOpenBanks,
  onOpenMaterials,
}: {
  banks: Bank[]
  activeBank: Bank
  onContinuePractice: () => void
  onOpenSetup: (bank: Bank) => void
  onPracticeSection: (bank: Bank, section: string, firstIdx: number) => void
  onOpenManage: (bankId: string) => void
  onOpenWrong: (bankId: string) => void
  onOpenBanks: () => void
  onOpenMaterials: () => void
}) {
  const activeSections = sortSections(activeBank.questions.map((q) => sectionOf(q, activeBank.pages)))
  const activeDone = Object.values(activeBank.entries).filter((e) => e.result).length
  const activeCorrect = Object.values(activeBank.entries).filter((e) => e.result?.correct).length
  const activeWrong = Object.values(activeBank.entries).filter((e) => e.wrong).length
  const rate = activeDone ? Math.round((activeCorrect / activeDone) * 100) : 0

  return (
    <div className="page-view home-view">
      <section className="home-hero">
        <div className="hero-copy stack">
          <h1>{activeBank.name}</h1>
          <p className="hero-meta">
            共 {activeBank.questions.length} 题 · {activeSections.length} 章 · 已答 {activeDone} 题
            {activeDone > 0 ? `（正确率 ${rate}%）` : ''}
            {activeWrong > 0 ? ` · 错题 ${activeWrong}` : ''}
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
            {activeWrong > 0 && (
              <button className="outline review-action hero-wrong" onClick={() => onOpenWrong(activeBank.id)}>
                <NotebookPen size={17} />
                错题本（{activeWrong}）
              </button>
            )}
          </div>
        </div>
      </section>

      <section className="stack">
        <div className="between chapter-heading">
          <h2>按章节练习</h2>
          <div className="row">
            <button data-pose="books" className="outline tinted" onClick={onOpenMaterials}>
              <FolderOpen size={15} />
              考点资料
            </button>
            <button data-pose="hint" className="outline" onClick={() => onOpenManage(activeBank.id)}>
              <SlidersHorizontal size={15} />
              管理题库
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
            const pose = secWrong
              ? 'hint'
              : secDone === list.length
                ? 'cheer'
                : secDone
                  ? 'write'
                  : chapterPoses[idx % chapterPoses.length]
            return (
              <button
                key={sec}
                type="button"
                className="card chapter-card"
                data-pose={pose}
                onClick={() => onPracticeSection(activeBank, sec, list[0]?.i ?? 0)}
              >
                <span className="ch-no">{String(idx + 1).padStart(2, '0')}</span>
                <div className="chapter-body">
                  <strong>{sec}</strong>
                  <div className="chapter-progress">
                    <progress value={secDone} max={Math.max(1, list.length)} />
                    <small>
                      {secDone}/{list.length} 题{secWrong > 0 ? ` · 错 ${secWrong}` : ''}
                    </small>
                  </div>
                </div>
              </button>
            )
          })}
        </div>
      </section>

      {banks.length > 1 && (
        <section className="stack">
          <div className="between">
            <h2>切换题库</h2>
            <button data-pose="go" className="link" onClick={onOpenBanks}>
              全部题库（{banks.length}）
              <ChevronRight size={16} />
            </button>
          </div>
          <div className="bank-pills">
            {banks.map((b) => (
              <button
                key={b.id}
                type="button"
                className={b.id === activeBank.id ? 'outline active-pill' : 'outline'}
                onClick={() => onOpenSetup(b)}
              >
                {b.name}
                <small>{b.questions.length} 题</small>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
