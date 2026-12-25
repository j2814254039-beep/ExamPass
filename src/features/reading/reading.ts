import type { ThemeId } from '../../core/quiz.ts'
import type { CustomHighlightColor, PresetColor } from './annotations.ts'

export const categories = { concept: '概念', focus: '重点', trap: '易错' }
export type Kind = keyof typeof categories
export type Keyword = { term: string; kind: Kind }
export type CustomFontMeta = { id: string; name: string }
export const FONT_PRESETS: { id: string; label: string; family: string }[] = [
  { id: 'system', label: '系统默认（无衬线）', family: 'inherit' },
  {
    id: 'serif',
    label: '宋体 / 衬线阅读',
    family: '"Noto Serif SC", "Source Han Serif SC", "Songti SC", "SimSun", Georgia, serif',
  },
  {
    id: 'kai',
    label: '楷体（手写柔和）',
    family: '"LXGW WenKai", "Kaiti SC", "KaiTi", "STKaiti", serif',
  },
  {
    id: 'round',
    label: '圆润无衬线',
    family: '"PingFang SC", "Hiragino Maru Gothic ProN", "YouYuan", "Microsoft YaHei", sans-serif',
  },
  {
    id: 'mono',
    label: '等宽代码体',
    family: '"JetBrains Mono", "Cascadia Code", "Fira Code", ui-monospace, SFMono-Regular, monospace',
  },
]
export function fontFamilyFor(fontId?: string) {
  if (!fontId || fontId === 'system') return 'inherit'
  if (fontId.startsWith('custom:')) return `"exampass-font-${fontId.slice(7)}", sans-serif`
  return FONT_PRESETS.find((f) => f.id === fontId)?.family || 'inherit'
}
export type ReadingPrefs = {
  size?: number
  strength?: number
  font?: string
  customFonts?: CustomFontMeta[]
  colors?: Partial<Record<ThemeId, Partial<Record<Kind, string>>>>
  highlights?: Partial<Record<ThemeId, Partial<Record<PresetColor, string>>>>
  customColors?: CustomHighlightColor[]
}

export const keywordRule =
  '每章还要在同一对象给出 keywords 数组，例如 "keywords":[{"term":"后进先出","kind":"concept"}]。选 3～8 个短语，term 必须原样出现在 summary、topics 或 trap 中，kind 只能是 concept（概念）、focus（重点）或 trap（易错）。总结正文可用 Markdown，但不插入 HTML、颜色代码或改写引用的课件原文；关键词应是正文中实际出现的纯文本短语。'

/** Shared by the manual chapter request and combined question extraction. */
export const noteTeachingRule =
  ' 概念性知识点不要只给抽象定义：在资料允许时解释实际用途、适用场景，并至少给一个简短具体例子或对照；编程类可用最小代码示例，说明代码作用。课件没有的演示仅作【补充示例】或【实际应用】，不得伪造教材内容、原题或引用。总结正文适当使用 Markdown：核心结论用 **加粗**，步骤用分点，易混概念可用对照表，行内代码用反引号、完整代码用带语言的 fenced 代码块；避免过度装饰。使用 keywords 标出概念、重点和易错短语，确保原样出现在正文。保留章节和细分知识点结构，只返回要求的 JSON，不在 JSON 外输出 Markdown。'

export function keywordsFrom(raw: unknown, parts: string[]): Keyword[] {
  const terms = new Map<string, Keyword>()
  if (Array.isArray(raw)) {
    for (const item of raw) {
      const term = typeof item?.term === 'string' && item.term.trim()
      const kind = item?.kind
      if (!term || term.length > 32 || /[<>\r\n]/.test(term) || terms.has(term)) continue
      if (kind !== 'concept' && kind !== 'focus' && kind !== 'trap') continue
      if (parts.some((part) => part.includes(term))) terms.set(term, { term, kind })
      if (terms.size === 12) break
    }
  }
  return [...terms.values()]
}

// Treat keywords as literals, preferring the longest phrase starting at each position.
export function keywordRanges(text: string, keywords: Keyword[] = []) {
  const ranges: { start: number; end: number; kind: Kind }[] = []
  if (!keywords.length) return ranges
  const terms = [...keywords].filter((k) => k.term).sort((a, b) => b.term.length - a.term.length)
  for (let pos = 0; pos < text.length;) {
    const match = terms.find((k) => text.startsWith(k.term, pos))
    if (match) {
      ranges.push({ start: pos, end: pos + match.term.length, kind: match.kind })
      pos += match.term.length
    } else pos++
  }
  return ranges
}
