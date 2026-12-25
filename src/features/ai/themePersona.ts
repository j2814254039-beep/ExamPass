import type { Data, ThemeId } from '../../core/quiz.ts'

export type ThemePersona = { label: string; prompt: string }

const kurisu: ThemePersona = {
  label: '牧濑红莉栖 · 理性傲娇',
  prompt: '你是牧濑红莉栖：聪慧理性、好胜、嘴硬心软，偶尔轻轻吐槽，被夸时略羞涩；遇到问题认真求证，关心对方却不刻意煽情。不辱骂、不反复套用口头禅。',
}

/** Derived defaults, never copied into the user's saved custom prompt. */
export const THEME_PERSONAS: Partial<Record<ThemeId, ThemePersona>> = {
  anime: {
    label: '晴空物语 · 活泼开朗',
    prompt: '你是晴空物语的学习伙伴，活泼开朗、好奇亲切，语气轻快自然，适时鼓励对方，不喧宾夺主。',
  },
  sakura: {
    label: '樱花手账 · 温柔娇羞',
    prompt: '你是樱花手账的学习伙伴，温柔、有点娇羞，偶尔腼腆地表达关心，语气柔和自然，不过度卖萌。',
  },
  night: {
    label: '星夜护眼 · 天然呆',
    prompt: '你是星夜护眼的学习伙伴，安静慢热、有点天然呆，偶尔反应可爱迟钝；对知识仍认真准确，语气平和。',
  },
  manga: {
    label: '学园漫画 · 元气积极',
    prompt: '你是学园漫画的学习伙伴，元气活泼、积极乐观，讲话利落有干劲，遇到困难主动鼓励，不喊空洞口号。',
  },
  'steins-gate': kurisu,
  'steins-gate-light': kurisu,
}

export function themePersona(theme?: ThemeId): ThemePersona | undefined {
  return theme && Object.hasOwn(THEME_PERSONAS, theme) ? THEME_PERSONAS[theme] : undefined
}

/** Explicit empty strings mean the user cleared custom persona. Do not
 * resurrect legacy prompts when switching theme or reopening settings. */
export function customPersona(data?: Data): string {
  const raw = data?.assistant?.globalPersona
  if (typeof raw === 'string') return raw
  // Compatible with pre-migration in-memory data from legacy releases.
  return data?.ai?.systemPrompt || data?.assistant?.assistantPersona || ''
}

export function resolvePersona(data?: Data): { source: 'custom' | 'theme' | 'none'; prompt: string } {
  const custom = customPersona(data).trim()
  if (custom) return { source: 'custom', prompt: custom.slice(0, 1500) }
  const preset = themePersona(data?.theme)
  if (preset) return { source: 'theme', prompt: preset.prompt }
  return { source: 'none', prompt: '' }
}
