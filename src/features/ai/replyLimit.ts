import type { ReplyLimit } from '../../type/settings.ts'

export const replyLimits = [1024, 1600, 2048, 4096, 8192, 16384, 32768, 65536]

export const defaultReplyLimit = 4096

// 'auto' omits the API parameter. The provider may still impose its own default.
export function materialReplyLimit(value: unknown): ReplyLimit {
  if (value === 'auto') return value
  return typeof value === 'number' && replyLimits.includes(value) ? value : defaultReplyLimit
}

export function limitLabel(value: ReplyLimit) {
  return value === 'auto' ? '跟随模型默认值' : value.toLocaleString('zh-CN') + ' tokens'
}
