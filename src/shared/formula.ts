export const unreadable = '【公式未识别，请核对原页】'

export function damagedText(text: unknown) {
  return typeof text === 'string' && (text.includes(unreadable) || /[\uFFFD\u0008\u000c]/.test(text))
}
