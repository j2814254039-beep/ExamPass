import type { Bank } from '../type/quiz.ts'
import type { ThemeId } from '../type/settings.ts'
import { sortSections, sectionOf } from '../core/sections.ts'
import { progress } from '../features/practice/progress.ts'
import { WorldLines, LabMeter } from '../components/themes/LabMeter.tsx'
import { MarkdownText } from '../components/common/MarkdownText.tsx'
import { Play, BookOpen, NotebookPen, FolderOpen, SlidersHorizontal } from 'lucide-react'

const chapterPoses = ['read', 'hint', 'books']

export function HomeView({
  activeBank,
  theme,
  onContinuePractice,
  onOpenSetup,
  onPracticeSection,
  onOpenManage,
  onOpenWrong,
  onOpenBanks,
  onOpenMaterials,
}: {
  activeBank: Bank
  theme?: ThemeId
  onContinuePractice: () => void
  onOpenSetup: (bank: Bank) => void
  onPracticeSection: (bank: Bank, section: string) => void
  onOpenManage: (bankId: string) => void
  onOpenWrong: (bankId: string) => void
  onOpenBanks: () => void
  onOpenMaterials: () => void
}) {
  const lab = theme === 'steins-gate' || theme === 'steins-gate-light'
  const activeSections = sortSections(activeBank.questions.map((q) => sectionOf(q, activeBank.pages)))
  const { done: activeDone, wrong: activeWrong, rate } = progress(activeBank)
  return (
    <div className="page-view home-view">
      <section className="home-hero">
        {lab && <WorldLines />}
        <div className="hero-copy stack">
          {lab && <LabMeter day={theme === 'steins-gate-light'} />}
          <h1>
            <MarkdownText text={activeBank.name} />
          </h1>
          <p className="hero-meta">
            共 {activeBank.questions.length} 题 · {activeSections.length} 章 · 已答 {activeDone} 题
            {activeDone > 0 ? `（正确率 ${rate}）` : ''}
          </p>
          <div className="row hero-actions">
            <button className="solid hero-light" onClick={() => onOpenSetup(activeBank)}>
              <Play size={17} />
              跨章节综合练习
            </button>
            {activeBank.run && (
              <button className="outline hero-ghost" onClick={onContinuePractice}>
                <BookOpen size={17} />
                继续当前题目
              </button>
            )}
            <button className="outline hero-ghost" onClick={onOpenBanks}>
              返回首页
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
            const { total, done: secDone, wrong: secWrong, rate } = progress(activeBank, sec)
            const pose = secWrong
              ? 'hint'
              : secDone === total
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
                onClick={() => onPracticeSection(activeBank, sec)}
              >
                <span className="ch-no">{String(idx + 1).padStart(2, '0')}</span>
                <div className="chapter-body">
                  <strong>
                    <MarkdownText text={sec} copy={false} />
                  </strong>
                  {lab && (
                    <span className="lab-index">
                      LOG {String(idx + 1).padStart(2, '0')}　/　
                      {secDone === total ? '已完成' : secDone ? '复习中' : '未开始'}
                    </span>
                  )}
                  <div className="chapter-progress">
                    <progress value={secDone} max={Math.max(1, total)} />
                    <small>
                      <span>
                        已练 {secDone}/{total} 题
                      </span>
                      <span>剩余 {total - secDone} 题</span>
                      <span>正确率 {rate}</span>
                      <span>待复习 {secWrong}</span>
                    </small>
                  </div>
                </div>
              </button>
            )
          })}
        </div>
      </section>
    </div>
  )
}
