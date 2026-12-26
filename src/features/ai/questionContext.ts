import { citations, type DialogMessage, type Page, type Question } from '../../core/quiz.ts'

const RECENT_DIALOGUE = 8
const MAX_SOURCES = 3
const SOURCE_CHARS = 260

export type QuestionContextInput = {
  question: Question
  pages?: Page[]
  submitted?: boolean
  answers?: readonly string[]
  messages?: readonly Pick<DialogMessage, 'role' | 'content'>[]
  pendingQuestion?: string
  inputQuestion?: string
}

const textOf = (value: unknown) => (typeof value === 'string' ? value.trim() : '')

function clipped(value: string, limit: number) {
  const chars = Array.from(value)
  return chars.length > limit ? chars.slice(0, limit).join('').trimEnd() + '…' : value
}

function idLabel(id: string) {
  return id && !/[.．。]$/.test(id) ? id + '.' : id
}

function listItem(id: string, text: string) {
  const lines = textOf(text).split(/\r?\n/)
  const label = id ? `**${idLabel(id)}**` : ''
  const head = !lines[0] || lines[0] === id ? '' : (label ? ' ' : '') + lines[0]
  return `- ${label}${head}${lines
    .slice(1)
    .map((line) => `\n  ${line}`)
    .join('')}`
}

function optionItem(question: Question, id: string, text: string) {
  return question.type === 'true_false' && textOf(text) === id ? `- **${id}**` : listItem(id, text)
}

function formatAnswers(question: Question, values: readonly string[]) {
  const answers = values.map(textOf)
  if (!answers.some(Boolean)) return '（未作答）'
  if (question.type === 'short_answer') return answers.filter(Boolean).join('\n\n')
  if (question.type === 'matching') {
    return answers
      .map((value, index) => {
        const left = question.left?.[index]
        const right = question.options.find((option) => option.id === value)
        const from = left ? `**${idLabel(left.id)}** ${textOf(left.text)}` : `第 ${index + 1} 项`
        const to = value
          ? `**${idLabel(value)}**${right && textOf(right.text) !== value ? ' ' + textOf(right.text) : ''}`
          : '（未选）'
        return `- ${from} → ${to}`
      })
      .join('\n')
  }
  if (question.type === 'fill_blank') {
    return answers.map((value, index) => `- 第 ${index + 1} 空：${value || '（未填）'}`).join('\n')
  }
  return answers
    .filter(Boolean)
    .map((value) => {
      if (question.type === 'true_false') return `- **${value}**`
      const option = question.options.find((item) => item.id === value)
      return option ? `- **${idLabel(option.id)}** ${textOf(option.text)}`.trimEnd() : `- ${value}`
    })
    .join('\n')
}

function sourceBlock(page: Page, index: number) {
  const excerpt = clipped(textOf(page.text), SOURCE_CHARS)
  if (!excerpt) return ''
  const file = page.file?.replace(/\\/g, '/').split('/').filter(Boolean).pop()
  const name = [file, textOf(page.label)].filter(Boolean).join(' · ') || '资料片段'
  const quote = excerpt
    .split(/\r?\n/)
    .map((line) => `> ${line}`)
    .join('\n')
  return `**出处 ${index + 1}：${name}**\n\n${quote}`
}

/** Build display-ready Markdown for the current question only. */
export function buildQuestionContext({
  question,
  pages = [],
  submitted = false,
  answers = [],
  messages = [],
  pendingQuestion,
  inputQuestion,
}: QuestionContextInput) {
  const parts = ['# 题目上下文', '## 题干\n\n' + (textOf(question.stem) || '（题干为空）')]

  if (question.type === 'matching') {
    const left = (question.left || []).map((item) => listItem(item.id, item.text)).join('\n')
    const right = question.options.map((item) => listItem(item.id, item.text)).join('\n')
    if (left || right) {
      parts.push('## 配对信息')
      if (left) parts.push('### 配对左列\n\n' + left)
      if (right) parts.push('### 配对右列\n\n' + right)
    }
  } else {
    const options =
      question.type === 'true_false' && !question.options.length
        ? [
            { id: '正确', text: '正确' },
            { id: '错误', text: '错误' },
          ]
        : question.options
    if (options.length) {
      parts.push('## 选项\n\n' + options.map((item) => optionItem(question, item.id, item.text)).join('\n'))
    }
  }

  parts.push('## 我的作答\n\n' + formatAnswers(question, answers))

  if (submitted) {
    const reference = question.answer?.values || []
    if (reference.some((value) => textOf(value)))
      parts.push('## 参考答案\n\n' + formatAnswers(question, reference))
    const explanation = textOf(question.explanation?.text)
    if (explanation) parts.push('## 解析\n\n' + explanation)
    const sources = citations(question, pages, true).slice(0, MAX_SOURCES).map(sourceBlock).filter(Boolean)
    if (sources.length) parts.push('## 出处\n\n' + sources.join('\n\n'))
  }

  const recent = messages
    .map((message) => ({ role: message.role, content: textOf(message.content) }))
    .filter((message) => (message.role === 'user' || message.role === 'assistant') && message.content)
    .slice(-RECENT_DIALOGUE)
  if (recent.length) {
    const dialogue = recent
      .map((message) => `**${message.role === 'user' ? '我的提问' : 'AI 老师'}：**\n\n${message.content}`)
      .join('\n\n')
    parts.push('## 当前题近期对话\n\n' + dialogue)
  }

  const pending = textOf(pendingQuestion)
  const draft = textOf(inputQuestion)
  if (!submitted) parts.push('我尚未提交这道题。请提示思路，先不要直接给出最终答案。')
  if (pending || draft) {
    const questions: string[] = []
    if (pending) questions.push(`**待发送问题：**\n\n${pending}`)
    if (draft && draft !== pending) questions.push(pending ? '**输入框中的问题：**\n\n' + draft : draft)
    parts.push('## 我的问题\n\n' + questions.join('\n\n'))
  }

  return parts.join('\n\n')
}
