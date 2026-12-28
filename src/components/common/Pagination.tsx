import { ChevronLeft, ChevronRight } from 'lucide-react'
import type { usePage } from '../../hooks/usePage.ts'

export function Pagination({ control }: { control: ReturnType<typeof usePage>['control'] }) {
  const { page, pages, go, draft, valid, target, label, onDraft } = control
  return (
    pages > 1 && (
      <div className="pager">
        <button type="button" className="outline" disabled={!page} onClick={() => go(page - 1)}>
          <ChevronLeft />
          上一页
        </button>
        <span aria-live="polite">
          {page + 1} / {pages}
        </span>
        <button type="button" className="outline" disabled={page + 1 >= pages} onClick={() => go(page + 1)}>
          下一页
          <ChevronRight />
        </button>
        <div className="pager-jump">
          <input
            type="number"
            inputMode="numeric"
            min={1}
            max={pages}
            step={1}
            aria-label={label}
            value={draft}
            aria-invalid={!valid}
            onChange={(e) => onDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                if (valid) {
                  e.currentTarget.blur()
                  go(target - 1)
                }
              }
            }}
          />
          <button type="button" className="outline" disabled={!valid} onClick={() => go(target - 1)}>
            跳转
          </button>
        </div>
      </div>
    )
  )
}
