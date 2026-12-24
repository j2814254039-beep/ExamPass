import { useEffect, useMemo, useRef } from 'react'
import { StudyText } from './Reading.tsx'
import { usePage } from './StudyViews.tsx'
import { splitReadingPages } from './readingPages.ts'
import type { Keyword } from './reading.ts'

export function PagedStudyText({ text, field, keywords, code = false, label = '段落目标页码' }: {
  text: string; field: string; keywords?: Keyword[]; code?: boolean; label?: string
}) {
  const ranges = useMemo(() => splitReadingPages(text), [text])
  const page = usePage(ranges, text, 1, 0, label)
  const container = useRef<HTMLDivElement>(null)
  const previousPage = useRef(page.start)
  useEffect(() => {
    if (previousPage.current === page.start) return
    previousPage.current = page.start
    container.current?.scrollIntoView({ block: 'start' })
  }, [page.start])
  const body = <StudyText field={field} text={text} keywords={keywords} range={page.items[0]}/>
  return <div className="paged-study-text" ref={container}>
    {code ? <pre className="code-block">{body}</pre> : <p>{body}</p>}
    {page.controls}
  </div>
}
