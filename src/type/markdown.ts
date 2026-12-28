export type MarkdownKind =
  | 'text'
  | 'code'
  | 'block'
  | 'bold'
  | 'italic'
  | 'strike'
  | 'heading'
  | 'quote'
  | 'list'
  | 'rule'
  | 'link'
  | 'table'
  | 'formula'

export type MarkdownPart = {
  start: number
  end: number
  kind: MarkdownKind
  level?: number
  language?: string
  marker?: string
  children?: MarkdownPart[]
  rows?: MarkdownPart[][]
  destination?: string
  /** Display formulas stay literal and use their own block spacing. */
  block?: boolean
  /** Includes syntax delimiters, for lossless page boundaries. */
  rawStart?: number
  rawEnd?: number
}

export type CodeToken = {
  start: number
  end: number
  kind: 'comment' | 'string' | 'keyword' | 'number' | 'plain'
}

export type MarkdownLayoutPart =
  | MarkdownPart
  | { kind: 'paragraph'; start: number; end: number; children: MarkdownPart[] }
  | { kind: 'separator'; start: number; end: number }
