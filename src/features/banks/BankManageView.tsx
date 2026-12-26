import { questionStem, questionItem } from '../../core/questionDisplay.ts'
import { ReplyCost } from '../usage/UsageView.tsx'
import type { Usage } from '../usage/usage.ts'
import { MarkdownText } from '../../shared/MarkdownText.tsx'
import { CharacterLoader } from '../../themes/Motion.tsx'
import { manualAnswer } from '../../core/quiz.ts'
import {lastAnswer} from '../practice/progress.ts'
import {usePage} from '../practice/StudyViews.tsx'
import { useState } from 'react'
import {useAiRequest} from '../ai/useAiRequest.ts'
import {aiScope} from '../ai/requestState.ts'
import {
  ArrowLeft,
  BookOpen,
  Check,
  ChevronRight,
  FileText,
  FolderTree,
  Layers,
  NotebookPen,
  Pencil,
  Play,
  RotateCcw,
  Sparkles,
  Trash2,
} from 'lucide-react'
import { organizeSections, recordStudyAggregate } from '../ai/ai.ts'
import { message } from '../../shared/Panels.tsx'
import { originSummary, sectionOf, sortSections, types, type Bank, type Entry, type Question } from '../../core/quiz.ts'

export type ManageTab = 'chapters' | 'wrong' | 'types'
export type PracticeScope = {
  bankId: string
  ids?: number[]
  section?: string
  type?: Question['type']
  origin?: 'original' | 'derived'
  onlyWrong?: boolean
  label: string
}

function removeQuestionFromBank(bank: Bank, targetIdx: number): Partial<Bank> {
  const questions = bank.questions.filter((_, i) => i !== targetIdx)
  const entries: Record<number, Entry> = {}
  Object.entries(bank.entries).forEach(([k, v]) => {
    const idx = Number(k)
    if (idx < targetIdx) entries[idx] = v
    else if (idx > targetIdx) entries[idx - 1] = v
  })
  const nextIndex = Math.max(0, Math.min(bank.index > targetIdx ? bank.index - 1 : bank.index, questions.length - 1))
  return { questions, entries, index: nextIndex,run:undefined }
}

