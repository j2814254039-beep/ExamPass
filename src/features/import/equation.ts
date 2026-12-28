// The Equation Native stream contains MTEF 3 (Equation Editor) or 5 (MathType).
// Parse structure, never execute the embedded object or interpret its text as raw TeX.
const symbols: Record<string, string> = {
  '−': '-',
  '′': "'",
  '″': "''",
  '∫': '\\int ',
  '∑': '\\sum ',
  '∏': '\\prod ',
  '∞': '\\infty ',
  '⋅': '\\cdot ',
  '·': '\\cdot ',
  '×': '\\times ',
  '÷': '\\div ',
  '±': '\\pm ',
  '∓': '\\mp ',
  '≠': '\\ne ',
  '≤': '\\le ',
  '≥': '\\ge ',
  '→': '\\to ',
  '⇒': '\\Rightarrow ',
  '∈': '\\in ',
  α: '\\alpha ',
  β: '\\beta ',
  θ: '\\theta ',
  π: '\\pi ',
  λ: '\\lambda ',
  φ: '\\phi ',
  δ: '\\delta ',
  ε: '\\epsilon ',
  ω: '\\omega ',
  μ: '\\mu ',
  '△': '\\triangle ',
  '∂': '\\partial ',
  '…': '\\ldots ',
  '⋯': '\\cdots ',
  '∴': '\\therefore ',
  '∵': '\\because ',
  '≈': '\\approx ',
  '≡': '\\equiv ',
  '∣': '|',
  '∥': '\\Vert ',
  '∗': '*',
  '{': '\\{',
  '}': '\\}',
  '#': '\\#',
  $: '\\$',
  '%': '\\%',
  '&': '\\&',
  _: '\\_',
  '\\': '\\backslash ',
  '^': '\\hat{}',
  '~': '\\sim ',
  ' ': '\\,',
}

function character(code: number) {
  const ch = String.fromCharCode(code)
  if ((code >= 0xeb00 && code <= 0xeb08) || (code >= 0xef00 && code <= 0xef08)) return '\\,'
  if (code === 0xec07 || code === 0xec08) return '|'
  if (ch === '（' || ch === '）') return ch === '（' ? '(' : ')'
  if (symbols[ch]) return symbols[ch]
  if (code >= 0xe000 && code <= 0xf8ff) throw Error('unknown glyph ' + code.toString(16))
  if (code < 32) throw Error('control character')
  if (/[\u3400-\u9fff，。；：]/.test(ch)) return '\\text{' + ch + '}'
  return ch
}

const scripts = (sub = '', sup = '') => (sub ? '_{' + sub + '}' : '') + (sup ? '^{' + sup + '}' : '')
function template(v5: boolean, kind: number, variation: number, slots: string[]) {
  const [a = '', b = '', c = ''] = slots
  if (kind <= 7) {
    const [l, r] = [
      ['\\langle ', '\\rangle '],
      ['(', ')'],
      ['\\{', '\\}'],
      ['[', ']'],
      ['|', '|'],
      ['\\Vert ', '\\Vert '],
      ['\\lfloor ', '\\rfloor '],
      ['\\lceil ', '\\rceil '],
    ][kind]
    const left = v5 ? variation & 1 : variation !== 2,
      right = v5 ? variation & 2 : variation !== 1
    return '\\left' + (left ? l : '.') + a + '\\right' + (right ? r : '.')
  }
  if (kind === (v5 ? 10 : 13)) return '\\sqrt' + (b ? '[' + b + ']' : '') + '{' + a + '}'
  if (kind === (v5 ? 11 : 14)) return '\\frac{' + a + '}{' + b + '}'
  if (v5 ? [27, 28, 29].includes(kind) : kind === 15) return scripts(a, b)
  if (kind === (v5 ? 12 : 16)) return '\\underline{' + a + '}'
  if (kind === (v5 ? 13 : 17)) return '\\overline{' + a + '}'
  if (v5 ? kind === 15 : kind >= 21 && kind <= 26) {
    const n = v5 ? variation & 3 : ((kind - 21) % 3) + 1
    return ['', '\\int', '\\iint', '\\iiint'][n] + scripts(b, c) + ' ' + a
  }
  if (v5 ? kind === 16 : [29, 30].includes(kind)) return '\\sum' + scripts(b, c) + ' ' + a
  if (kind === (v5 ? 23 : 39)) return a + scripts(b, c)
  throw Error('template ' + kind)
}

