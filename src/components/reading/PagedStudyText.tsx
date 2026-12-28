import { Pagination } from '../common/Pagination.tsx'
import type { Keyword } from '../../type/reading.ts'
import { useMemo, useRef, useEffect } from 'react'
import { splitReadingPages } from '../../features/reading/readingPages.ts'
import { usePage } from '../../hooks/usePage.ts'
import { StudyText } from './StudyText.tsx'

export function PagedStudyText({ text, field, keywords, code = false, prose = true, target = 900, label = '段落目标页码' }: {
  text: string; field: string; keywords?: Keyword[]; code?: boolean; prose?: boolean; target?: number; label?: string
}) {
  const ranges = useMemo(() => splitReadingPages(text, target), [text, target])
  const page = usePage(ranges, text, 1, 0, label)
  const container = useRef<HTMLDivElement>(null)
  const previousPage = useRef(page.start)
  useEffect(() => {
    if (previousPage.current === page.start) return
    previousPage.current = page.start
    container.current?.scrollIntoView({ block: 'start' })
  }, [page.start])
  const body = <StudyText field={field} text={text} keywords={keywords} range={page.items[0]} code={code} prose={prose}/>
  return <div className="paged-study-text" ref={container}>
    <p>{body}</p>
    <Pagination control={page.control}/>
  </div>
}
