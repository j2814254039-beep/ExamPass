import type { Keyword } from '../../type/reading.ts'
import { useContext } from 'react'
import { StudyContext, HighlightPaletteContext, highlightAttrs } from './Annotations.tsx'
import { fragments } from '../../features/reading/annotations.ts'
import { markdownParts } from '../../shared/markdown.ts'
import { needsProseLayout } from '../../shared/proseLayout.ts'
import { MarkdownText } from '../common/MarkdownText.tsx'

export function StudyText({ text, field, keywords, range, copy = true, code = false, prose }: {
  text: string; field: string; keywords?: Keyword[]; range?: { start: number; end: number }; copy?: boolean; code?: boolean; prose?: boolean
}) {
  const { owner, items } = useContext(StudyContext)
  const { customColors } = useContext(HighlightPaletteContext)
  const start = range?.start ?? 0, end = range?.end ?? text.length
  const visible = text.slice(start, end)
  const parts = fragments(text, field, items, keywords)
  function render(a: number, b: number) {
    if (!parts) return text.slice(a, b)
    return parts.filter(p => p.start < b && p.start + p.text.length > a).map(p => {
      const content = text.slice(Math.max(a, p.start), Math.min(b, p.start + p.text.length))
      const attrs = p.color ? highlightAttrs(p.color, customColors, p.style) : undefined
      return p.kind ? <mark key={p.start} data-kind={p.kind} {...attrs}>{content}</mark>
        : attrs ? <span key={p.start} {...attrs}>{content}</span> : content
    })
  }
  const tokens = markdownParts(visible,code)
  const formatted = tokens.some(p => p.kind !== 'text')
  const allowProse = prose ?? !/^(?:stem$|option-|left-|user-answer$|answer$|(?:point-)?title-)/.test(field)
  const readable = formatted || (allowProse && needsProseLayout(visible))
  return <span className="study-text" data-study-owner={owner} data-study-field={field}
    data-study-offset={start || undefined} data-study-raw={formatted ? visible : undefined}>
    {readable ? <MarkdownText text={visible} parts={tokens} copy={copy} prose={allowProse} render={(a,b) => render(start+a,start+b)}/> : render(start,end)}
  </span>
}
