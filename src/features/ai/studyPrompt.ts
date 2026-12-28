import type { ChapterNote } from '../../type/materials.ts'

export const summaryQuestion = '分析当前范围的答题情况，归纳薄弱点，给出优先复习任务。'

// Copy the current material (including the end of long chapters), not the provider payload.
function readableMaterial(context: string) {
  let note: ChapterNote
  try {
    note = JSON.parse(context)
  } catch {
    return context
  }
  if (!note?.section || !Array.isArray(note.topics)) return context
  const lines = ['# ' + note.section, note.summary]
  for (const topic of note.topics) {
    if (!topic || typeof topic.title !== 'string' || (topic.points != null && !Array.isArray(topic.points)))
      return context
    lines.push('## ' + topic.title, topic.content)
    for (const point of topic.points ?? []) {
      if (!point || typeof point.title !== 'string') return context
      lines.push('### ' + point.title, point.content)
    }
  }
  if (note.trap) lines.push('## 易错提醒', note.trap)
  if (note.code) lines.push('## 示例', note.code)
  return lines.filter(Boolean).join('\n\n')
}

export function studyPrompt(
  context: string,
  question: string,
  purpose: '资料问答' | '学习总结',
  turn?: { question: string; answer: string },
) {
  if (purpose === '学习总结') return [summaryQuestion, '## 学习记录', context].join('\n\n')
  return [
    '请依据下面的学习资料回答我的问题。资料不足时请说明，补充示例请单独标明。',
    '## 我的问题',
    question.trim() || turn?.question || '请梳理这份资料的重点，举例说明具体应用。',
    '## 学习资料',
    readableMaterial(context),
    turn &&
      (question.trim() ? '## 上一轮提问\n' + turn.question + '\n\n' : '') + '## 已有回答\n' + turn.answer,
  ]
    .filter(Boolean)
    .join('\n\n')
}
