import { ReplyCost } from '../usage/UsageView.tsx'
import type { Usage } from '../usage/usage.ts'
import { HistoryCharts } from './HistoryCharts.tsx'
import { MarkdownText } from '../../shared/MarkdownText.tsx'
import {useAiSessionValue} from '../ai/useAiRequest.ts'
import {StudyAiPanel} from '../ai/StudyAiPanel.tsx'
import { nextChapterBatch, type SessionConfig } from './session.ts'
import { useState } from 'react'
import { ChevronRight, ChevronLeft, History, RotateCcw } from 'lucide-react'
import { LabMeter, WorldLines } from '../../themes/LabMeter.tsx'
import { type Bank, type ThemeId, sectionOf, sortSections } from '../../core/quiz.ts'
import {
  day,
  duration,
  summary,
  progress,
  roundQuestionIds,
  unfinishedSessions,
  type Round,
  type ResponseRecord,
} from './progress.ts'
import { pageWindow } from './pagination.ts'

export function usePage<T>(list: T[], key: string, size = 20, initial = 0, label = '目标页码') {
  const [position, set] = useState({ key, page: initial })
  const [jump, setJump] = useState({ key: '', page: -1, draft: '' })
  const { page, pages, start } = pageWindow(list.length, position, key, size, initial)
  if (position.key !== key || position.page !== page) set({ key, page })
  const draft = jump.key === key && jump.page === page ? jump.draft : String(page + 1)
  const target = /^\d+$/.test(draft) ? Number(draft) : 0
  const valid = Number.isInteger(target) && target >= 1 && target <= pages
  const go = (p: number) => {
    set({ key, page: p })
    setJump({ key: '', page: -1, draft: '' })
  }
  const controls = pages > 1 && (
    <div className="pager">
      <button type="button" className="outline" disabled={!page} onClick={() => go(page - 1)}><ChevronLeft />上一页</button>
      <span aria-live="polite">{page + 1} / {pages}</span>
      <button type="button" className="outline" disabled={page + 1 >= pages} onClick={() => go(page + 1)}>下一页<ChevronRight /></button>
      <div className="pager-jump">
        <input type="number" inputMode="numeric" min={1} max={pages} step={1} aria-label={label}
          value={draft} aria-invalid={!valid} onChange={e => setJump({ key, page, draft: e.target.value })}
          onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); if (valid) { e.currentTarget.blur(); go(target - 1) } } }}/>
        <button type="button" className="outline" disabled={!valid} onClick={() => go(target - 1)}>跳转</button>
      </div>
    </div>
  )
  return { items: list.slice(start, start + size), controls, start }
}
const roundStatKinds: Record<string, string> = {已答:'answered',答对:'correct',答错:'wrong',待判定:'pending',正确率:'rate'}

