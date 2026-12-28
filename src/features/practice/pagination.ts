import type { PagePosition } from '../../type/practice.ts'

/** Shared page clamping used by list pages and their prev/next/jump controls. */
export function pageWindow(length: number, position: PagePosition, key: string, size = 20, initial = 0) {
  const pages = Math.ceil(length / size)
  const page = Math.max(0, Math.min(pages - 1, position.key === key ? position.page : initial))
  return { page, pages, start: page * size }
}
