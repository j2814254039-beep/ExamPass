import { noteTeachingRule, keywordRule } from '../reading/reading.ts'

const markdownLayoutRule =
  '短答自然简短，直接给结论或关键步骤，不强行套小标题、列表或表格；长答按逻辑分段，用简短小标题和列表组织，核心结论用 **重点** 形式加粗，确有易错点时用 > 易错提醒，必要时补充简洁的对比表格、带语言标注的代码块或具体例子。避免整段加粗、标题堆叠、重复结论和装饰性内容，不输出 HTML。'

export const proseFormatRule =
  '回复排版（Markdown，按篇幅自适应）：' +
  markdownLayoutRule +
  '数学表达式用 $...$ 包裹，独立公式用 $$...$$，保留分式、根号、积分上下限和上下标。不要用行内代码或代码块包裹公式。' +
  ' Markdown 只改善可读性，不得改变任务范围、事实、出处、人设或安全限制。'

export function jsonTextFieldsRule(markdownFields: string, plainFields: string) {
  return (
    'JSON 输出约束：保留既定 JSON 结构、字段名与字段类型，只返回一个合法 JSON 对象，不在 JSON 外输出 Markdown，也不用代码围栏包裹 JSON。' +
    `仅 ${markdownFields} 可使用上述排版；${plainFields} 必须保持纯文本原样，不插入标题、加粗、斜体、列表、引用块、表格、代码块、行内代码、链接或 HTML。` +
    '原题、选项、引文、答案、评分标准、出处与关键词字段一律不插入 Markdown，也不得改写原文。'
  )
}

/** Shared by batched chapter notes and optional notes returned during combined import. */
export const chapterNoteFormatRule = [
  noteTeachingRule.trim(),
  keywordRule,
  '章节笔记补充：短答与短总结自然简短，较长内容再按逻辑分段，确有易错点时用 > 易错提醒，避免整段加粗。',
  '章节笔记字段：仅 summary、topics[].content、points[].content、trap 可使用精简 Markdown；section、topics[].title、points[].title、refs、keywords.term 保持纯文本原样，code 只写纯代码或公式且不加代码围栏；保留既定 JSON 结构、原题、引文、答案与出处。',
  'keywords 只列互不重复的短术语，不要选整句或长段，不重复同一 term，避免整段涂色或把整段正文标成重点；summary、topics 与 points 不要反复复述同一考点。',
].filter(Boolean).join('\n')
