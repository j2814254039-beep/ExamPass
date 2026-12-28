// Heuristic only: compatible endpoints can use different tokenizers and context windows.
export const structuredReplyTokens = 12000

export const inputTarget = 16000

export const outputTarget = Math.floor(structuredReplyTokens * 0.75)

export function estimateTokens(text: string) {
  let ascii = 0
  for (let i = 0; i < text.length; i++) if (text.charCodeAt(i) < 128) ascii++
  return Math.ceil(ascii / 3 + (text.length - ascii) * 1.2)
}
