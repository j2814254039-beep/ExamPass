import { Pagination } from '../components/common/Pagination.tsx'
import { BankOrganization } from '../components/banks/BankOrganization.tsx'
import { useBankOrganization } from '../hooks/useBankOrganization.ts'
import type { Bank, Question } from '../type/quiz.ts'
import type { Usage } from '../type/usage.ts'
import type { SectionRename, ManageTab, PracticeScope, BankRepairResult } from '../type/banks.ts'
import { useState } from 'react'
import { unchangedSource, removeQuestionFromBank } from '../features/banks/edit.ts'
import { repairBank } from '../features/import/recovery.ts'
import { sectionOf, sortSections } from '../core/sections.ts'
import { lastAnswer } from '../features/practice/progress.ts'
import { usePage } from '../hooks/usePage.ts'
import { types } from '../core/defaults.ts'
import {
  ArrowLeft,
  Check,
  Pencil,
  FileText,
  RotateCcw,
  Trash2,
  Play,
  FolderTree,
  NotebookPen,
  Layers,
} from 'lucide-react'
import { MarkdownText } from '../components/common/MarkdownText.tsx'
import { BankFilterBar } from '../components/banks/BankFilterBar.tsx'
import { BankChapterList } from '../components/banks/BankChapterList.tsx'
import { BankWrongList } from '../components/banks/BankWrongList.tsx'
import { BankTypeStructureView } from '../components/banks/BankTypeStructureView.tsx'
import { BankRepairPreview } from '../components/banks/BankRepairPreview.tsx'

