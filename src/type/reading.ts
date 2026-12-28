import type { swatches } from '../features/reading/annotations.ts'
import type { ThemeId } from './settings.ts'
import type { categories } from '../features/reading/reading.ts'

// User additions are part of the normal study data, not a bounded lookup cache.
export type DictionaryAdditions = Record<string, string>

export type PresetColor = keyof typeof swatches

export type Color = PresetColor | (string & {})

export type CustomHighlightColor = {
  id: string
  name: string
  hex: string
  scope: 'global' | ThemeId
}

export type Anchor = { field: string; start: number; quote: string }

export type MarkStyle = 'fill' | 'underline'

type Revision = { text: string; color: Color; style?: MarkStyle; at: number }

export type Annotation = Revision & { id: string; anchor?: Anchor; created: number; history: Revision[] }

export type Annotations = Record<string, Annotation[]>

export type Kind = keyof typeof categories

export type Keyword = { term: string; kind: Kind }

export type CustomFontMeta = { id: string; name: string }

export type ReadingPrefs = {
  size?: number
  strength?: number
  font?: string
  customFonts?: CustomFontMeta[]
  colors?: Partial<Record<ThemeId, Partial<Record<Kind, string>>>>
  highlights?: Partial<Record<ThemeId, Partial<Record<PresetColor, string>>>>
  customColors?: CustomHighlightColor[]
}

export type ReadingRange = { start: number; end: number }

export type SelectionRect = { left: number; top: number; right: number; bottom: number }

export type TextSelection = { anchor: Anchor; rect: SelectionRect }
