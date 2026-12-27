import type { Bank } from '../../core/quiz.ts'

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
export type Source = { purpose: Purpose; bankId?: string; question?: number; section?: string; sessionId?: string }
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
export const accountOf = (bank: Bank) => bank.usageId ?? bank.id

// Beijing holiday periods from the State Council calendars. Outside these years
// the offline estimate uses the weekly schedule until a new calendar is added.
const holidays: Record<number, number[][]> = {
  2026: [
    [101, 103],
    [215, 223],
    [404, 406],
    [501, 505],
    [619, 621],
    [925, 927],
    [1001, 1007],
  ],
  2027: [
    [101, 103],
    [205, 213],
    [403, 405],
    [501, 505],
    [609, 609],
    [915, 915],
    [1001, 1007],
  ],
}
export function peakAt(timestamp: number) {
  const bj = new Date(timestamp + 8 * 3600000)
  const hour = bj.getUTCHours()
  const date = (bj.getUTCMonth() + 1) * 100 + bj.getUTCDate()
  return (
    bj.getUTCDay() % 6 !== 0 &&
    ((hour >= 9 && hour < 12) || (hour >= 14 && hour < 18)) &&
    !holidays[bj.getUTCFullYear()]?.some(([start, end]) => date >= start && date <= end)
  )
}

function count(n: unknown) {
  return typeof n === 'number' && Number.isSafeInteger(n) && n >= 0 ? n : undefined
}
function price(n: unknown) {
  return typeof n === 'number' && Number.isFinite(n) && n >= 0 ? n : undefined
}
const round = (n: number) => Math.round(n * 1e10) / 1e10

export function measure(record: Usage, endpoint: string, raw: unknown, custom?: Rate): Usage {
  if (record.purpose === '校验模型') return { ...record, method: '仅校验' }
  if (!raw || typeof raw !== 'object') return record
  const u = raw as Record<string, unknown>
  const detail = u.prompt_tokens_details as { cached_tokens?: unknown } | undefined
  let input = count(u.prompt_tokens ?? u.input_tokens)
  const embedding = record.purpose === '记忆向量化'
  if (embedding && input === undefined) input = count(u.total_tokens)
  const output = count(u.completion_tokens ?? u.output_tokens) ?? (embedding && input !== undefined ? 0 : undefined)
  let cached = count(u.prompt_cache_hit_tokens ?? detail?.cached_tokens)
  const miss = count(u.prompt_cache_miss_tokens)
  if (input === undefined && cached !== undefined && miss !== undefined) input = cached + miss
  if (input !== undefined && miss !== undefined && miss <= input) cached ??= input - miss
  const total =
    count(u.total_tokens) ?? (input !== undefined && output !== undefined ? input + output : undefined)
  const parsed = { ...record, input, cached, output, total }
  const origin = new URL(endpoint).origin
  const currency = String(u.currency ?? u.cost_currency ?? '').toUpperCase()
  const cost = price(u.cost)
  if (cost !== undefined && (currency === 'CNY' || currency === 'RMB'))
    return { ...parsed, cny: cost, method: '服务商返回' }
  if (cost !== undefined && (currency === 'USD' || (!currency && origin === 'https://openrouter.ai')))
    return { ...parsed, usd: cost, method: '服务商返回' }
  if (
    input === undefined ||
    output === undefined ||
    (cached ?? 0) > input ||
    (miss ?? 0) > input ||
    (cached !== undefined && miss !== undefined && cached + miss !== input)
  )
    return parsed

  const peak = peakAt(record.started)
  let rate: Rate | undefined = custom
  if (!rate && origin === 'https://api.deepseek.com') {
    // https://api-docs.deepseek.com/zh-cn/quick_start/pricing/ — CNY per million tokens, 2026-12-23.
    if (['deepseek-flash', 'deepseek-v4-flash', 'deepseek-v4-flash-vision-exp'].includes(record.model))
      rate = peak ? { input: 2, cached: 0.04, output: 8 } : { input: 1, cached: 0.02, output: 4 }
    if (record.model === 'deepseek-v4-pro')
      rate = peak ? { input: 9, cached: 0.3, output: 27 } : { input: 4.5, cached: 0.15, output: 13.5 }
  }
  const host=new URL(endpoint).hostname
  const ali=embedding&&(host==='dashscope.aliyuncs.com'||host.endsWith('.maas.aliyuncs.com'))
  if(!rate&&ali){
    // Alibaba Cloud Model Studio published rates per million input tokens, 2026-12-24.
    // Estimate original list price, not actual deductions from a free quota.
    if(record.model==='qwen3.7-text-embedding-flash')rate={input:.125,output:0}
    if(['qwen3.7-text-embedding','text-embedding-v4'].includes(record.model))rate={input:.5,output:0}
  }
  if (!rate || price(rate.input) === undefined || price(rate.output) === undefined) return parsed
  const hits = cached ?? 0
  const cny = round(
    ((input - hits) * rate.input + hits * (price(rate.cached) ?? rate.input) + output * rate.output) / 1e6,
  )
  return { ...parsed, cny, method: custom ? '自定估算' : ali ? '标价估算' : peak ? '高峰估算' : '空闲估算' }
}

