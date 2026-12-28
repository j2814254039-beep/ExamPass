import type { ThemeId, AiConfig, TutorTemplate } from '../type/settings.ts'

export const types = {
  single_choice: '单选题',
  multiple_choice: '多选题',
  true_false: '判断题',
  fill_blank: '填空题',
  short_answer: '问答题',
  matching: '配对题',
}

export const THEMES: {
  id: ThemeId
  name: string
  desc: string
  swatches: [string, string, string]
  minimal?: boolean
  hidden?: boolean
  artFrom?: ThemeId
}[] = [
  { id: 'anime', name: '晴空物语', desc: '海蓝、云白与晴空下的纸飞机', swatches: ['#f0faff', '#006b9e', '#ffabbf'] },
  { id: 'sakura', name: '樱花手账', desc: '莓粉花影，搭配奶油色纸页', swatches: ['#fff6f2', '#ae385b', '#ffe3e7'] },
  { id: 'night', name: '星夜护眼', desc: '紫蓝夜空与月光金，适合夜间练习', swatches: ['#251f3e', '#c8b9ff', '#ffdc88'] },
  { id: 'manga', name: '学园漫画', desc: '明黄与墨黑，搭配漫画网点', swatches: ['#fffaeb', '#241e28', '#ffcf29'] },
  { id: 'minimal-light', name: '极简纯白', desc: '无二次元插画，清爽黑白极简', swatches: ['#ffffff', '#18181b', '#e4e4e7'], minimal: true },
  { id: 'minimal-dark', name: '极简暗黑', desc: '无二次元插画，纯粹深黑护眼', swatches: ['#0f1115', '#f4f4f5', '#27272a'], minimal: true },
  {
    id: 'steins-gate',
    name: '命运石之门 · 暗',
    desc: '夜间实验室 · 白大褂与辉光管',
    swatches: ['#101718', '#ff9b48', '#6be6c1'],
    hidden: true,
  },
  {
    id: 'steins-gate-light',
    name: '命运石之门 · 明',
    desc: '秋叶原白昼 · 卡其便服与实验日志',
    swatches: ['#f4efe3', '#ab4110', '#136458'],
    hidden: true,
  },
]

export const DEFAULT_AI_CONFIG: AiConfig = {
  apiUrl: 'https://api.deepseek.com/chat/completions',
  model: 'deepseek-flash',
}

export const ANSWER_MATCHES = { strict: '严格匹配', ignore_case: '忽略大小写', initial_case: '允许首字母大小写不同' } as const

export const DEFAULT_TUTOR_TEMPLATES:TutorTemplate[]=[
  {id:'hint',label:'给我一点提示',prompt:'给我一点提示，先不要说答案。',phase:'before'},
  {id:'conditions',label:'拆解题干条件',prompt:'帮我拆解一下题干的关键条件。',phase:'before'},
  {id:'reasoning',label:'分析我的思路',prompt:'我的思路哪里可以改进？',phase:'after'},
  {id:'concepts',label:'梳理核心考点',prompt:'这道题对应的核心考点是什么？',phase:'after'},
]
