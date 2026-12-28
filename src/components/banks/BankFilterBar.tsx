import type { Question } from '../../type/quiz.ts'
import type { BankFilterTypeOption } from '../../type/banks.ts'

export type BankFilterBarProps = {
  ariaLabel: string
  search: string
  sectionFilter: string
  typeFilter: 'all' | Question['type']
  originFilter: 'all' | 'original' | 'derived'
  sections: string[]
  typeStats: BankFilterTypeOption[]
  filterActive: boolean
  onSearchChange: (value: string) => void
  onSectionFilterChange: (value: string) => void
  onTypeFilterChange: (value: 'all' | Question['type']) => void
  onOriginFilterChange: (value: 'all' | 'original' | 'derived') => void
  onClearFilters: () => void
}

export function BankFilterBar({
  ariaLabel,
  search,
  sectionFilter,
  typeFilter,
  originFilter,
  sections,
  typeStats,
  filterActive,
  onSearchChange,
  onSectionFilterChange,
  onTypeFilterChange,
  onOriginFilterChange,
  onClearFilters,
}: BankFilterBarProps) {
  return (
    <div className="card manage-filter" role="search" aria-label={ariaLabel}>
      <input
        aria-label="关键词筛选"
        placeholder="搜索题干、选项或章节…"
        maxLength={80}
        value={search}
        onChange={(e) => onSearchChange(e.target.value)}
      />
      <select
        aria-label="按章节筛选"
        value={sectionFilter}
        onChange={(e) => onSectionFilterChange(e.target.value)}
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
        onChange={(e) => onTypeFilterChange(e.target.value as 'all' | Question['type'])}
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
        onChange={(e) => onOriginFilterChange(e.target.value as 'all' | 'original' | 'derived')}
      >
        <option value="all">全部来源</option>
        <option value="original">仅课件原题</option>
        <option value="derived">仅非原题 / 仿题</option>
      </select>
      <button
        type="button"
        className="outline manage-filter-reset"
        disabled={!filterActive}
        onClick={onClearFilters}
      >
        清空筛选
      </button>
    </div>
  )
}