export function BankManageView({
  bank,
  usage = [],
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
  usage?: Usage[]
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
  const [rename, setRename] = useState<SectionRename | null>(null)
  const [bankNameDraft, setBankNameDraft] = useState(bank.name)
  const organization = useBankOrganization(bank, keyReady, onUpdateBank, setSectionFilter)
  const [repairPreview, setRepairPreview] = useState<{
    bank: Bank
    result: BankRepairResult
  } | null>(null)
  const [repairMessage, setRepairMessage] = useState<{ text: string; error?: boolean } | null>(null)

  function checkMissingQuestions() {
    if (organization.organizing) return
    setRepairMessage(null)
    try {
      const result = repairBank(bank)
      setRepairPreview({ bank, result })
    } catch (e) {
      setRepairMessage({ error: true, text: e instanceof Error ? e.message : '检查漏题失败，请重试。' })
    }
  }

  function confirmRepair() {
    if (!repairPreview) return
    const { bank: snapshot, result } = repairPreview
    if (!unchangedSource(bank, snapshot)) {
      setRepairPreview(null)
      setRepairMessage({ error: true, text: '题库已在预览后发生变化，未写入。请重新检查漏题。' })
      return
    }
    onUpdateBank((b) =>
      unchangedSource(b, snapshot)
        ? {
            questions: result.questions,
            review: result.review,
          }
        : {},
    )
    setRepairPreview(null)
    const done = []
    if (result.added.length) done.push(`追加 ${result.added.length} 道题`)
    if (result.explanations) done.push(`为 ${result.explanations} 道旧题补回解析`)
    setRepairMessage({
      text: `已${done.join('，') || '完成检查'}，已保留原作答和历史。`,
    })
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
  const gradedCount = answered.filter((x) => lastAnswer(x.e)?.correct !== null).length
  const rate = gradedCount ? Math.round((correctCount / gradedCount) * 100) : 0
  const keyword = search.trim().toLowerCase()
  const filterActive = sectionFilter !== 'all' || typeFilter !== 'all' || originFilter !== 'all' || !!keyword

  const matchFilters = (x: (typeof items)[number]) =>
    (sectionFilter === 'all' || x.section === sectionFilter) &&
    (typeFilter === 'all' || x.q.type === typeFilter) &&
    (originFilter === 'all' || x.q.source.kind === originFilter) &&
    (!keyword ||
      x.q.stem.toLowerCase().includes(keyword) ||
      x.section.toLowerCase().includes(keyword) ||
      x.q.options.some((item) => item.text.toLowerCase().includes(keyword)) ||
      (x.q.left ?? []).some((item) => item.text.toLowerCase().includes(keyword)))

  const filteredItems = items.filter(matchFilters)
  const filteredWrong = wrongItems.filter(matchFilters)

  const pager = usePage(
    tab === 'wrong' ? filteredWrong : filteredItems,
    JSON.stringify([tab, sectionFilter, typeFilter, originFilter, search]),
  )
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

  function renameSection(oldName: string, next: string) {
    onUpdateBank((b) => ({
      questions: b.questions.map((q) => (sectionOf(q, b.pages) === oldName ? { ...q, section: next } : q)),
    }))
    if (sectionFilter === oldName) setSectionFilter(next)
  }

  function changeQuestionSection(idx: number, nextSection: string) {
    const trimmed = nextSection.trim()
    if (!trimmed) return
    onUpdateBank((b) => ({
      questions: b.questions.map((q, i) => (i === idx ? { ...q, section: trimmed } : q)),
    }))
  }

  function clearFilters() {
    setSearch('')
    setSectionFilter('all')
    setTypeFilter('all')
    setOriginFilter('all')
  }

  function filterParts() {
    return [
      sectionFilter !== 'all' ? sectionFilter : '',
      typeFilter !== 'all' ? types[typeFilter] : '',
      originFilter === 'original' ? '仅原题' : originFilter === 'derived' ? '仅非原题' : '',
      keyword ? `关键词：${search.trim().slice(0, 24)}` : '',
    ].filter(Boolean)
  }

  function startFilteredPractice() {
    if (!filteredItems.length) return
    const parts = filterParts()
    const scope: PracticeScope = {
      bankId: bank.id,
      ids: filteredItems.map((x) => x.i),
      section: sectionFilter,
      label: parts.join(' · ') || '筛选结果',
    }
    onPractice(scope, filteredItems[0].i)
  }

  function startFilteredWrongPractice() {
    if (!filteredWrong.length) return
    const parts = filterParts()
    onPractice(
      {
        bankId: bank.id,
        onlyWrong: true,
        ids: filteredWrong.map((x) => x.i),
        section: sectionFilter !== 'all' ? sectionFilter : undefined,
        type: typeFilter !== 'all' ? typeFilter : undefined,
        origin: originFilter !== 'all' ? originFilter : undefined,
        label: parts.length ? `错题筛选：${parts.join(' · ')}` : '本库错题专项',
      },
      filteredWrong[0].i,
      true,
    )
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
                <h1 data-pose={tab === 'wrong' ? 'write' : 'books'}>
                  <MarkdownText text={bank.name} />
                </h1>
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
          <button
            type="button"
            className="outline"
            disabled={organization.organizing}
            onClick={checkMissingQuestions}
            title="本机检查可补的漏题与已有解析，不调用 AI、不产生费用"
          >
            <FileText size={16} />
            检查漏题
          </button>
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

      {repairMessage && (
        <div
          className={
            repairMessage.error ? 'soft-note between repair-feedback' : 'info-banner between repair-feedback'
          }
          role={repairMessage.error ? 'alert' : 'status'}
        >
          <span>{repairMessage.text}</span>
          {repairMessage.error && (
            <button type="button" className="link" onClick={checkMissingQuestions}>
              重新检查
            </button>
          )}
        </div>
      )}

      {bank.questions.length >= 2 && (
        <BankOrganization organization={organization} keyReady={keyReady} onOpenSettings={onOpenSettings} />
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
        <BankFilterBar
          ariaLabel={tab === 'wrong' ? '筛选错题' : '筛选章节题目'}
          search={search}
          sectionFilter={sectionFilter}
          typeFilter={typeFilter}
          originFilter={originFilter}
          sections={sections}
          typeStats={typeStats}
          filterActive={filterActive}
          onSearchChange={setSearch}
          onSectionFilterChange={setSectionFilter}
          onTypeFilterChange={setTypeFilter}
          onOriginFilterChange={setOriginFilter}
          onClearFilters={clearFilters}
        />
      )}

      {tab !== 'types' && <Pagination control={pager.control} />}
      {tab === 'chapters' && (
        <BankChapterList
          bank={bank}
          sections={sections}
          filteredItems={filteredItems}
          grouped={grouped}
          filterActive={filterActive}
          onStartFilteredPractice={startFilteredPractice}
          onPracticeSection={(sec, startIndex) =>
            onPractice({ bankId: bank.id, section: sec, label: sec }, startIndex)
          }
          onPracticeQuestion={(i, sec) =>
            onPractice({ bankId: bank.id, ids: [i], section: sec, label: sec }, i)
          }
          rename={rename}
          setRename={setRename}
          onRenameSection={renameSection}
          onChangeQuestionSection={changeQuestionSection}
          onViewSource={onViewSource}
          onDeleteQuestion={(i) => onUpdateBank((b) => removeQuestionFromBank(b, i))}
          onSaveAnswer={(i, next) =>
            onUpdateBank((b) => ({
              questions: b.questions.map((x, j) => (i === j ? next : x)),
            }))
          }
        />
      )}

      {tab === 'wrong' && (
        <BankWrongList
          usage={usage}
          wrongCount={wrongItems.length}
          filteredWrongCount={filteredWrong.length}
          pageItems={pager.items}
          filterActive={filterActive}
          onStartFilteredWrongPractice={startFilteredWrongPractice}
          onClearFilters={clearFilters}
          onPracticeWrongQuestion={(i) =>
            onPractice({ bankId: bank.id, onlyWrong: true, label: '本库错题专项' }, i, true)
          }
          onViewSource={onViewSource}
          onMarkMastered={(i, e) =>
            onUpdateBank((b) => ({
              entries: { ...b.entries, [i]: { ...e, wrong: false } },
            }))
          }
        />
      )}

      {tab === 'types' && (
        <BankTypeStructureView
          totalQuestions={bank.questions.length}
          typeStats={typeStats}
          sections={sections}
          items={items}
          onPracticeType={(type, label, firstIdx) => onPractice({ bankId: bank.id, type, label }, firstIdx)}
          onPracticeSection={(sec, startIndex) =>
            onPractice({ bankId: bank.id, section: sec, label: sec }, startIndex)
          }
        />
      )}
      {repairPreview && (
        <BankRepairPreview
          bank={repairPreview.bank}
          result={repairPreview.result}
          onClose={() => setRepairPreview(null)}
          onConfirm={confirmRepair}
        />
      )}
    </div>
  )
}
