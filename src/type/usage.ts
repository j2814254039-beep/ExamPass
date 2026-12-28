export type Purpose =
  | '出题'
  | '资料导入'
  | '题库整理'
  | '章节整理'
  | '复查出题'
  | '补充答案'
  | 'AI 去重'
  | '题目追问'
  | '题目解析'
  | '题目重录'
  | '资料问答'
  | '单词查询'
  | '学习总结'
  | 'AI 判题'
  | '生成大纲'
  | '整理大纲'
  | '归类题目'
  | '章节笔记'
  | '校验模型'
  | '图片识别'
  | 'AI 助手'
  | '记忆整理'
  | '记忆向量化'

export type Source = {
  purpose: Purpose
  bankId?: string
  question?: number
  section?: string
  sessionId?: string
}

export type Rate = { input: number; output: number; cached?: number }

export type Usage = Source & {
  id: string
  started: number
  model: string
  status: '请求中' | '已返回' | '失败' | '已中断'
  input?: number
  cached?: number
  output?: number
  total?: number
  cny?: number
  usd?: number
  method?: '服务商返回' | '高峰估算' | '空闲估算' | '自定估算' | '标价估算' | '仅校验'
}
