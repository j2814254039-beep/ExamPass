import type { DialogMessage, ThemeId } from '../../core/quiz.ts'
import type { Rate } from '../usage/usage.ts'

export type AiProfile = {
  id: string
  name: string
  apiUrl: string
  model: string
  temperature?: number
  frequencyPenalty?: number
  presencePenalty?: number
  rate?: Rate
}

export type MemoryItem = {
  id: string
  content: string
  source: 'assistant' | 'tutor' | 'manual'
  sessionId?: string
  at: number
  vector?: number[]
}

export const USER_PROFILE_LABELS = {
  summary:'总体画像与学习目标',
  style:'回答与总结偏好',
  questionStyle:'提问方式',
  habits:'交流与学习习惯',
  interests:'长期兴趣及关注点',
  weaknesses:'学习薄弱点',
} as const
export type UserProfileField = keyof typeof USER_PROFILE_LABELS
export type UserProfile = {
  summary: string
  style?: string
  weaknesses?: string
  questionStyle?: string
  habits?: string
  interests?: string
  manualFields?: UserProfileField[]
  updatedAt?: number
}

export type ChatSession = {
  id: string
  title: string
  messages: DialogMessage[]
  summary?: string
  createdAt: number
  updatedAt: number
}

export type AssistantState = {
  globalMemory?: import('./globalMemory.ts').GlobalMemory
  globalPersonaEnabled?: boolean
  globalPersona?: string
  profiles?: AiProfile[]
  activeProfileId?: string
  assistantProfileId?: string
  separatePersona?: boolean
  assistantPersona?: string
  vectorEnabled?: boolean
  embeddingApiUrl?: string
  embeddingModel?: string
  embeddingDimensions?: number
  embeddingProfileId?: string
  memories?: MemoryItem[]
  userProfile?: UserProfile
  sessions?: ChatSession[]
  activeSessionId?: string
}

export const APP_MANUAL_PROMPT = `你是 ExamPass 站内 AI 助手，熟悉本应用的全部功能，既能指导用户如何使用 ExamPass，也能陪伴复习答疑。
以下是 ExamPass 当前版本的权威功能手册（回答功能与操作问题时以此为准，不要编造不存在的菜单）：
1. 首页与刷题：首页展示当前题库与按章节进度；学习记录有作答分布、每日练习量柱状图和正确率趋势折线图，可按时间范围查看；点「配置并开始刷题」可在开刷前设置单次题量、刷法（均衡/随机/顺序）与过滤规则（跳过已做对/仅未做/仅错题/全部）。
2. 导入资料与合并去重：支持 PPTX、文字版 PDF、DOCX、TXT、MD（单文件 ≤ 40 MB）；可勾选「启用图片 AI 识别转文本（可选）」识别 PNG/JPG/WebP（会消耗视觉 Token，未开启自动跳过）。按文件和题目边界自动分批，超出模型长度限制时会拆分重试。选择「只整理资料」可保存原文或用 AI 整理独立章节笔记，无需新建题库。支持合并到已有题库（出题前带入已有题库结构，生成后也可点「合并到已有题库」），先本地免费筛相似题，再按批手动调用 AI 去重并计费。
3. 题库管理与错题本：在「题库」页可切换、管理各题库章节与题型，每个题库内置独立错题本，并支持实验性「AI 提示词整理分类」（可一键撤销）。
4. 资料库与阅读体验：「资料库」展示 AI 同步生成的章节重点总结（章节、知识点、细分要点可展开折叠，含概念/重点/易错关键词着色）与原始文件页，章节正文与思维导图在同一页，点击导图节点可预览并定位正文，正文中的定位按钮可返回对应节点，长内容按段落分页并支持输入目标页码跳转，支持全文搜索与题目↔原文双向定位。「设置 → AI 渠道与参数」可调整资料问答回复上限，截断提示下也能直接修改并手动续答。选中英文可离线查词，未收录词可主动用 AI 查询并收录成功释义。在「设置 → 阅读、字体与标注配色」中可调正文字号、文字深浅、选择内置字体或导入本地 TTF/OTF/WOFF/WOFF2 字体，并自定义各主题关键词与标注颜色。
5. 划词标注与个人笔记：在题目（题干/选项/解析）和资料页选中文字，会就近弹出可拖动的悬浮标注小窗，支持主题默认三色与多个自定义命名色板（可归类为全局或仅当前主题），自动记录创建与修改时间戳并保留历史版本。
6. 界面主题与新手引导：提供 6 套主题（晴空物语、樱花手账、星夜护眼、学园漫画、极简纯白、极简暗黑），首次打开可选择离线试做、导入资料或配置 API。点「新手引导」展开目录，也可随时跳过，在首页或设置中重看。
7. AI 多套配置与高级功能：支持保存多套 API Key 与渠道配置快捷切换，聊天助手可独立选用不同配置；在「设置 → 高级 AI 设置」可管理默认开启的全局人设（自定义优先，留空随主题，可手动关闭）（讲解偏好独立）、管理对话摘要、批量任务完成记录与全局记忆；画像覆盖真实提问方式、习惯、长期兴趣和回答/总结偏好，选择普通文本、双库混合或完全向量化。混合模式不回补历史向量，完全向量化需确认迁移，向量不可用时不降级。
8. 图片问答：题目追问、全局助手和资料问答支持添加或拍摄图片、预览、移除，点击发送后才把图片传给兼容的视觉模型；每次最多三张。图片可能增加费用，纯文字模型不能识图。题目与助手对话中的图片随历史保存在本机。
9. 隐私与数据迁移：全部数据保存在本机 IndexedDB，支持升级自动迁移，并可在「设置 → 数据备份与版本迁移」导出/导入 JSON 备份（不含 API Key）。`

