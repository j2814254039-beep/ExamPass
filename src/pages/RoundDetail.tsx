import { Pagination } from '../components/common/Pagination.tsx'
import type { Bank } from '../type/quiz.ts'
import type { Round, SessionConfig } from '../type/practice.ts'
import type { Usage } from '../type/usage.ts'
import { summary, progress, roundQuestionIds, duration } from '../features/practice/progress.ts'
import { today } from '../components/practice/Dashboard.tsx'
import { sortSections, sectionOf } from '../core/sections.ts'
import { nextChapterBatch } from '../features/practice/session.ts'
import { usePage } from '../hooks/usePage.ts'
import { Stats } from '../components/practice/Stats.tsx'
import { RotateCcw } from 'lucide-react'
import { StudyAiPanel } from '../components/ai/StudyAiPanel.tsx'
import { MarkdownText } from '../components/common/MarkdownText.tsx'
import { ReplyCost } from '../components/usage/RequestCost.tsx'

export function RoundDetail({
  banks,
  usage = [],
  bank: b,
  round: r,
  retry,
  next,
  continueBatch,
  ready,
  openSettings,
  history,
  back,
  replay,
}: {
  banks: Bank[]
  bank: Bank
  round: Round
  usage?: Usage[]
  retry: (ids: number[]) => void
  next: (sec: string) => void
  continueBatch: (config: SessionConfig, ids: number[], used: string[]) => void
  ready: boolean
  openSettings: () => void
  history: () => void
  back: () => void
  replay?: () => void
}) {
  const s = summary(r.items),
    p = progress(b, r.section),
    daily = today(banks)
  const chapters = sortSections(b.questions.map((q) => sectionOf(q, b.pages)))
  const idx = chapters.indexOf(r.section)
  const batch = nextChapterBatch(b, r)
  const canReplay = roundQuestionIds(b, r).length > 0
  const byUid = new Map(Object.entries(b.entries).map(([i, e]) => [e.uid, Number(i)]))
  const wrong = [
    ...new Set(
      r.items
        .filter((i) => i.attempt.correct === false)
        .map((i) => byUid.get(i.uid))
        .filter((i): i is number => i !== undefined),
    ),
  ]
  const page = usePage(r.items, r.id)
  const distinct = new Set(r.items.map((i) => i.uid)).size
  return (
    <div className="page-view round-result-view">
      <section className="card stack">
        <h1 data-pose="cheer">{r.ended ? '恭喜，完成本轮练习！' : '本轮练习记录'}</h1>
        <p>
          {b.name} · {r.label}
        </p>
        <Stats
          round
          values={{
            已答: distinct + '/' + r.total,
            答对: s.correct,
            答错: s.wrong,
            待判定: s.pending,
            正确率: s.rate,
          }}
        />
        <div>
          {s.count !== distinct && <>共提交 {s.count} 次 · </>}总用时 {duration(s.ms)}　·　平均每题{' '}
          {duration(s.ms / s.count)}
        </div>
        <div>
          {r.section === 'all' ? '全库' : '本章'}累计已练 {p.done}/{p.total} · 正确率 {p.rate}
        </div>
        <div>
          今日已练 {daily.count} 题 · 正确率 {daily.rate}
        </div>
        <div className="row study-actions round-result-actions">
          {!!batch?.ids.length && (
            <button className="solid" onClick={() => continueBatch(batch.config, batch.ids, batch.used)}>
              继续本章下一批（{batch.ids.length} 题）
            </button>
          )}
          {!!wrong.length && (
            <button className={batch?.ids.length ? 'outline' : 'solid'} onClick={() => retry(wrong)}>
              重练本轮错题（{wrong.length}）
            </button>
          )}
          {idx >= 0 && chapters[idx + 1] && (
            <button className="outline" onClick={() => next(chapters[idx + 1])}>
              下一章
            </button>
          )}
          {replay && canReplay && (
            <button className="outline" onClick={replay}>
              <RotateCcw size={15} />
              重刷当前场次
            </button>
          )}
          <button className="outline" onClick={back}>
            章节列表
          </button>
          <button className="outline" onClick={history}>
            学习记录
          </button>
        </div>
      </section>
      <StudyAiPanel
        key={r.id}
        scope={JSON.stringify(['round-summary', b.usageId ?? b.id, r.id])}
        context={JSON.stringify({
          题库: b.name,
          章节: r.section,
          本轮: s,
          本章: p,
          本轮作答: r.items
            .slice(0, 50)
            .map((i) => ({ 题干: i.stem, 正确: i.attempt.correct, 反馈: i.attempt.feedback })),
        })}
        purpose="学习总结"
        ready={ready}
        openSettings={openSettings}
        bankId={b.usageId ?? b.id}
      />
      <h2>本轮详情</h2>
      {page.items.map((i, n) => (
        <article className="card stack" key={n}>
          <small>
            {new Date(i.at).toLocaleString()} · {duration(i.ms)}
          </small>
          <strong>
            {page.start + n + 1}. <MarkdownText text={i.stem} />
          </strong>
          <p className={i.attempt.correct === null ? 'muted' : i.attempt.correct ? 'good' : 'bad'}>
            {i.attempt.correct === null ? '待判定' : i.attempt.correct ? '正确' : '错误'} · 你的答案　
            <MarkdownText text={i.attempt.values.join('\n')} />
          </p>
          {i.attempt.feedback && (
            <p>
              <MarkdownText text={i.attempt.feedback} />
            </p>
          )}
          {i.attempt.usageId && (
            <ReplyCost label="本次判题" row={usage.find((r) => r.id === i.attempt.usageId)} />
          )}
        </article>
      ))}
      <Pagination control={page.control} />
    </div>
  )
}