export function equationTex(bytes: Uint8Array) {
  let pos = 5
  const v5 = bytes[0] === 5
  if (!v5 && bytes[0] !== 3) throw Error('unsupported MTEF version')
  function byte() {
    if (pos >= bytes.length) throw Error('truncated equation')
    return bytes[pos++]
  }
  function word() {
    return byte() + 256 * byte()
  }
  function number() {
    const n = byte()
    return n === 255 ? word() : n
  }
  function string() {
    while (byte() !== 0) {}
  }
  if (v5) {
    string()
    byte()
  }
  function preferences() {
    byte()
    for (let i = 0; i < 2; i++) {
      let count = byte()
      while (count > 0) {
        const n = byte()
        if (n >> 4 === 15) count--
        if ((n & 15) === 15) count--
      }
    }
    for (let n = byte(); n > 0; n--) if (number()) byte()
  }
  function list(depth: number): { tex: string; slots: string[] } {
    if (depth > 48) throw Error('equation nesting')
    const slots: string[] = []
    let tex = ''
    for (;;) {
      const tag = byte(),
        type = v5 ? tag : tag & 15
      if (type === 0) return { tex, slots }
      if (type >= 10 && type <= 14) continue
      if (type === 7) {
        const stops = byte()
        pos += 3 * stops
        continue
      }
      if (type === 8) {
        if (v5) number()
        else byte()
        byte()
        if (!v5) string()
        continue
      }
      if (type === 9) {
        const size = byte()
        pos += size === 101 ? 2 : size === 100 ? 3 : 1
        continue
      }
      if (type === 15) {
        number()
        continue
      }
      if (type === 16) {
        const flags = byte()
        pos += flags & 1 ? 8 : 6
        if (flags & 4) string()
        continue
      }
      if (type === 17) {
        number()
        string()
        continue
      }
      if (type === 18) {
        preferences()
        continue
      }
      if (type === 19) {
        string()
        continue
      }
      if (type >= 100) {
        const length = number()
        pos += length
        continue
      }
      const flags = v5 ? byte() : tag >> 4
      if (flags & 8) {
        if (word() === 0x8080) pos += 4
      }
      if (type === 1) {
        if (flags & 4) pos += 2
        const value = flags & 1 ? '' : list(depth + 1).tex
        slots.push(value)
        tex += value
      } else if (type === 2) {
        if (v5) number()
        else byte()
        const code = v5 && flags & 32 ? undefined : word()
        const fallback = !v5 ? undefined : flags & 4 ? byte() : flags & 16 ? word() : undefined
        if (code === undefined && fallback === undefined) throw Error('missing glyph')
        let ch = character(code ?? fallback!)
        if (flags & (v5 ? 1 : 2)) ch += list(depth + 1).tex
        tex += ch
      } else if (type === 3) {
        const selector = byte()
        let variation = byte()
        if (v5 && variation & 128) variation = (variation & 127) + (byte() << 8)
        byte()
        const inner = list(depth + 1)
        tex += template(v5, selector, variation, inner.slots)
      } else if (type === 4 || type === 5) {
        pos += 2
        let columns = 1
        if (type === 5) {
          byte()
          const rows = byte()
          columns = byte()
          pos += Math.ceil((rows + 1) / 4) + Math.ceil((columns + 1) / 4)
        }
        const cells = list(depth + 1).slots
        const value =
          !cells.some(Boolean) && columns > 1
            ? '\\quad '
            : '\\begin{matrix}' +
              cells.map((cell, i) => (i ? (i % columns ? '&' : '\\\\') : '') + cell).join('') +
              '\\end{matrix}'
        slots.push(value)
        tex += value
      } else if (type === 6) {
        const marks: Record<number, string> = {
          2: '^{\\cdot}',
          3: '^{\\cdot\\cdot}',
          5: "'",
          6: "''",
          7: '^{\\backprime}',
        }
        const mark = marks[byte()]
        if (!mark) throw Error('unknown accent')
        tex += mark
      } else throw Error('record ' + type)
    }
  }
  return list(0)
    .tex.trim()
    .replace(/(?:\\,){2,}/g, '\\,')
    .replace(/(\{)\\,(?=[0-9a-zA-Z])/g, '$1')
    .replace(/(?<![a-zA-Z\\])(arcsin|arccos|arctan|sin|cos|tan|cot|sec|csc|ln|log)(?=[a-zA-Z(]|\\)/g, '\\$1 ')
}