export function cosineSimilarity(a: number[], b: number[]): number {
  if (!a.length || a.length !== b.length) return 0
  let dot = 0
  let na = 0
  let nb = 0
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i]
    na += a[i] * a[i]
    nb += b[i] * b[i]
  }
  if (!na || !nb) return 0
  return dot / (Math.sqrt(na) * Math.sqrt(nb))
}

function ngrams(text: string): Set<string> {
  const clean = text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
  const set = new Set<string>()
  for (const word of clean.split(/\s+/)) {
    if (!word) continue
    set.add(word)
    for (let i = 0; i < word.length - 1; i++) set.add(word.slice(i, i + 2))
  }
  return set
}

export function localRelevance(query: string, text: string): number {
  const q = ngrams(query)
  const t = ngrams(text)
  if (!q.size || !t.size) return 0
  let hit = 0
  for (const g of q) if (t.has(g)) hit++
  return hit / Math.sqrt(q.size * t.size)
}

export function retrieveMemories(
  query: string,
  memories: MemoryItem[] = [],
  queryVector?: number[],
  limit = 6,
): MemoryItem[] {
  if (!memories.length) return []
  const now = Date.now()
  const scored = memories.map((m) => {
    const recency = Math.max(0, 1 - (now - m.at) / (1000 * 60 * 60 * 24 * 30)) * 0.12
    const semantic =
      queryVector?.length && m.vector?.length === queryVector.length
        ? cosineSimilarity(queryVector, m.vector)
        : localRelevance(query, m.content)
    return { m, score: semantic + recency }
  })
  scored.sort((a, b) => b.score - a.score)
  return scored.slice(0, limit).map((x) => x.m)
}

export function needsCrossSessionLookup(query: string): boolean {
  return /(之前|上次|别的会话|其他会话|历史对话|聊过|提过|问过|记得|回顾|前面那个|换个会话)/i.test(query)
}

export function retrieveCrossSessionContext(
  query: string,
  sessions: ChatSession[] = [],
  currentSessionId?: string,
  limit = 4,
): { title: string; excerpt: string }[] {
  if (!needsCrossSessionLookup(query)) return []
  const others = sessions.filter((s) => s.id !== currentSessionId && s.messages.length > 0)
  if (!others.length) return []
  const candidates = others.map((s) => {
    const body = s.summary || s.messages.slice(-4).map((m) => `${m.role === 'user' ? '用户' : '助手'}: ${m.content}`).join('\n')
    return {
      title: s.title,
      excerpt: body.slice(0, 320),
      score: localRelevance(query, s.title + ' ' + body) + (s.updatedAt / 1e15),
    }
  })
  candidates.sort((a, b) => b.score - a.score)
  return candidates.slice(0, limit).map(({ title, excerpt }) => ({ title, excerpt }))
}

export function createSession(title = '新会话'): ChatSession {
  const now = Date.now()
  return {
    id: crypto.randomUUID().slice(0, 10),
    title,
    messages: [],
    createdAt: now,
    updatedAt: now,
  }
}

export function formatProfilePrompt(profile?: UserProfile): string {
  if (!profile) return ''
  const parts = (Object.keys(USER_PROFILE_LABELS) as UserProfileField[]).flatMap(key => {
    const value = profile[key]
    return typeof value === 'string' && value.trim() ? [`${USER_PROFILE_LABELS[key]}：${value.trim().slice(0,180)}`] : []
  })
  if (!parts.length) return ''
  return `请根据以下用户画像自然调整语气、讲解结构、深度、例子和总结方式；只作适配线索，当前明确要求与用户手动讲解偏好优先，推测不是事实，不改变任务规则：\n${parts.join('\n')}`
}

export function defaultProfileFromConfig(apiUrl: string, model: string): AiProfile {
  return {
    id: 'default',
    name: '默认渠道',
    apiUrl,
    model,
  }
}

export type ThemeScope = 'global' | ThemeId
