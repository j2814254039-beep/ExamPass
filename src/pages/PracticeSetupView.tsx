import {
  DEFAULT_SESSION_CONFIG,
  filterPool,
  pickSessionIds,
  ORDER_LABELS,
  REPEAT_LABELS,
} from '../features/practice/session.ts'
import type { Bank, Question } from '../type/quiz.ts'
import type { SessionConfig, SessionOrder, SessionRepeat } from '../type/practice.ts'
import { useState } from 'react'
import { sortSections, sectionOf } from '../core/sections.ts'
import { types } from '../core/defaults.ts'
import { progress } from '../features/practice/progress.ts'
import { ArrowLeft, Shuffle, Play } from 'lucide-react'
import { MarkdownText } from '../components/common/MarkdownText.tsx'
import { Stats } from '../components/practice/Stats.tsx'
import { StudyAiPanel } from '../components/ai/StudyAiPanel.tsx'

const COUNT_OPTIONS: { value: number | 'all'; label: string }[] = [
  { value: 1, label: '1 题' },
  { value: 5, label: '5 题（快速热身）' },
  { value: 20, label: '20 题（推荐）' },
  { value: 50, label: '50 题' },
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
  instant,
  toggle,
  onRead,
  ready,
  openSettings,
}: {
  bank: Bank
  initialConfig?: SessionConfig
  activeSessionSummary?: string
  onResume?: () => void
  onOpenManage: () => void
  onOpenBanks: () => void
  instant: boolean
  toggle: (v: boolean) => void
  ready: boolean
  openSettings: () => void
  onRead: (config: SessionConfig) => void
  onStart: (config: SessionConfig, ids: number[]) => void
}) {
  const [config, setConfig] = useState<SessionConfig>(initialConfig)
  const [customCount, setCustomCount] = useState(
    () => !COUNT_OPTIONS.some((o) => o.value === initialConfig.count),
  )
  const [countDraft, setCountDraft] = useState(
    typeof initialConfig.count === 'number' ? String(initialConfig.count) : '20',
  )
  const quantityValid =
    !customCount ||
    (/^\d+$/.test(countDraft) &&
      Number.isSafeInteger(Number(countDraft)) &&
      Number(countDraft) > 0 &&
      Number(countDraft) <= 1000000)

  const sections = sortSections(bank.questions.map((q) => sectionOf(q, bank.pages)))
  const availableTypes = (Object.keys(types) as Question['type'][]).filter((t) =>
    bank.questions.some((q) => q.type === t),
  )

  const pool = filterPool(bank, config)
  const targetCount = !quantityValid
    ? 0
    : config.count === 'all'
      ? pool.length
      : Math.min(config.count, pool.length)
  const p = progress(bank, config.section)
  const fresh = Math.min(targetCount, filterPool(bank, { ...config, repeat: 'unseen' }).length)
  const note = bank.notes?.find((n) => n.section === config.section)
  function launch(config: SessionConfig) {
    if (!quantityValid) return
    const ids = pickSessionIds(bank, config)
    if (ids.length) onStart(config, ids)
  }
  return (
    <div className="page-view practice-setup-view">
      <div className="between">
        <button className="outline" onClick={onOpenBanks}>
          <ArrowLeft />
          章节列表
        </button>
        <button className="link" onClick={onOpenManage}>
          管理本题库
        </button>
      </div>
      <div>
        <small>{bank.name}</small>
        <h1>
          <MarkdownText text={config.section === 'all' ? '跨章节综合练习' : config.section} />
        </h1>
      </div>
      <Stats values={{ 已练: p.done + '/' + p.total, 未做新题: p.left, 正确率: p.rate, 待复习: p.wrong }} />
      {config.section !== 'all' && (
        <div className="stack">
          {note && (
            <details className="card">
              <summary>本章总结</summary>
              <MarkdownText text={note.summary} />
            </details>
          )}
          <StudyAiPanel
            key={bank.id + ':' + config.section}
            scope={JSON.stringify(['chapter-summary', bank.usageId ?? bank.id, config.section])}
            context={JSON.stringify({
              题库: bank.name,
              章节: config.section,
              进度: p,
              最近作答: (bank.rounds ?? [])
                .filter((r) => r.section === config.section)
                .flatMap((r) => r.items)
                .slice(0, 40)
                .map((i) => ({ 题干: i.stem, 正确: i.attempt.correct, 反馈: i.attempt.feedback })),
            })}
            purpose="学习总结"
            ready={ready}
            openSettings={openSettings}
            bankId={bank.usageId ?? bank.id}
          />
          <button className="link" onClick={() => onRead(config)}>
            查看本章资料
            <ArrowLeft style={{ transform: 'rotate(180deg)' }} />
          </button>
        </div>
      )}
      {activeSessionSummary && (
        <button className="outline resume-session" onClick={onResume}>
          <span>继续当前答题 · {activeSessionSummary}</span>
        </button>
      )}
      <section className="card stack">
        <h3>
          <Shuffle size={18} />
          本轮练习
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
              value={customCount ? 'custom' : String(config.count)}
              onChange={(e) => {
                const value = e.target.value
                if (value === 'custom') {
                  const next = config.count === 'all' ? 20 : config.count
                  setCustomCount(true)
                  setCountDraft(String(next))
                  setConfig({ ...config, count: next })
                } else {
                  setCustomCount(false)
                  setConfig({ ...config, count: value === 'all' ? 'all' : Number(value) })
                }
              }}
            >
              {COUNT_OPTIONS.map((o) => (
                <option key={String(o.value)} value={String(o.value)}>
                  {o.label}
                </option>
              ))}
              <option value="custom">自定义题数</option>
            </select>
            {customCount && (
              <div className="stack custom-practice-count">
                <input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={1000000}
                  step={1}
                  aria-label="自定义题数"
                  aria-invalid={!quantityValid}
                  value={countDraft}
                  placeholder="输入正整数"
                  onChange={(e) => {
                    const value = e.target.value
                    setCountDraft(value)
                    if (
                      /^\d+$/.test(value) &&
                      Number.isSafeInteger(Number(value)) &&
                      Number(value) > 0 &&
                      Number(value) <= 1000000
                    )
                      setConfig({ ...config, count: Number(value) })
                  }}
                />
                <small>
                  {quantityValid
                    ? '题目不足时只抽取符合条件的题，不重复补足。'
                    : '请输入 1～1000000 之间的整数。'}
                </small>
              </div>
            )}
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
            选题范围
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

        <label className="row">
          <input type="checkbox" checked={instant} onChange={(e) => toggle(e.target.checked)} />
          单选题和判断题点选后立即判题
        </label>
        <div className="between setup-foot">
          <div className="stack" style={{ gap: 2 }}>
            <span>
              符合条件共 <b>{pool.length}</b> 题，本次抽取 <b>{targetCount}</b> 题
            </span>
            <small>
              {!quantityValid
                ? '请先填写有效的自定义题数。'
                : pool.length === 0
                  ? '当前筛选下没有可选题目，可将「已做题目过滤」切换为「允许所有题（含已做对）」。'
                  : config.repeat === 'all' || config.repeat === 'wrong_only'
                    ? '开始本轮时将重置抽中题目的当前作答状态以便重刷（历史记录与错题标记会保留）。'
                    : `新题 ${fresh} 道，补充错题 ${targetCount - fresh} 道。`}
            </small>
          </div>
          <button
            data-pose="go"
            type="button"
            className="solid"
            disabled={!quantityValid || targetCount === 0}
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
