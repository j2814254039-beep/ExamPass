import { symbols } from './mathSymbols.ts'
import { unreadable } from '../../shared/formula.ts'

const children = (node: Element, name: string) =>
  Array.from(node.children).filter((c) => c.localName === name)
const child = (node: Element, name: string) => children(node, name)[0]
const attr = (node: Element | undefined, name: string) =>
  node && Array.from(node.attributes).find((a) => a.localName === name)?.value
const literal = (text: string) =>
  Array.from(text, (c) => {
    if (/[\ue000-\uf8ff\ufffd]/.test(c)) throw Error('Unknown glyph')
    if (/[\u3400-\u9fff]/.test(c)) return '\\text{' + c + '}'
    return symbols[c] ?? c
  }).join('')

// Office Math (OMML) describes arguments by name. Flattening descendant text
// would turn x/2 into x2 and lose the bounds of radicals and integrals.
function math(node: Element, depth = 0): string {
  if (depth > 48) throw Error('Formula too deep')
  const kind = node.localName
  const props = child(node, kind + 'Pr')
  const option = (name: string) => attr(props && child(props, name), 'val')
  const read = (n: Element) => math(n, depth + 1)
  const arg = (name: string, optional = false) => {
    const element = child(node, name)
    const result = element ? read(element) : ''
    if (!optional && !result) throw Error('Missing argument')
    return result
  }
  const script = (name: 'sup' | 'sub', optional = false) => {
    const val = arg(name, optional)
    return val ? (name === 'sub' ? '_{' : '^{') + val + '}' : ''
  }
  switch (kind) {
    case 't':
      return literal(node.textContent || '')
    case 'oMath':
    case 'r':
    case 'e':
    case 'sub':
    case 'sup':
    case 'num':
    case 'den':
    case 'deg':
    case 'lim':
    case 'fName':
    case 'box':
      return Array.from(node.children)
        .filter((c) => !c.localName.endsWith('Pr') && c.localName !== 'ctrlPr')
        .map(read)
        .join('')
    case 'f':
      if (option('type') === 'noBar') return '\\genfrac{}{}{0pt}{}{' + arg('num') + '}{' + arg('den') + '}'
      return '\\frac{' + arg('num') + '}{' + arg('den') + '}'
    case 'rad': {
      const degree = arg('deg', true)
      return '\\sqrt' + (degree ? '[' + degree + ']' : '') + '{' + arg('e') + '}'
    }
    case 'sSub':
    case 'sSup':
    case 'sSubSup':
      return (
        '{' + arg('e') + '}' + (kind !== 'sSup' ? script('sub') : '') + (kind !== 'sSub' ? script('sup') : '')
      )
    case 'nary': {
      const operator = option('chr') ?? '∫'
      const operators: Record<string, string> = {
        '∫': 'int',
        '∬': 'iint',
        '∭': 'iiint',
        '∮': 'oint',
        '∑': 'sum',
        '∏': 'prod',
        '⋃': 'bigcup',
        '⋂': 'bigcap',
      }
      if (!Object.hasOwn(operators, operator)) throw Error('Unknown operator')
      return '\\' + operators[operator] + script('sub', true) + script('sup', true) + ' ' + arg('e', true)
    }
    case 'd': {
      const delimiter = (c: string) => (c === '' ? '.' : c === '‖' ? '\\Vert ' : literal(c))
      return (
        '\\left' +
        delimiter(option('begChr') ?? '(') +
        children(node, 'e')
          .map(read)
          .join(literal(option('sepChr') ?? '|')) +
        '\\right' +
        delimiter(option('endChr') ?? ')')
      )
    }
    case 'm':
    case 'eqArr': {
      const rows =
        kind === 'm'
          ? children(node, 'mr').map((row) => children(row, 'e').map(read).join('&'))
          : children(node, 'e').map(read)
      return '\\begin{matrix}' + rows.join('\\\\') + '\\end{matrix}'
    }
    case 'func':
      return arg('fName') + ' ' + arg('e')
    case 'limLow':
    case 'limUpp':
      return '{' + arg('e') + '}' + (kind === 'limLow' ? '_{' : '^{') + arg('lim') + '}'
    case 'bar':
      return (option('pos') === 'bot' ? '\\underline' : '\\overline') + '{' + arg('e') + '}'
    case 'acc': {
      const accents: Record<string, string> = {
        '̂': 'hat',
        '⃗': 'vec',
        '̇': 'dot',
        '̈': 'ddot',
        '̃': 'tilde',
        '̅': 'bar',
      }
      const mark = accents[option('chr') ?? '̂']
      if (!mark) throw Error('Unknown accent')
      return '\\' + mark + '{' + arg('e') + '}'
    }
    default:
      throw Error('Unsupported formula')
  }
}

function officeEquation(node: Element) {
  try {
    const tex = math(node)
    return tex ? '\\(' + tex + '\\)' : unreadable
  } catch {
    return unreadable
  }
}

// Choose one representation before enumerating paragraphs. Modern Office
// often includes a fallback drawing with another copy of the same content.
export function prepareOfficeMath(xml: Document, resolve: (id: string) => string) {
  const nodes = (name: string) => Array.from(xml.getElementsByTagNameNS('*', name))
  for (const alt of nodes('AlternateContent')) {
    const choices = children(alt, 'Choice')
    const choice =
      choices.find((n) => n.getElementsByTagNameNS('*', 'oMath').length) ??
      choices.find(
        (n) =>
          n.getElementsByTagNameNS('*', 't').length ||
          n.getElementsByTagNameNS('*', 'oleObj').length ||
          n.getElementsByTagNameNS('*', 'OLEObject').length,
      ) ??
      child(alt, 'Fallback') ??
      choices[0]
    if (choice) alt.replaceWith(choice)
  }
  for (const obj of [...nodes('oMath'), ...nodes('OLEObject'), ...nodes('oleObj')]) {
    const native = obj.localName === 'oMath'
    if (!native && !/equation|mathtype|dsmt/i.test(attr(obj, 'ProgID') || attr(obj, 'progId') || '')) continue
    const result = xml.createElement('t')
    result.textContent = native ? officeEquation(obj) : resolve(attr(obj, 'id') || '') || unreadable
    if (obj.closest('p')) obj.replaceWith(result)
    else {
      const paragraph = xml.createElement('p')
      paragraph.append(result)
      obj.replaceWith(paragraph)
    }
  }
}

export function officeText(p: Element) {
  let text = ''
  for (const n of p.getElementsByTagName('*')) {
    if (n.localName === 'br' || n.localName === 'cr') text += '\n'
    if (n.localName === 'tab') text += '\t'
    if (n.localName !== 't') continue
    const value = n.textContent || ''
    const run = n.parentElement
    const props = run?.localName === 'r' ? child(run, 'rPr') : undefined
    const align = attr(props && child(props, 'vertAlign'), 'val')
    const shift = Number(attr(props, 'baseline') || 0)
    const sup = align === 'superscript' || shift > 0
    if (
      (sup || align === 'subscript' || shift < 0) &&
      /[A-Za-z0-9]$/.test(text) &&
      /^[a-zA-Z0-9+\-−]+$/.test(value.trim())
    ) {
      text =
        text.slice(0, -1) +
        '\\(' +
        text.slice(-1) +
        (sup ? '^' : '_') +
        '{' +
        literal(value.trim()) +
        '}\\)' +
        value.slice(value.trimEnd().length)
    } else text += value
  }
  return text.trim()
}
