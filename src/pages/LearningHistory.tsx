import { Pagination } from '../components/common/Pagination.tsx'
import type { Bank } from '../type/quiz.ts'
import type { Round, ResponseRecord } from '../type/practice.ts'
import { useAiSessionValue } from '../hooks/useAiRequest.ts'
import {
  unfinishedSessions,
  day,
  summary,
  duration,
  roundQuestionIds,
} from '../features/practice/progress.ts'
import { usePage } from '../hooks/usePage.ts'
import { sessions } from '../components/practice/Dashboard.tsx'
import { ChevronRight, RotateCcw } from 'lucide-react'
import { Stats } from '../components/practice/Stats.tsx'
import { HistoryCharts } from '../components/practice/HistoryCharts.tsx'
import { StudyAiPanel } from '../components/ai/StudyAiPanel.tsx'

export function LearningHistory({
  banks,
  open,
  resume,
  replayRun,
  replayRound,
  ready,
  openSettings,
}: {
  banks: Bank[]
  open: (b: Bank, r: Round) => void
  resume: (b: Bank) => void
  replayRun: (b: Bank) => void
  replayRound: (b: Bank, r: Round) => void
  ready: boolean
  openSettings: () => void
}) {
  const [period, choose] = useAiSessionValue<string>('history-period', '全部')
  const unfinished = unfinishedSessions(banks)
  const unfinishedPage = usePage(unfinished, 'unfinished', 20, 0, '未完成场次目标页码')
  const activeIds = new Set(unfinished.map(({ bank, run }) => bank.id + ':' + run.id))
  const start = new Date()
  start.setHours(0, 0, 0, 0)
  if (period === '本周') start.setDate(start.getDate() - ((start.getDay() + 6) % 7))
  if (period === '本月') start.setDate(1)
  const dates = new Map<string, ResponseRecord[]>()
  const rows = sessions(banks).filter(({ round }) => {
    const matches = round.items.filter((i) => period === '全部' || i.at >= start.getTime())
    for (const i of matches) {
      const d = day(i.at)
      if (!dates.has(d)) dates.set(d, [])
      dates.get(d)!.push(i)
    }
    return matches.length > 0
  })
  const listedRows = rows.filter(({ bank, round }) => !activeIds.has(bank.id + ':' + round.id))
  const sum = summary([...dates.values()].flat())
  const page = usePage(listedRows, 'rounds:' + period, 20, 0, '练习场次目标页码')
  const days = usePage([...dates.keys()].sort().reverse(), period, 7)
  return (
    <div className="page-view">
      <h1>学习记录</h1>
      <section className="stack unfinished-sessions" aria-label="未完成场次">
        <div className="between">
          <h2>未完成场次</h2>
          <small>{unfinished.length} 场</small>
        </div>
        {unfinished.length ? (
          <div className="session-list">
            {unfinishedPage.items.map(({ bank, run, done, total, pos, at }) => (
              <article className="card session-row" key={bank.id + ':' + run.id}>
                <button type="button" className="session-main" onClick={() => resume(bank)}>
                  <strong>
                    继续练习 · {bank.name} · {run.label || '未完成练习'}
                  </strong>
                  <ChevronRight />
                  <span>
                    已答 {done}/{total} 题{pos ? ` · 当前第 ${pos} 题` : ''}
                    {at ? ` · ${new Date(at).toLocaleString()}` : ''}
                  </span>
                  <progress value={done} max={Math.max(total, 1)} aria-label={`${bank.name} 未完成进度`} />
                </button>
                <div className="session-actions">
                  <button type="button" className="outline" onClick={() => replayRun(bank)}>
                    <RotateCcw size={15} />
                    重刷当前场次
                  </button>
                </div>
              </article>
            ))}
            <Pagination control={unfinishedPage.control} />
          </div>
        ) : (
          <p className="muted">暂无未完成场次。</p>
        )}
      </section>
      <div className="row study-actions">
        {['今日', '本周', '本月', '全部'].map((p) => (
          <button
            key={p}
            className={period === p ? 'solid' : 'outline'}
            aria-pressed={period === p}
            onClick={() => choose(p)}
          >
            {p}
          </button>
        ))}
      </div>
      <Stats values={{ 刷题量: sum.count, 答对: sum.correct, 正确率: sum.rate, 用时: duration(sum.ms) }} />
      {!!sum.count && (
        <HistoryCharts key={'charts:' + period} dates={dates} period={period} start={start} sum={sum} />
      )}
      {!!sum.count && (
        <StudyAiPanel
          key={'study-ai:' + period}
          scope={JSON.stringify(['history-summary', period, period === '全部' ? 'all' : start.getTime()])}
          context={JSON.stringify({
            范围: period,
            统计: sum,
            近期作答: rows
              .flatMap(({ bank, round }) =>
                round.items
                  .filter((i) => period === '全部' || i.at >= start.getTime())
                  .map((i) => ({
                    题库: bank.name,
                    章节: round.section,
                    题干: i.stem,
                    正确: i.attempt.correct,
                    反馈: i.attempt.feedback,
                  })),
              )
              .slice(0, 40),
          })}
          purpose="学习总结"
          ready={ready}
          openSettings={openSettings}
        />
      )}
      {!sum.count ? (
        <p>这段时间还没有答题记录。旧版没有时间的答题只计入题库进度。</p>
      ) : (
        <>
          <section className="card stack">
            <h2>每日练习</h2>
            {days.items.map((d) => {
              const s = summary(dates.get(d)!)
              return (
                <div key={d}>
                  <div className="between">
                    <strong>{d}</strong>
                    <span>
                      {s.count} 题 · {s.rate} · {duration(s.ms)}
                    </span>
                  </div>
                  <progress aria-label={d + ' 正确率'} value={s.correct} max={s.count} />
                </div>
              )
            })}
            <Pagination control={days.control} />
          </section>
          {listedRows.length ? (
            <>
              <h2>练习场次</h2>
              {page.items.map(({ bank: b, round: r }) => (
                <article key={b.id + ':' + r.id} className="card session-row session-history">
                  <button type="button" className="session-main bank-link" onClick={() => open(b, r)}>
                    <strong>
                      {b.name} · {r.label}
                    </strong>
                    <ChevronRight />
                    <span>
                      {new Date(r.at).toLocaleString()} · {new Set(r.items.map((i) => i.uid)).size}/{r.total}{' '}
                      题 · {summary(r.items).rate}
                    </span>
                  </button>
                  {roundQuestionIds(b, r).length > 0 && (
                    <div className="session-actions">
                      <button type="button" className="outline" onClick={() => replayRound(b, r)}>
                        <RotateCcw size={15} />
                        重刷当前场次
                      </button>
                    </div>
                  )}
                </article>
              ))}
              <Pagination control={page.control} />
            </>
          ) : (
            <p className="muted">当前没有已结束的练习场次。</p>
          )}
        </>
      )}
    </div>
  )
}
