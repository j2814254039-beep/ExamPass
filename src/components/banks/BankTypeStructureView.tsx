import type { BankTypeStat, BankStructureItem } from '../../type/banks.ts'
import type { Question } from '../../type/quiz.ts'
import { Layers, ChevronRight, FolderTree } from 'lucide-react'

export type BankTypeStructureViewProps = {
  totalQuestions: number
  typeStats: BankTypeStat[]
  sections: string[]
  items: BankStructureItem[]
  onPracticeType: (type: Question['type'], label: string, startIndex: number) => void
  onPracticeSection: (section: string, startIndex: number) => void
}

export function BankTypeStructureView({
  totalQuestions,
  typeStats,
  sections,
  items,
  onPracticeType,
  onPracticeSection,
}: BankTypeStructureViewProps) {
  return (
    <div className="settings-grid">
      <section className="card stack">
        <h3>
          <Layers size={19} />
          题型分布管理
        </h3>
        {typeStats.map((s) => {
          const pct = Math.round((s.count / Math.max(1, totalQuestions)) * 100)
          return (
            <div key={s.key} className="type-stat-row stack">
              <div className="between">
                <div className="row">
                  <strong>{s.label}</strong>
                  <span className="badge">
                    {s.count} 题（占比 {pct}%）
                  </span>
                </div>
                <button
                  data-pose="go"
                  className="outline"
                  onClick={() => {
                    const firstIdx = items.find((x) => x.q.type === s.key)?.i ?? 0
                    onPracticeType(s.key, s.label, firstIdx)
                  }}
                >
                  专练该题型
                  <ChevronRight size={15} />
                </button>
              </div>
              <progress value={s.done} max={s.count} />
              <small>
                已答 {s.done} / {s.count} · 进度 {Math.round((1000 * s.done) / s.count) / 10}% · 错题{' '}
                {s.wrong}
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
                <button data-pose="go" className="outline" onClick={() => onPracticeSection(sec, list[0].i)}>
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
  )
}
