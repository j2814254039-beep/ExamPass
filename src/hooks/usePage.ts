import { useState } from 'react'
import { pageWindow } from '../features/practice/pagination.ts'

export function usePage<T>(list: T[], key: string, size = 20, initial = 0, label = '目标页码') {
  const [position, set] = useState({ key, page: initial })
  const [jump, setJump] = useState({ key: '', page: -1, draft: '' })
  const { page, pages, start } = pageWindow(list.length, position, key, size, initial)
  if (position.key !== key || position.page !== page) set({ key, page })
  const draft = jump.key === key && jump.page === page ? jump.draft : String(page + 1)
  const target = /^\d+$/.test(draft) ? Number(draft) : 0
  const valid = Number.isInteger(target) && target >= 1 && target <= pages
  const go = (p: number) => {
    set({ key, page: p })
    setJump({ key: '', page: -1, draft: '' })
  }
  const control = {
    page,
    pages,
    go,
    draft,
    valid,
    target,
    label,
    onDraft: (draft: string) => setJump({ key, page, draft }),
  }
  return { items: list.slice(start, start + size), control, start }
}