export function BankManageView({
  bank,usage=[],
  initialTab = 'chapters',
  keyReady,
  onOpenSettings,
  onOpenSetup,
  onBack,
  onPractice,
  onViewSource,
  onUpdateBank,
  onReset,
  onDelete,
}: {
  bank: Bank
  usage?:Usage[]
  initialTab?: ManageTab
  keyReady: boolean
  onOpenSettings: () => void
  onOpenSetup: () => void
  onBack: () => void
  onPractice: (scope?: PracticeScope, startIndex?: number, clearResult?: boolean) => void
  onViewSource: (index: number) => void
  onUpdateBank: (fn: (b: Bank) => Partial<Bank>) => void
  onReset: () => void
  onDelete?: () => void
}) {
  const [tab, setTab] = useState<ManageTab>(initialTab)
  const [search, setSearch] = useState('')
  const [sectionFilter, setSectionFilter] = useState('all')
  const [typeFilter, setTypeFilter] = useState<'all' | Question['type']>('all')
  const [originFilter, setOriginFilter] = useState<'all' | 'original' | 'derived'>('all')
  const [editingBankName, setEditingBankName] = useState(false)
  const [bankNameDraft, setBankNameDraft] = useState(bank.name)
  const [renamingSection, setRenamingSection] = useState<string | null>(null)
  const [sectionDraft, setSectionDraft] = useState('')
  const orgTask=useAiRequest<{backup:Question[]|null;info:string}>(aiScope('organize-bank',bank.usageId??bank.id))
  const organizing=orgTask.state.busy
  const [orgPrompt, setOrgPrompt] = useState('')
  const [localOrgErr,setOrgErr]=useState('')
  const orgErr=localOrgErr||orgTask.state.error
  const orgBackup=orgTask.state.value?.backup
  const orgMsg=!organizing?orgTask.state.value?.info:undefined

  async function runOrganize() {
    if (organizing || bank.questions.length < 2) return
    if (!keyReady) {
      setOrgErr('请先在设置中配置 DeepSeek API Key 后再使用 AI 整理题库。')
      return
    }
    setOrgErr('')
    const snapshot = bank.questions.map((q) => ({ ...q }))
    await orgTask.run(async()=>{
      const nextSections = await organizeSections(
        bank.questions,
        bank.pages,
        bank.name,
        undefined,
        orgPrompt.trim(),
        bank.usageId ?? bank.id,
      )
      onUpdateBank((b) => b.questions===bank.questions?{
        questions: b.questions.map((q, i) => ({ ...q, section: nextSections[i] || q.section })),
      }:{})
      setSectionFilter('all')
      void recordStudyAggregate('题库整理',`重新整理了「${bank.name.slice(0,80)}」的 ${bank.questions.length} 道题，归为 ${new Set(nextSections).size} 个章节/知识点。`,bank.usageId??bank.id)
      return {backup:snapshot,info:`已按你的要求重新整理为 ${new Set(nextSections).size} 个章节/知识点。`}
    },message)
  }

  function undoOrganize() {
    if (!orgBackup) return
    onUpdateBank(b=>({questions:b.questions.map((q,i)=>orgBackup[i]?.stem===q.stem?{...q,section:orgBackup[i].section}:q)}))
    orgTask.setValue({backup:null,info:'已撤销上次 AI 整理，恢复为原来的章节分类。'})
  }

  const items = bank.questions.map((q, i) => ({
    q,
    i,
    e: bank.entries[i],
    section: sectionOf(q, bank.pages),
  }))

  const sections = sortSections(items.map((x) => x.section))
  const answered = items.filter((x) => lastAnswer(x.e))
  const correctCount = answered.filter((x) => lastAnswer(x.e)?.correct).length
  const wrongItems = items.filter((x) => x.e?.wrong)
  const gradedCount = answered.filter(x=>lastAnswer(x.e)?.correct !== null).length
  const rate = gradedCount ? Math.round((correctCount / gradedCount) * 100) : 0

  const matchFilters = (x: (typeof items)[number]) =>
    (sectionFilter === 'all' || x.section === sectionFilter) &&
    (typeFilter === 'all' || x.q.type === typeFilter) &&
    (originFilter === 'all' || x.q.source.kind === originFilter) &&
    (!search.trim() ||
      x.q.stem.toLowerCase().includes(search.trim().toLowerCase()) ||
      x.section.toLowerCase().includes(search.trim().toLowerCase()))

  const filteredItems = items.filter(matchFilters)
  const filteredWrong = wrongItems.filter(matchFilters)

  const pager=usePage(tab==='wrong'?filteredWrong:filteredItems,JSON.stringify([tab,sectionFilter,typeFilter,originFilter,search]))
  const grouped = new Map<string, typeof filteredItems>()
  for (const sec of sections) {
    const list = pager.items.filter((x) => x.section === sec)
    if (list.length) grouped.set(sec, list)
  }

  const typeStats = (Object.keys(types) as Question['type'][])
    .map((key) => {
      const list = items.filter((x) => x.q.type === key)
      return {
        key,
        label: types[key],
        count: list.length,
        done: list.filter((x) => lastAnswer(x.e)).length,
        wrong: list.filter((x) => x.e?.wrong).length,
      }
    })
    .filter((s) => s.count > 0)

  function saveBankName() {
    const trimmed = bankNameDraft.trim()
    if (trimmed && trimmed !== bank.name) onUpdateBank(() => ({ name: trimmed }))
    setEditingBankName(false)
  }

  function renameSection(oldName: string) {
    const next = sectionDraft.trim()
    if (next && next !== oldName) {
      onUpdateBank((b) => ({
        questions: b.questions.map((q) =>
          sectionOf(q, b.pages) === oldName ? { ...q, section: next } : q,
        ),
      }))
      if (sectionFilter === oldName) setSectionFilter(next)
    }
    setRenamingSection(null)
  }

  function changeQuestionSection(idx: number, nextSection: string) {
    const trimmed = nextSection.trim()
    if (!trimmed) return
    onUpdateBank((b) => ({
      questions: b.questions.map((q, i) => (i === idx ? { ...q, section: trimmed } : q)),
    }))
  }

  function startFilteredPractice() {
    if (!filteredItems.length) return
    const parts = [
      sectionFilter !== 'all' ? sectionFilter : '',
      typeFilter !== 'all' ? types[typeFilter] : '',
      originFilter === 'original' ? '仅原题' : originFilter === 'derived' ? '仅非原题' : '',
    ].filter(Boolean)
    const scope:PracticeScope={bankId:bank.id,ids:filteredItems.map(x=>x.i),section:sectionFilter,label:parts.join(' · ')||'筛选结果'}
    onPractice(scope, filteredItems[0].i)
  }

  return (
    <div className="page-view">
      <div className="page-head between">
        <div className="row">
          <button className="outline" onClick={onBack}>
            <ArrowLeft />
            章节列表
          </button>
          <div>
            {editingBankName ? (
              <form
                className="row"
                onSubmit={(e) => {
                  e.preventDefault()
                  saveBankName()
                }}
              >
                <input
                  aria-label="修改题库名称"
                  value={bankNameDraft}
                  maxLength={80}
                  autoFocus
                  onChange={(e) => setBankNameDraft(e.target.value)}
                />
                <button className="solid" type="submit">
                  <Check size={16} />
                  保存
                </button>
              </form>
            ) : (
              <div className="row">
                <h1 data-pose={tab === 'wrong' ? 'write' : 'books'}><MarkdownText text={bank.name}/></h1>
                {bank.id !== 'sample' && (
                  <button
                    className="icon"
                    aria-label="重命名题库"
                    title="重命名题库"
                    onClick={() => {
                      setBankNameDraft(bank.name)
                      setEditingBankName(true)
                    }}
                  >
                    <Pencil size={17} />
                  </button>
                )}
              </div>
            )}
            <p className="muted">
              {bank.questions.length} 题 · {sections.length} 章 · 已答 {answered.length}
              {answered.length ? `（正确率 ${rate}%）` : ''} · 错题 {wrongItems.length}
            </p>
          </div>
        </div>
        <div className="row manage-head-actions">
          <button className="outline" onClick={onReset}>
            <RotateCcw size={16} />
            重置进度
          </button>
          {onDelete && (
            <button className="outline danger-outline" onClick={onDelete}>
              <Trash2 size={16} />
              删除题库
            </button>
          )}
          <button data-pose="go" className="solid" onClick={onOpenSetup}>
            <Play size={16} />
            练习
          </button>
        </div>
      </div>

      {bank.questions.length >= 2 && (
        <details className="card ai-org-card">
          <summary className="ai-org-summary">
            <span className="row">
              <Sparkles size={16} />
              <strong>AI 提示词整理分类</strong>
              <span className="badge derived">实验性 · 可能有 Bug</span>
            </span>
          </summary>
          <div className="stack" style={{ marginTop: 14 }}>
            <form
              className="row ai-org-form"
              onSubmit={(e) => {
                e.preventDefault()
                runOrganize()
              }}
            >
              <input
                aria-label="AI 整理题库提示词"
                placeholder="例如：合并零碎章节为 10 个标准章节、统一用「第1章…」命名…"
                maxLength={400}
                disabled={organizing}
                value={orgPrompt}
                onChange={(e) => setOrgPrompt(e.target.value)}
              />
              <button type="submit" className="solid" disabled={organizing}>
                {organizing ? <CharacterLoader size={16}/> : <Sparkles size={16} />}
                {organizing ? 'AI 整理中…' : '执行 AI 整理'}
              </button>
            </form>
            <div className="row tutor-chips">
              {[
                '合并零碎章节为 3～10 个标准大章，按 1、2、3 顺序命名',
                '统一章节命名为「第1章 xxx」中文格式',
                '修正明显归错章节的题目',
              ].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  className="outline"
                  disabled={organizing}
                  onClick={() => setOrgPrompt(preset)}
                >
                  {preset}
                </button>
              ))}
            </div>
            {orgMsg && (
              <div className="info-banner between" role="status">
                <span>{orgMsg}</span>
                {orgBackup && (
                  <button type="button" className="link" onClick={undoOrganize}>
                    撤销本次整理
                  </button>
                )}
              </div>
            )}
            {orgErr && (
              <div className="soft-note between" role="alert">
                <span>{orgErr}</span>
                {!keyReady && (
                  <button type="button" className="link" onClick={onOpenSettings}>
                    去设置密钥
                  </button>
                )}
              </div>
            )}
          </div>
        </details>
      )}

      <div className="mode three manage-tabs" role="tablist" aria-label="题库管理视图">
        <button
          role="tab"
          data-pose="read"
          aria-selected={tab === 'chapters'}
          aria-pressed={tab === 'chapters'}
          onClick={() => setTab('chapters')}
        >
          <FolderTree size={16} />
          章节与题目（{bank.questions.length}）
        </button>
        <button
          role="tab"
          data-pose="oops"
          aria-selected={tab === 'wrong'}
          aria-pressed={tab === 'wrong'}
          onClick={() => setTab('wrong')}
        >
          <NotebookPen size={16} />
          本库错题本（{wrongItems.length}）
        </button>
        <button
          role="tab"
          data-pose="hint"
          aria-selected={tab === 'types'}
          aria-pressed={tab === 'types'}
          onClick={() => setTab('types')}
        >
          <Layers size={16} />
          题型与结构（{typeStats.length}）
        </button>
      </div>

      {(tab === 'chapters' || tab === 'wrong') && (
        <div className="card manage-filter">
          <input
            placeholder="搜索题干或章节名…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <select
            aria-label="按章节筛选"
            value={sectionFilter}
            onChange={(e) => setSectionFilter(e.target.value)}
          >
            <option value="all">全部章节（{sections.length}）</option>
            {sections.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <select
            aria-label="按题型筛选"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as 'all' | Question['type'])}
          >
            <option value="all">全部题型</option>
            {typeStats.map((s) => (
              <option key={s.key} value={s.key}>
                {s.label}（{s.count}）
              </option>
            ))}
          </select>
          <select
            aria-label="按来源筛选"
            value={originFilter}
            onChange={(e) => setOriginFilter(e.target.value as 'all' | 'original' | 'derived')}
          >
            <option value="all">全部来源</option>
            <option value="original">仅课件原题</option>
            <option value="derived">仅非原题 / 仿题</option>
          </select>
        </div>
      )}

      {tab!=='types'&&pager.controls}
      {tab === 'chapters' && (
        <div className="stack">
          <div className="between">
            <span className="muted">
              当前匹配 {filteredItems.length} 题，分布在 {new Set(filteredItems.map(i=>i.section)).size} 个章节/模块中
            </span>
            {filteredItems.length > 0 &&
              (sectionFilter !== 'all' || typeFilter !== 'all' || originFilter !== 'all') && (
                <button data-pose="go" className="solid" onClick={startFilteredPractice}>
                  <Play size={16} />
                  练习当前筛选（{filteredItems.length} 题）
                </button>
              )}
          </div>

          {!filteredItems.length ? (
            <div className="card empty-state">
              <p className="muted">没有符合当前筛选条件的题目。</p>
            </div>
          ) : (
            Array.from(grouped.entries()).map(([sec, list]) => {
              const whole=filteredItems.filter(x=>x.section===sec)
              const secWrong = whole.filter((x) => x.e?.wrong).length
              const secDone = whole.filter((x) => lastAnswer(x.e)).length
              return (
                <section key={sec} className="card section-group stack">
                  <div className="between section-group-head">
                    {renamingSection === sec ? (
                      <form
                        className="row"
                        onSubmit={(e) => {
                          e.preventDefault()
                          renameSection(sec)
                        }}
                      >
                        <input
                          aria-label="新章节名称"
                          value={sectionDraft}
                          maxLength={60}
                          autoFocus
                          onChange={(e) => setSectionDraft(e.target.value)}
                        />
                        <button className="solid" type="submit">
                          保存
                        </button>
                        <button
                          className="outline"
                          type="button"
                          onClick={() => setRenamingSection(null)}
                        >
                          取消
                        </button>
                      </form>
                    ) : (
                      <div className="row">
                        <BookOpen size={18} />
                        <h3>{sec}</h3>
                        <span className="badge">{whole.length} 题</span>
                        <small>
                          已答 {secDone} · 错题 {secWrong}
                        </small>
                        <button
                          className="icon"
                          aria-label={'重命名章节 ' + sec}
                          title="重命名章节"
                          onClick={() => {
                            setRenamingSection(sec)
                            setSectionDraft(sec)
                          }}
                        >
                          <Pencil size={15} />
                        </button>
                      </div>
                    )}
                    <button
                      data-pose="go"
                      className="outline"
                      onClick={() =>
                        onPractice({ bankId: bank.id, section: sec, label: sec }, list[0].i)
                      }
                    >
                      <Play size={15} />
                      专练本章
                    </button>
                  </div>

                  <div className="stack">
                    {list.map(({ q, i, e }) => (
                      <article key={i} className="q-row stack">
                        <div className="between record-meta">
                          <div className="row">
                            <span className="badge">#{i + 1}</span>
                            <span className="badge">{types[q.type]}</span>
                            <span className={q.source.kind === 'original' ? 'badge' : 'badge derived'}>
                              {q.source.kind === 'original' ? '课件原题' : '非原题'}
                            </span>
                            {e?.wrong && <span className="badge wrong-badge">错题</span>}
                          </div>
                          <div className="row">
                            <select
                              className="mini-select"
                              aria-label={`修改第 ${i + 1} 题所属章节`}
                              value={sec}
                              onChange={(ev) => changeQuestionSection(i, ev.target.value)}
                            >
                              {sections.map((s) => (
                                <option key={s} value={s}>
                                  {s}
                                </option>
                              ))}
                            </select>
                            <button
                              className="link"
                              onClick={() =>
                                onPractice(
                                  { bankId: bank.id, ids:[i], section: sec, label: sec },
                                  i,
                                )
                              }
                            >
                              去练习
                            </button>
                            <button className="link" onClick={() => onViewSource(i)}>
                              看原文
                            </button>
                            {bank.questions.length > 1 && (
                              <button
                                className="icon"
                                aria-label={`删除第 ${i + 1} 题`}
                                title="从本题库删除"
                                onClick={() => onUpdateBank((b) => removeQuestionFromBank(b, i))}
                              >
                                <Trash2 size={16} />
                              </button>
                            )}
                          </div>
                        </div>
                        <p className="q-row-stem"><MarkdownText text={questionStem(q)}/></p>
                        {q.source.kind==='original' && (q.answer.origin==='missing'||q.answer.origin==='ai'||q.answer.origin==='user') &&
                          <AnswerEditor key={q.answer.values.join('、')} q={q} save={next=>onUpdateBank(b=>({questions:b.questions.map((x,j)=>i===j?next:x)}))}/>}
                        <small className="muted">出处：{originSummary(q, bank)}</small>
                      </article>
                    ))}
                  </div>
                </section>
              )
            })
          )}
        </div>
      )}

      {tab === 'wrong' && (
        <div className="stack">
          <div className="between">
            <span className="muted">
              当前题库共 {wrongItems.length} 道错题{filteredWrong.length !== wrongItems.length ? `（筛选出 ${filteredWrong.length} 道）` : ''}
            </span>
            {filteredWrong.length > 0 && (
              <button
                data-pose="go"
                className="solid"
                onClick={() =>
                  onPractice(
                    {
                      bankId: bank.id,
                      onlyWrong: true,ids:filteredWrong.map(x=>x.i),
                      section: sectionFilter !== 'all' ? sectionFilter : undefined,
                      type: typeFilter !== 'all' ? typeFilter : undefined,
                      label: '本库错题专项',
                    },
                    filteredWrong[0].i,
                    true,
                  )
                }
              >
                <Play size={16} />
                重练本库错题（{filteredWrong.length} 题）
              </button>
            )}
          </div>

          {!filteredWrong.length ? (
            <div className="card empty-state" data-pose={wrongItems.length ? 'hint' : 'cheer'}>
              <p className="muted">
                {wrongItems.length
                  ? '没有匹配当前筛选条件的错题。'
                  : '当前题库暂无错题！答错的题目会自动归档到对应题库的错题本中。'}
              </p>
            </div>
          ) : (
            <div className="record-list stack">
              {pager.items.map(({ i, q, e, section }) => {
                const ansText = q.answer.values
                  .map((v, idx) => (q.type === 'matching' ? q.left![idx].id + ' → ' + v : v))
                  .join('、')
                return (
                  <article className="card record-card stack" key={i}>
                    <div className="between record-meta">
                      <div className="row">
                        <span className="badge">{section}</span>
                        <span className="badge">{types[q.type]}</span>
                        <span className={q.source.kind === 'original' ? 'badge' : 'badge derived'}>
                          {q.source.kind === 'original' ? '课件原题' : '非原题'}
                        </span>
                      </div>
                      <small>历史作答 {e?.history?.length || 0} 次</small>
                    </div>

                    <h3 className="record-stem"><MarkdownText text={questionStem(q)}/></h3>

                    {q.options.length > 0 && q.type !== 'matching' && (
                      <div className="record-options">
                        {q.options.map((o) => (
                          <span key={o.id}>
                            <b>{o.id}.</b> <MarkdownText text={questionItem(q,o)}/>
                          </span>
                        ))}
                      </div>
                    )}

                    <details>
                      <summary>查看参考答案与解析</summary>
                      <div className="stack">
                        <p>
                          <b>参考答案：</b>
                          <MarkdownText text={ansText}/>
                        </p>
                        <p>
                          <b>解析：</b>
                          <MarkdownText text={q.explanation.text || '暂无解析 · 可按需追问 AI'}/>
                        </p>
                      </div>
                    </details>

                    {e?.history && e.history.length > 0 && (
                      <details>
                        <summary>历史作答记录（{e.history.length} 次）</summary>
                        <div className="stack">
                          {e.history.map((a, n) => (
                            <p key={n} className={a.correct===null ? 'muted' : a.correct ? 'good' : 'bad'}>
                              第 {n + 1} 次：{a.correct===null ? '待判定' : a.correct ? '正确' : '有误'}　作答：<MarkdownText text={a.values.join('\n')}/>
                              {a.feedback && <span className="md-option-row"><MarkdownText text={a.feedback}/></span>}
                              {a.usageId&&<ReplyCost label="本次判题" row={usage.find(r=>r.id===a.usageId)}/>}
                            </p>
                          ))}
                        </div>
                      </details>
                    )}

                    <div className="row record-actions">
                      <button
                        className="solid"
                        onClick={() =>
                          onPractice({ bankId: bank.id, onlyWrong: true, label: '本库错题专项' }, i, true)
                        }
                      >
                        重新练习
                      </button>
                      <button data-pose="read" className="outline" onClick={() => onViewSource(i)}>
                        <FileText size={16} />
                        查看原文
                      </button>
                      <button
                        className="link"
                        onClick={() =>
                          onUpdateBank((b) => ({
                            entries: { ...b.entries, [i]: { ...e, wrong: false } },
                          }))
                        }
                      >
                        标记掌握
                      </button>
                    </div>
                  </article>
                )
              })}
            </div>
          )}
        </div>
      )}

      {tab === 'types' && (
        <div className="settings-grid">
          <section className="card stack">
            <h3>
              <Layers size={19} />
              题型分布管理
            </h3>
            {typeStats.map((s) => {
              const pct = Math.round((s.count / Math.max(1, bank.questions.length)) * 100)
              return (
                <div key={s.key} className="type-stat-row stack">
                  <div className="between">
                    <div className="row">
                      <strong>{s.label}</strong>
                      <span className="badge">{s.count} 题（占比 {pct}%）</span>
                    </div>
                    <button
                      data-pose="go"
                      className="outline"
                      onClick={() => {
                        const firstIdx = items.find((x) => x.q.type === s.key)?.i ?? 0
                        onPractice({ bankId: bank.id, type: s.key, label: s.label }, firstIdx)
                      }}
                    >
                      专练该题型
                      <ChevronRight size={15} />
                    </button>
                  </div>
                  <progress value={s.done} max={s.count} />
                  <small>
                    已答 {s.done} / {s.count} · 进度 {Math.round(1000*s.done/s.count)/10}% · 错题 {s.wrong}
                  </small>
                </div>
              )
            })}
          </section>

          <section className="card stack">
            <h3>
              <FolderTree size={19} />
              章节 / 知识点结构
            </h3>
            {sections.map((sec) => {
              const list = items.filter((x) => x.section === sec)
              const orig = list.filter((x) => x.q.source.kind === 'original').length
              const wrong = list.filter((x) => x.e?.wrong).length
              return (
                <div key={sec} className="type-stat-row stack">
                  <div className="between">
                    <div className="row">
                      <strong>{sec}</strong>
                      <span className="badge">{list.length} 题</span>
                    </div>
                    <button
                      data-pose="go"
                      className="outline"
                      onClick={() =>
                        onPractice({ bankId: bank.id, section: sec, label: sec }, list[0].i)
                      }
                    >
                      专练本章
                      <ChevronRight size={15} />
                    </button>
                  </div>
                  <small>
                    原题 {orig} · 非原题 {list.length - orig} · 错题 {wrong}
                  </small>
                </div>
              )
            })}
          </section>
        </div>
      )}
    </div>
  )
}

function AnswerEditor({q,save}:{q:Question;save:(q:Question)=>void}) {
  const [value,setValue]=useState(q.answer.values.join('、'))
  const [error,setError]=useState('')
  return <details>
    <summary>{q.answer.origin==='missing'?'暂无答案 · 补充参考答案':q.answer.origin==='ai'?'AI 参考答案 · 人工修正':'手动参考答案 · 编辑'}</summary>
    <form className="stack" onSubmit={e=>{
      e.preventDefault()
      try { save(manualAnswer(q,value));setError('') } catch(e) { setError(e instanceof Error?e.message:String(e)) }
    }}>
      <small>选择与配对题填选项编号，多项用顿号或换行分隔；填空按顺序填写；判断题填正确或错误。保存后可重新练习，历史作答不会被改写。</small>
      {q.options.length>0&&<p>{q.options.map(o=><span key={o.id} className="md-option-row">{o.id}. <MarkdownText text={questionItem(q,o)}/></span>)}</p>}
      <textarea aria-label="参考答案" value={value} onChange={e=>setValue(e.target.value)}/>
      <button className="outline" type="submit">保存参考答案</button>
      {error&&<p role="alert">{error}</p>}
    </form>
  </details>
}
