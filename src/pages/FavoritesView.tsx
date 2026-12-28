import { Pagination } from '../components/common/Pagination.tsx'
import type { Bank, Question } from '../type/quiz.ts'
import { useState } from 'react'
import { usePage } from '../hooks/usePage.ts'
import { ArrowLeft, ChevronRight, FileText } from 'lucide-react'
import { sectionOf } from '../core/sections.ts'
import { types } from '../core/defaults.ts'
import { MarkdownText } from '../components/common/MarkdownText.tsx'
import { questionStem, questionItem } from '../core/questionDisplay.ts'

export function FavoritesView({
  banks,
  backLabel,
  returnToStudy,
  select,
  openSourceInMaterials,
  onUnsave,
}: {
  banks: Bank[]
  backLabel: string
  returnToStudy: () => void
  select: (b: Bank, i: number) => void
  openSourceInMaterials: (b: Bank, q: Question, includeAnswer: boolean) => void
  onUnsave: (b: Bank, i: number) => void
}) {
  const [search, setSearch] = useState('')
  const [bankFilter, setBankFilter] = useState('all')
  const allItems = banks.flatMap((b) => b.questions.map((item, i) => ({ b, item, i, e: b.entries[i] })))
  const savedEntries = allItems.filter(
    ({ b, item, e }) =>
      e?.saved &&
      (bankFilter === 'all' || b.id === bankFilter) &&
      (!search.trim() || item.stem.toLowerCase().includes(search.trim().toLowerCase())),
  )
  const totalSaved = allItems.filter(({ e }) => e?.saved).length
  const favorites = usePage(savedEntries, bankFilter + search)

  return (
    <div className="page-view">
      <div className="page-head between">
        <div>
          <h1 data-pose="love">我的收藏</h1>
          <p className="muted">共 {totalSaved} 道已收藏题目，方便考前快速回看重点</p>
        </div>
        <button className="outline" onClick={returnToStudy}>
          <ArrowLeft />
          {backLabel}
        </button>
      </div>

      <div className="card filter-bar">
        <input placeholder="按题干关键词搜索…" value={search} onChange={(e) => setSearch(e.target.value)} />
        <select aria-label="按题库筛选" value={bankFilter} onChange={(e) => setBankFilter(e.target.value)}>
          <option value="all">全部题库（{banks.length}）</option>
          {banks.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
      </div>

      {!savedEntries.length ? (
        <div className="card empty-state" data-pose={totalSaved ? 'hint' : 'main'}>
          <p className="muted">
            {search || bankFilter !== 'all'
              ? '没有匹配的题目，试试清空筛选条件。'
              : '还没有收藏的题目。练习时点击题目旁的书签图标即可加入这里。'}
          </p>
        </div>
      ) : (
        <div className="record-list stack">
          <Pagination control={favorites.control} />
          {favorites.items.map(({ b, i, item, e }) => {
            const ansText = item.answer.values
              .map((v, idx) => (item.type === 'matching' ? item.left![idx].id + ' → ' + v : v))
              .join('、')
            return (
              <article className="card record-card stack" key={b.id + '-' + i}>
                <div className="between record-meta">
                  <div className="row">
                    <span className="badge">{b.name}</span>
                    <span className="badge">{sectionOf(item, b.pages)}</span>
                    <span className="badge">{types[item.type]}</span>
                    <span className={item.source.kind === 'original' ? 'badge' : 'badge derived'}>
                      {item.source.kind === 'original' ? '课件原题' : '非原题'}
                    </span>
                  </div>
                  <small>
                    {e?.result
                      ? e.result.correct === null
                        ? '最近作答：待判定'
                        : e.result.correct
                          ? '最近作答：正确'
                          : '最近作答：有误'
                      : '未作答'}
                  </small>
                </div>

                <h3 className="record-stem">
                  <MarkdownText text={questionStem(item)} />
                </h3>

                {item.options.length > 0 && item.type !== 'matching' && (
                  <div className="record-options">
                    {item.options.map((o) => (
                      <span key={o.id}>
                        <b>{o.id}.</b> <MarkdownText text={questionItem(item, o)} />
                      </span>
                    ))}
                  </div>
                )}

                <details>
                  <summary>查看参考答案与解析</summary>
                  <div className="stack">
                    <p>
                      <b>参考答案：</b>
                      <MarkdownText text={ansText} />
                    </p>
                    <p>
                      <b>解析：</b>
                      <MarkdownText text={item.explanation.text || '暂无解析 · 可按需追问 AI'} />
                    </p>
                  </div>
                </details>

                <div className="row record-actions">
                  <button data-pose="go" className="solid" onClick={() => select(b, i)}>
                    前往练习
                    <ChevronRight size={17} />
                  </button>
                  <button
                    data-pose="read"
                    className="outline"
                    onClick={() => openSourceInMaterials(b, item, !!e?.result)}
                  >
                    <FileText size={16} />
                    查看原文
                  </button>
                  <button className="link" onClick={() => onUnsave(b, i)}>
                    取消收藏
                  </button>
                </div>
              </article>
            )
          })}
        </div>
      )}
    </div>
  )
}
