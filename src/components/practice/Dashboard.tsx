import { Pagination } from '../common/Pagination.tsx'
import type { Bank } from '../../type/quiz.ts'
import { day, summary, progress, duration } from '../../features/practice/progress.ts'
import type { ThemeId } from '../../type/settings.ts'
import { usePage } from '../../hooks/usePage.ts'
import { WorldLines, LabMeter } from '../themes/LabMeter.tsx'
import { StudyIllustration } from '../home/StudyIllustration.tsx'
import { History, ChevronRight, BookOpen, GraduationCap } from 'lucide-react'
import { Stats } from './Stats.tsx'
import { MarkdownText } from '../common/MarkdownText.tsx'
import { sectionOf } from '../../core/sections.ts'

export function sessions(banks: Bank[]) {
  return banks
    .flatMap((bank) =>
      (Array.isArray(bank.rounds) ? bank.rounds : [])
        .filter((round) => round && Array.isArray(round.items))
        .map((round) => ({ bank, round })),
    )
    .sort((a, b) => b.round.at - a.round.at)
}

export function today(banks: Bank[]) {
  const now = day(Date.now())
  return summary(sessions(banks).flatMap((x) => x.round.items.filter((i) => day(i.at) === now)))
}

export function Dashboard({
  banks,
  theme,
  open,
  resume,
  history,
  replay,
  restore,
  actions,
}: {
  actions: (b: Bank) => React.ReactNode
  banks: Bank[]
  theme: ThemeId
  open: (b: Bank) => void
  resume: (b: Bank) => void
  history: () => void
  replay: () => void
  restore: () => void
}) {
  const lab = theme === 'steins-gate' || theme === 'steins-gate-light'
  const daily = today(banks)
  const totals = banks.map((b) => progress(b))
  const page = usePage(banks, 'banks')
  return (
    <div className="page-view home-view dashboard-view">
      <section className="home-hero">
        {lab && <WorldLines />}
        {theme.startsWith('minimal') && <StudyIllustration />}
        <div className="hero-copy stack">
          {lab && <LabMeter day={theme === 'steins-gate-light'} />}
          <h1>今日练习 <b>{daily.count}</b> 题</h1>
          <p className="hero-meta">
            正确率 {daily.rate}　·　用时 {duration(daily.ms)}
          </p>
          <div className="row hero-actions">
            <button className="solid hero-light" onClick={history}>
              <History />
              学习记录
            </button>
            <button className="outline hero-ghost" onClick={replay}>
              <GraduationCap size={17} aria-hidden="true" />新手引导
            </button>
          </div>
        </div>
      </section>
      <Stats
        values={{
          题库: banks.length,
          总题数: totals.reduce((n, x) => n + x.total, 0),
          累计已练: totals.reduce((n, x) => n + x.done, 0),
          待复习: totals.reduce((n, x) => n + x.wrong, 0),
        }}
      />
      <div className="between">
        <h2>我的题库</h2>
        {!banks.some((b) => b.id === 'sample') && (
          <button className="link" onClick={restore}>
            恢复示例题库
          </button>
        )}
      </div>
      <div className="chapter-grid">
        {page.items.map((b, i) => {
          const p = totals[page.start + i]
          return (
            <article key={b.id} className="card study-bank">
              <button className="bank-link" onClick={() => open(b)}>
                <strong><BookOpen size={20} aria-hidden="true" /><MarkdownText text={b.name} copy={false}/></strong>
                <ChevronRight />
                <span>
                  {new Set(b.questions.map((q) => sectionOf(q, b.pages))).size} 章 · 已练 {p.done}/{p.total}{' '}
                  题
                </span>
                <progress value={p.done} max={p.total || 1} />
                <small>
                  正确率 {p.rate}　·　待复习 {p.wrong} 题
                </small>
              </button>
              {b.run && (
                <button className="outline" onClick={() => resume(b)}>
                  继续当前答题
                </button>
              )}
              {actions(b)}
            </article>
          )
        })}
      </div>
      <Pagination control={page.control}/>
    </div>
  )
}