let notify: ((item: Usage) => void) | undefined
export function onUsage(fn: (item: Usage) => void) {
  notify = fn
  return () => {
    if (notify === fn) notify = undefined
  }
}

// One immutable context per outgoing request, even when several imports overlap.
export function beginUsage(source: Source, model: string, endpoint: string, custom?: Rate) {
  const entry: Usage = { ...source, id: crypto.randomUUID(), started: Date.now(), model, status: '请求中' }
  notify?.(entry)
  return (ok: boolean, raw?: unknown) => {
    const finished: Usage = { ...entry, status: ok ? '已返回' : '失败' }
    let row = finished
    try {
      row = measure(finished, endpoint, raw, custom)
    } catch {
      // Billing metadata must not invalidate a usable answer.
    }
    notify?.(row)
    return row
  }
}

export function updateUsage(rows: Usage[], item: Usage) {
  return [item, ...rows.filter((row) => row.id !== item.id)]
}

export function summarize(rows: Usage[]) {
  let cny = 0,
    usd = 0,
    hasCny = false,
    hasUsd = false,
    unknown = 0,
    pending = 0,
    tokens = 0,
    estimated = false
  for (const row of rows) {
    if (row.status === '请求中') {
      pending++
      continue
    }
    if (row.method === '仅校验') continue
    tokens += row.total ?? 0
    if (row.cny !== undefined) {
      cny += row.cny
      hasCny = true
    } else if (row.usd !== undefined) {
      usd += row.usd
      hasUsd = true
    } else unknown++
    if (row.method?.includes('估算')) estimated = true
  }
  return { cny: round(cny), usd: round(usd), hasCny, hasUsd, unknown, pending, tokens, estimated }
}

export function money(rows: Usage[]) {
  const s = summarize(rows)
  const fmt = (n: number) =>
    n > 0 && n < 1e-8
      ? '<0.00000001'
      : n.toLocaleString('en-US', {
          minimumFractionDigits: 2,
          maximumFractionDigits: 8,
          useGrouping: false,
        })
  const amounts = [s.hasCny && '¥' + fmt(s.cny), s.hasUsd && '$' + fmt(s.usd)].filter(Boolean).join(' + ')
  if (!amounts) return s.pending ? '请求中' : s.unknown ? '费用未知' : '¥0.00'
  return (s.estimated ? '约 ' : '') + amounts + (s.unknown ? '（部分）' : '')
}
export function charge(row: Usage) {
  if (row.status === '请求中') return '请求中'
  return row.method === '仅校验' ? '仅校验' : money([row])
}
