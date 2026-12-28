import type { Bank, Question } from '../../type/quiz.ts'
import { citations } from '../../core/quiz.ts'
import { FileText, BookOpen } from 'lucide-react'
import { StudyText } from '../reading/StudyText.tsx'

export function Sources({
  bank,
  q,
  answered,
  showAll = false,
}: {
  bank: Bank
  q: Question
  answered: boolean
  showAll?: boolean
}) {
  const pages = citations(q, bank.pages, answered)
  const citedIds = new Set(pages.map((p) => p.id))
  return (
    <div className="stack">
      <div className="between">
        <h3>
          <FileText />
          {pages[0]?.file?.split('/').pop() || bank.file}
        </h3>
        <span className="muted">共引用 {pages.length} 处片段</span>
      </div>
      {pages.map((p) => (
        <div className="extract" key={p.id}>
          <strong>
            {p.file && p.file + ' · '}
            {p.label}
          </strong>
          <p>
            <StudyText field="source" text={p.text} />
          </p>
        </div>
      ))}
      <small>
        {bank.id === 'sample' ? '内置教学示例，课件片段为演示内容。' : '内容来自导入时保存在本机的文字片段。'}
      </small>
      {showAll && bank.pages.length > pages.length && (
        <details className="all-pages">
          <summary>
            <BookOpen size={16} /> 查看本题库全部已保存页面（{bank.pages.length} 页）
          </summary>
          <div className="stack">
            {bank.pages.map((p) => (
              <div className={citedIds.has(p.id) ? 'extract cited' : 'extract'} key={p.id}>
                <strong>
                  {p.file && p.file + ' · '}
                  {p.label}
                  {citedIds.has(p.id) && ' · 本题引用'}
                </strong>
                <p>
                  <StudyText field="source" text={p.text} />
                </p>
              </div>
            ))}
          </div>
        </details>
      )}
    </div>
  )
}
