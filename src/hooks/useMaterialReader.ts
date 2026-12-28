import type { DocEntry, MaterialFocus } from '../type/materials.ts'
import { usePage } from './usePage.ts'

// 原文阅读器在切换到笔记时会卸载，页码由资料库页面保留。
export function useMaterialReader(
  doc: DocEntry | undefined,
  jump: { id: string; seq: number },
  focus: MaterialFocus | null,
) {
  const pages = doc?.pages ?? []
  const fromSearch = pages.findIndex((page) => page.id === jump.id)
  const fromQuestion = focus?.pageIds[0]
  const initial =
    fromSearch >= 0
      ? fromSearch
      : Math.max(
          0,
          pages.findIndex((page) => page.id === fromQuestion),
        )
  return usePage(pages, JSON.stringify([doc?.key, jump.seq, fromQuestion]), 1, initial, '原文目标页码')
}