export function Stats({ values, round = false }: { values: Record<string, string | number>; round?: boolean }) {
  return (
    <dl className={round ? "study-stats round-stats" : "study-stats"} aria-label={round ? "本轮答题统计" : undefined}>
      {Object.entries(values).map(([label, value]) => (
        <div key={label} data-stat={round ? roundStatKinds[label] : undefined}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  )
}
function sessions(banks: Bank[]) {
  return banks
    .flatMap((bank) =>
      (Array.isArray(bank.rounds) ? bank.rounds : [])
        .filter((round) => round && Array.isArray(round.items))
        .map((round) => ({ bank, round })),
    )
    .sort((a, b) => b.round.at - a.round.at)
}
function today(banks: Bank[]) {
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
    <div className="page-view home-view">
      <section className="home-hero">
        {lab && <WorldLines />}
        <div className="hero-copy stack">
          {lab && <LabMeter day={theme === 'steins-gate-light'} />}
          <h1>今日练习 {daily.count} 题</h1>
          <p className="hero-meta">
            正确率 {daily.rate}　·　用时 {duration(daily.ms)}
          </p>
          <div className="row hero-actions">
            <button className="solid hero-light" onClick={history}>
              <History />
              学习记录
            </button>
            <button className="outline hero-ghost" onClick={replay}>
              新手引导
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
                <strong><MarkdownText text={b.name} copy={false}/></strong>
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
      {page.controls}
    </div>
  )
}
export function LearningHistory({ banks, open, resume, replayRun, replayRound, ready, openSettings }: {
  banks: Bank[]
  open: (b: Bank, r: Round) => void
  resume: (b: Bank) => void
  replayRun: (b: Bank) => void
  replayRound: (b: Bank, r: Round) => void
  ready: boolean
  openSettings: () => void
}) {
  const [period, choose] = useAiSessionValue<string>('history-period','全部')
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
                  <strong>继续练习 · {bank.name} · {run.label || '未完成练习'}</strong>
                  <ChevronRight />
                  <span>
                    已答 {done}/{total} 题{pos ? ` · 当前第 ${pos} 题` : ''}{at ? ` · ${new Date(at).toLocaleString()}` : ''}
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
            {unfinishedPage.controls}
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
      {!!sum.count && <HistoryCharts key={'charts:'+period} dates={dates} period={period} start={start} sum={sum}/>}
      {!!sum.count && <StudyAiPanel key={'study-ai:'+period} scope={JSON.stringify(['history-summary',period,period==='全部'?'all':start.getTime()])} context={JSON.stringify({范围:period,统计:sum,近期作答:rows.flatMap(({bank,round})=>round.items.filter(i=>period==='全部'||i.at>=start.getTime()).map(i=>({题库:bank.name,章节:round.section,题干:i.stem,正确:i.attempt.correct,反馈:i.attempt.feedback}))).slice(0,40)})} purpose="学习总结" ready={ready} openSettings={openSettings}/>}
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
            {days.controls}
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
                      {new Date(r.at).toLocaleString()} · {new Set(r.items.map((i) => i.uid)).size}/{r.total} 题 ·{' '}
                      {summary(r.items).rate}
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
              {page.controls}
            </>
          ) : (
            <p className="muted">当前没有已结束的练习场次。</p>
          )}
        </>
      )}
    </div>
  )
}
export function RoundDetail({
  banks,usage=[],
  bank: b,
  round: r,
  retry,
  next,
  continueBatch,
  ready,openSettings,
  history,
  back,
  replay,
}: {
  banks: Bank[]
  bank: Bank
  round: Round
  usage?:Usage[]
  retry: (ids: number[]) => void
  next: (sec: string) => void
  continueBatch: (config:SessionConfig,ids:number[],used:string[])=>void
  ready:boolean
  openSettings:()=>void
  history: () => void
  back: () => void
  replay?: () => void
}) {
  const s = summary(r.items),
    p = progress(b, r.section),
    daily = today(banks)
  const chapters = sortSections(b.questions.map((q) => sectionOf(q, b.pages)))
  const idx = chapters.indexOf(r.section)
  const batch=nextChapterBatch(b,r)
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
        <Stats round values={{ 已答: distinct + '/' + r.total, 答对: s.correct, 答错: s.wrong, 待判定: s.pending, 正确率: s.rate }} />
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
          {!!batch?.ids.length && <button className="solid" onClick={()=>continueBatch(batch.config,batch.ids,batch.used)}>继续本章下一批（{batch.ids.length} 题）</button>}
          {!!wrong.length && (
            <button className={batch?.ids.length?'outline':'solid'} onClick={() => retry(wrong)}>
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
      <StudyAiPanel key={r.id} scope={JSON.stringify(["round-summary",b.usageId??b.id,r.id])} context={JSON.stringify({题库:b.name,章节:r.section,本轮:s,本章:p,本轮作答:r.items.slice(0,50).map(i=>({题干:i.stem,正确:i.attempt.correct,反馈:i.attempt.feedback}))})} purpose="学习总结" ready={ready} openSettings={openSettings} bankId={b.usageId??b.id}/>
      <h2>本轮详情</h2>
      {page.items.map((i, n) => (
        <article className="card stack" key={n}>
          <small>
            {new Date(i.at).toLocaleString()} · {duration(i.ms)}
          </small>
          <strong>
            {page.start + n + 1}. <MarkdownText text={i.stem}/>
          </strong>
          <p className={i.attempt.correct===null ? 'muted' : i.attempt.correct ? 'good' : 'bad'}>
            {i.attempt.correct===null ? '待判定' : i.attempt.correct ? '正确' : '错误'} · 你的答案　<MarkdownText text={i.attempt.values.join('\n')}/>
          </p>
          {i.attempt.feedback && <p><MarkdownText text={i.attempt.feedback}/></p>}
          {i.attempt.usageId&&<ReplyCost label="本次判题" row={usage.find(r=>r.id===i.attempt.usageId)}/>}
        </article>
      ))}
      {page.controls}
    </div>
  )
}
