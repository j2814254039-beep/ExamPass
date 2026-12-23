import { useState } from 'react'
import { ArrowLeft, Play, Shuffle, SlidersHorizontal, Sparkles } from 'lucide-react'
import { sectionOf, sortSections, types, type Bank, type Question } from './quiz.ts'
import {
  DEFAULT_SESSION_CONFIG,
  ORDER_LABELS,
  REPEAT_LABELS,
  filterPool,
  pickSessionIds,
  type SessionConfig,
  type SessionOrder,
  type SessionRepeat,
} from './session.ts'

const COUNT_OPTIONS: { value: number | 'all'; label: string }[] = [
  { value: 5, label: '5 题（快速热身）' },
  { value: 10, label: '10 题' },
  { value: 20, label: '20 题（推荐）' },
  { value: 30, label: '30 题' },
  { value: 50, label: '50 题' },
  { value: 100, label: '100 题' },
  { value: 'all', label: '全部符合条件的题' },
]

export function PracticeSetupView({
  bank,
  initialConfig = DEFAULT_SESSION_CONFIG,
  activeSessionSummary,
  onResume,
  onOpenManage,
  onOpenBanks,
  onStart,
}: {
  bank: Bank
  initialConfig?: SessionConfig
  activeSessionSummary?: string
  onResume?: () => void
  onOpenManage: () => void
  onOpenBanks: () => void
  onStart: (config: SessionConfig, ids: number[], clearPreviousResults: boolean) => void
}) {
  const [config, setConfig] = useState<SessionConfig>(initialConfig)

  const sections = sortSections(bank.questions.map((q) => sectionOf(q, bank.pages)))
  const availableTypes = (Object.keys(types) as Question['type'][]).filter((t) =>
    bank.questions.some((q) => q.type === t),
  )

  const pool = filterPool(bank, config)
  const targetCount = config.count === 'all' ? pool.length : Math.min(config.count, pool.length)
  const answeredCount = Object.values(bank.entries).filter((e) => e.result).length
  const correctCount = Object.values(bank.entries).filter((e) => e.result?.correct).length
  const wrongCount = Object.values(bank.entries).filter((e) => e.wrong).length
  const unseenCount = bank.questions.filter(
    (_, i) => !bank.entries[i]?.result && !(bank.entries[i]?.history?.length || 0),
  ).length

  function launch(nextConfig: SessionConfig) {
    const ids = pickSessionIds(bank, nextConfig)
    if (!ids.length) return
    const shouldClear = nextConfig.repeat === 'all' || nextConfig.repeat === 'wrong_only'
    onStart(nextConfig, ids, shouldClear)
  }

  return (
    <div className="page-view">
      <div className="page-head between">
        <div className="row">
          <button className="outline" onClick={onOpenBanks}>
            <ArrowLeft />
            题库列表
          </button>
          <div>
            <h1 data-pose="write">开始练习 · {bank.name}</h1>
            <p className="muted">先设置本轮题量、刷法与是否跳过已做对的题，再开始答题</p>
          </div>
        </div>
        <div className="row manage-head-actions">
          {onResume && (
            <button data-pose="go" className="outline tinted" onClick={onResume}>
              <Play size={15} />
              继续当前答题
            </button>
          )}
          <button data-pose="hint" className="outline" onClick={onOpenManage}>
            <SlidersHorizontal size={16} />
            管理本题库
          </button>
        </div>
      </div>

      {activeSessionSummary && onResume && (
        <div className="scope-banner between">
          <span>
            当前已有进行中的练习：<b>{activeSessionSummary}</b>
          </span>
          <button className="solid compact-btn" onClick={onResume}>
            继续上次练习
          </button>
        </div>
      )}

      <div className="stat-grid">
        <div className="card stat">
          <span className="muted">题库总题数</span>
          <strong>{bank.questions.length}</strong>
        </div>
        <div className="card stat">
          <span className="muted">未做新题</span>
          <strong>{unseenCount}</strong>
        </div>
        <div className="card stat">
          <span className="muted">已做对</span>
          <strong className="good">{correctCount}</strong>
        </div>
        <div className="card stat">
          <span className="muted">待复习错题</span>
          <strong className={wrongCount ? 'bad' : ''}>{wrongCount}</strong>
        </div>
      </div>

      <section className="card stack">
        <h3>
          <Sparkles size={18} />
          快捷开刷
        </h3>
        <div className="preset-grid">
          <button
            type="button"
            className="preset-card"
            data-pose="go"
            disabled={unseenCount === 0}
            onClick={() =>
              launch({
                ...DEFAULT_SESSION_CONFIG,
                count: 20,
                order: 'balanced',
                repeat: 'unseen',
              })
            }
          >
            <strong>随机 20 道新题</strong>
            <small>跨章节均衡抽题，仅从未做过的新题中抽取（剩余 {unseenCount} 题）</small>
          </button>
          <button
            type="button"
            className="preset-card"
            data-pose="write"
            disabled={bank.questions.length - correctCount === 0}
            onClick={() =>
              launch({
                ...DEFAULT_SESSION_CONFIG,
                count: 20,
                order: 'balanced',
                repeat: 'skip_correct',
              })
            }
          >
            <strong>跳过已做对 · 20 题</strong>
            <small>专注未做题与错题，不重复刷已答对的题（可选 {bank.questions.length - correctCount} 题）</small>
          </button>
          <button
            type="button"
            className="preset-card"
            data-pose="hint"
            disabled={wrongCount === 0}
            onClick={() =>
              launch({
                ...DEFAULT_SESSION_CONFIG,
                count: 20,
                order: 'random',
                repeat: 'wrong_only',
              })
            }
          >
            <strong>错题冲刺（最多 20 题）</strong>
            <small>乱序重练本题库错题本中的题目（当前 {wrongCount} 道错题）</small>
          </button>
        </div>
      </section>

      <section className="card stack">
        <h3>
          <Shuffle size={18} />
          自定义本轮练习
        </h3>
        <div className="setup-grid">
          <label className="field">
            章节 / 知识点
            <select
              aria-label="选择练习章节"
              value={config.section}
              onChange={(e) => setConfig({ ...config, section: e.target.value })}
            >
              <option value="all">全部章节（{sections.length} 章）</option>
              {sections.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </label>

          <label className="field">
            题型范围
            <select
              aria-label="选择题型范围"
              value={config.type}
              onChange={(e) => setConfig({ ...config, type: e.target.value as 'all' | Question['type'] })}
            >
              <option value="all">混合题型</option>
              {availableTypes.map((t) => (
                <option key={t} value={t}>
                  {types[t]}
                </option>
              ))}
            </select>
          </label>

          <label className="field">
            题目来源
            <select
              aria-label="选择题目来源"
              value={config.origin}
              onChange={(e) => setConfig({ ...config, origin: e.target.value as SessionConfig['origin'] })}
            >
              <option value="all">全部题目</option>
              <option value="original">仅课件原题</option>
              <option value="derived">仅非原题 / 仿题</option>
            </select>
          </label>

          <label className="field">
            单次刷题数
            <select
              aria-label="单次刷题数"
              value={String(config.count)}
              onChange={(e) =>
                setConfig({ ...config, count: e.target.value === 'all' ? 'all' : Number(e.target.value) })
              }
            >
              {COUNT_OPTIONS.map((o) => (
                <option key={String(o.value)} value={String(o.value)}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>

          <label className="field">
            刷法 / 抽题方式
            <select
              aria-label="刷法"
              value={config.order}
              onChange={(e) => setConfig({ ...config, order: e.target.value as SessionOrder })}
            >
              {(Object.keys(ORDER_LABELS) as SessionOrder[]).map((k) => (
                <option key={k} value={k}>
                  {ORDER_LABELS[k]}
                </option>
              ))}
            </select>
          </label>

          <label className="field">
            已做题目过滤（是否允许已做对）
            <select
              aria-label="已做题目过滤"
              value={config.repeat}
              onChange={(e) => setConfig({ ...config, repeat: e.target.value as SessionRepeat })}
            >
              {(Object.keys(REPEAT_LABELS) as SessionRepeat[]).map((k) => (
                <option key={k} value={k}>
                  {REPEAT_LABELS[k]}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="between setup-foot">
          <div className="stack" style={{ gap: 2 }}>
            <span>
              符合条件共 <b>{pool.length}</b> 题，本次抽取 <b>{targetCount}</b> 题
            </span>
            <small>
              {pool.length === 0
                ? '当前筛选下没有可选题目，可将「已做题目过滤」切换为「允许所有题（含已做对）」。'
                : config.repeat === 'all' || config.repeat === 'wrong_only'
                  ? '开始本轮时将重置抽中题目的当前作答状态以便重刷（历史记录与错题标记会保留）。'
                  : `本题库累计已答 ${answeredCount} / ${bank.questions.length} 题。`}
            </small>
          </div>
          <button
            data-pose="go"
            type="button"
            className="solid"
            disabled={targetCount === 0}
            onClick={() => launch(config)}
          >
            <Play size={17} />
            开始本轮练习（{targetCount} 题）
          </button>
        </div>
      </section>
    </div>
  )
}
