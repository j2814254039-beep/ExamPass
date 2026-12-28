import type { ThemeId } from '../../type/settings.ts'
import type { ReadingPrefs, PresetColor } from '../../type/reading.ts'
import { fontFamilyFor } from './reading.ts'
import type { CSSProperties } from 'react'

const loadedFonts = new Set<string>()

export async function registerCustomFont(id: string, data: ArrayBuffer) {
  const family = `exampass-font-${id}`
  if (loadedFonts.has(family) || typeof FontFace === 'undefined') return
  const face = new FontFace(family, data.slice(0))
  const loaded = await face.load()
  document.fonts.add(loaded)
  loadedFonts.add(family)
}

export function colors(theme: ThemeId, prefs?: ReadingPrefs) {
  const dark = theme === 'night' || theme === 'minimal-dark' || theme === 'steins-gate'
  const defaultColors =
    theme === 'steins-gate'
      ? { concept: '#38d996', focus: '#ff9b42', trap: '#ff6b7a' }
      : dark
        ? { concept: '#88d2ff', focus: '#ffcf75', trap: '#ffa2b7' }
        : { concept: '#00649b', focus: '#8d4b00', trap: '#b22552' }
  return { ...defaultColors, ...prefs?.colors?.[theme] }
}

export function highlightColors(theme: ThemeId, prefs?: ReadingPrefs): Record<PresetColor, string> {
  const defaults: Record<ThemeId, Record<PresetColor, string>> = {
    anime: { gold: '#ffe699', mint: '#b5f0df', rose: '#ffc7dc' },
    sakura: { gold: '#ffe7b3', mint: '#c8f2dc', rose: '#ffbfd8' },
    night: { gold: '#6b5317', mint: '#195447', rose: '#6e2845' },
    manga: { gold: '#ffd84d', mint: '#9be7c4', rose: '#ffaac5' },
    'minimal-light': { gold: '#fef08a', mint: '#bbf7d0', rose: '#fecdd3' },
    'minimal-dark': { gold: '#5c4b14', mint: '#14493a', rose: '#5e2337' },
    'steins-gate': { gold: '#6e3b0d', mint: '#124f3c', rose: '#6a1f36' },
    'steins-gate-light': { gold: '#ffe0a3', mint: '#bcebd8', rose: '#ffc9d4' },
  }
  return { ...defaults[theme], ...prefs?.highlights?.[theme] }
}

export function readingStyle(theme: ThemeId, prefs?: ReadingPrefs) {
  const palette = colors(theme, prefs)
  const hl = highlightColors(theme, prefs)
  return {
    '--read-size': (prefs?.size ?? 100) + '%',
    '--read-strength': (prefs?.strength ?? 95) + '%',
    '--read-font': fontFamilyFor(prefs?.font),
    '--key-concept': palette.concept,
    '--key-focus': palette.focus,
    '--key-trap': palette.trap,
    '--hl-gold': hl.gold,
    '--hl-mint': hl.mint,
    '--hl-rose': hl.rose,
  } as CSSProperties
}
