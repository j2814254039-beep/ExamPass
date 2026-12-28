import { useMemo, type ReactNode } from 'react'
import { renderToString } from 'katex'

function typeset(source: string, displayMode: boolean) {
  if (source.length > 4096) return
  // The Markdown scanner includes delimiters. KaTeX needs complete environments.
  const width = source.startsWith('\\begin{') ? 0 : source.startsWith('$$') || source.startsWith('\\') ? 2 : 1
  const tex = source.slice(width, source.length - width)
  if (!tex.trim()) return
  try {
    const math = renderToString(tex, {
      output: 'mathml',
      displayMode,
      throwOnError: true,
      strict: 'error',
      maxExpand: 250,
      maxSize: 10,
      // Reject the whole expression instead of showing a red command in its place.
      trust: () => {
        throw new Error('Untrusted TeX command')
      },
    })
    // Keep generated glyphs and KaTeX's annotation out of Range.toString() and copy.
    return (host: HTMLSpanElement | null) => {
      if (!host) return
      const root = host.shadowRoot ?? host.attachShadow({ mode: 'open' })
      root.innerHTML = math
    }
  } catch {
    return
  }
}

export function MarkdownFormula({
  source,
  start,
  block = false,
  children,
}: {
  source: string
  start: number
  block?: boolean
  children: ReactNode
}) {
  const mount = useMemo(() => typeset(source, block), [source, block])
  return (
    <span className="md-formula" data-display={block ? 'block' : 'inline'} data-raw-start={start}>
      {mount ? (
        <span className="md-formula-content">
          <span className="md-formula-source" aria-hidden="true">
            {children}
          </span>
          <span className="md-formula-math" ref={mount} />
        </span>
      ) : (
        children
      )}
    </span>
  )
}
