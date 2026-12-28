import type { Bank, Question } from '../type/quiz.ts'
import type { Data } from '../type/data.ts'
import type { KeyProps } from '../type/settings.ts'
import type { Practice } from '../type/practice.ts'
import type { ReactNode } from 'react'
import {
  ChevronDown,
  ArrowLeft,
  Layers,
  Minimize,
  Expand,
  LayoutGrid,
  Languages,
  Bookmark,
  Sparkles,
  ArrowRight,
  CornerDownLeft,
  ArrowUpRight,
} from 'lucide-react'
import { sectionOf } from '../core/sections.ts'
import { types } from '../core/defaults.ts'
import { QuestionReimport } from '../components/practice/QuestionReimport.tsx'
import { StudyScope } from '../components/reading/Annotations.tsx'
import { AnswerFields } from '../components/practice/AnswerFields.tsx'
import { AnswerControls } from '../components/practice/AnswerControls.tsx'
import { AnswerFeedback } from '../components/practice/AnswerFeedback.tsx'
import { ReplyCost, RequestCost } from '../components/usage/RequestCost.tsx'
import { accountOf } from '../features/usage/usage.ts'
import { Tutor } from '../components/practice/Tutor.tsx'
import { Books } from '../components/themes/Artwork.tsx'

type PracticeProps = {
  bank: Bank
  data: Data
  keys: KeyProps
  practice: Practice
  sheet: ReactNode
  onSetup: () => void
  onManage: () => void
  onChapters: () => void
  onMaterials: (section: string) => void
  onSource: (q: Question, includeAnswer: boolean) => void
  onSheet: () => void
  onInstant: (enabled: boolean) => void
  lookupSelection: (text: string) => void
  onSettings: () => void
}

export function PracticeView({
  bank,
  data,
  keys,
  practice,
  sheet,
  onSetup,
  onManage,
  onChapters,
  onMaterials,
  onSource,
  onSheet,
  onInstant,
  lookupSelection,
  onSettings,
}: PracticeProps) {
  const {
    current,
    actions,
    focus,
    setFocus,
    tutorWrap,
    tutorInput,
    tutorOpen,
    setTutorOpen,
    card,
    busy,
    selfCheck,
    error,
  } = practice
  const { q, index, entry, pos, allowed, done, answered, options, short, missing, activeScope } = current
  const { jumpToTutor, change, choose, redo, submit } = actions
  if (!q) return null
  const showExplanation = answered || selfCheck
  const showSource = () => onSource(q, showExplanation)
  const { pages } = bank
  const usage = data.usage ?? []
  const source = q && pages.find((p) => q.source.refs.includes(p.id))
  const isOriginal = q?.source.kind === 'original'

  return (
    <>
      <div className="heading between">
        <h1>
          <button onClick={onChapters}>
            {bank.name}
            <ChevronDown />
          </button>
          {bank.id === 'sample' && <small>示例</small>}
        </h1>
        <div className="row heading-tools">
          <button className="outline compact-btn" onClick={onSetup}>
            <ArrowLeft size={15} />
            返回设置
          </button>
          <button data-pose="books" className="outline compact-btn desktop" onClick={onManage}>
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
          <button className="link" onClick={onChapters}>
            章节列表
          </button>
          <button className="link" onClick={() => onMaterials(sectionOf(q, bank.pages))}>
            本章资料
          </button>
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
                <span className="section-tag" title={sectionOf(q, bank.pages)}>
                  {sectionOf(q, bank.pages)}
                </span>
                <span className="type">{types[q.type]}</span>
                <button
                  className={isOriginal ? 'origin' : 'origin derived'}
                  aria-label="查看题目出处"
                  onClick={showSource}
                >
                  {isOriginal ? (
                    '课件原题'
                  ) : (
                    <span>
                      非原题<span className="desktop-detail"> · 依据资料新编</span>
                    </span>
                  )}
                </button>
                <button className="sheet-toggle mobile" disabled={busy} onClick={onSheet}>
                  <LayoutGrid />
                  答题卡
                </button>
              </div>
            </div>
            <div className="question-progress">
              <progress value={done} max={Math.max(allowed.length, 1)} aria-label="本轮答题进度" />
              <small>
                已答 {done}/{allowed.length}
              </small>
            </div>
            <div className="question-tools row">
              {(q.type === 'single_choice' || q.type === 'true_false') && (
                <label className="row instant-switch">
                  <input
                    type="checkbox"
                    checked={data.instant !== false}
                    aria-label="点选后立即判题"
                    onChange={(e) => onInstant(e.target.checked)}
                  />
                  即时判题
                </label>
              )}
              <div className="row tools">
                <button
                  className="link lookup"
                  aria-label="查单词"
                  title="查单词"
                  onPointerDown={(e) => e.preventDefault()}
                  onClick={() => lookupSelection(document.getSelection()?.toString() ?? '')}
                >
                  <Languages />
                  查词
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
            <QuestionReimport
              key={'reimport:' + bank.id + ':' + index}
              bank={bank}
              q={q}
              index={index}
              uid={entry.uid}
              ready={keys.ready}
              usage={usage}
              disabled={busy}
              onReplace={actions.replaceQuestion}
              onSettings={onSettings}
            />
            <StudyScope
              key={bank.id + ':' + index}
              items={entry.annotations}
              onSave={(annotations) => change({ annotations })}
              onLookup={lookupSelection}
            >
              <AnswerFields
                q={q}
                current={current}
                choose={choose}
                change={change}
                busy={busy}
                selfCheck={selfCheck}
              />
              <AnswerControls practice={practice} />
              {error && <p role="alert">{error}</p>}

              {showExplanation && (
                <AnswerFeedback
                  bank={bank}
                  q={q}
                  current={current}
                  onSource={showSource}
                  redo={redo}
                  submit={submit}
                  ready={keys.ready}
                  usage={usage}
                  onSaveExplanation={actions.saveExplanation}
                  onSettings={onSettings}
                />
              )}
              {entry.result?.usageId ? (
                <ReplyCost label="本次判题" row={usage.find((r) => r.id === entry.result?.usageId)} />
              ) : (short || missing) && (busy || error) ? (
                <RequestCost
                  row={usage.find(
                    (r) => r.purpose === 'AI 判题' && r.bankId === accountOf(bank) && r.question === index,
                  )}
                />
              ) : null}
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
              key={bank.id + ':' + index}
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
          <button className="source" aria-label="查看原文" onClick={showSource}>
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
  )
}
