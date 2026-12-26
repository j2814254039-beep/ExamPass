import { needsProseLayout } from '../../shared/proseLayout.ts'
import {MarkdownText} from '../../shared/MarkdownText.tsx'
import {markdownParts} from '../../shared/markdown.ts'
import { HighlightPaletteContext, StudyContext, highlightAttrs } from './Annotations.tsx'
import {
  fragments,
  isHexColor,
  swatches,
  type CustomHighlightColor,
  type PresetColor,
} from './annotations.ts'
import { useContext, useState, type CSSProperties } from 'react'
import { Plus, Trash2, Type, Upload } from 'lucide-react'
import { THEMES, type ThemeId } from '../../core/quiz.ts'
import {
  categories,
  FONT_PRESETS,
  fontFamilyFor,
  type Keyword,
  type Kind,
  type ReadingPrefs,
} from './reading.ts'
import { deleteFontBinary, saveFontBinary } from '../../core/storage.ts'

const loadedFonts = new Set<string>()
export async function registerCustomFont(id: string, data: ArrayBuffer) {
  const family = `exampass-font-${id}`
  if (loadedFonts.has(family) || typeof FontFace === 'undefined') return
  const face = new FontFace(family, data.slice(0))
  const loaded = await face.load()
  document.fonts.add(loaded)
  loadedFonts.add(family)
}

function colors(theme: ThemeId, prefs?: ReadingPrefs) {
  const dark = theme === 'night' || theme === 'minimal-dark' || theme === 'steins-gate'
  const defaultColors =
    theme === 'steins-gate'
      ? { concept: '#38d996', focus: '#ff9b42', trap: '#ff6b7a' }
      : dark
        ? { concept: '#88d2ff', focus: '#ffcf75', trap: '#ffa2b7' }
        : { concept: '#00649b', focus: '#8d4b00', trap: '#b22552' }
  return { ...defaultColors, ...prefs?.colors?.[theme] }
}

export function highlightColors(theme: ThemeId, prefs?: ReadingPrefs): Record<PresetColor, string> {
  const defaults: Record<ThemeId, Record<PresetColor, string>> = {
    anime: { gold: '#ffe699', mint: '#b5f0df', rose: '#ffc7dc' },
    sakura: { gold: '#ffe7b3', mint: '#c8f2dc', rose: '#ffbfd8' },
    night: { gold: '#6b5317', mint: '#195447', rose: '#6e2845' },
    manga: { gold: '#ffd84d', mint: '#9be7c4', rose: '#ffaac5' },
    'minimal-light': { gold: '#fef08a', mint: '#bbf7d0', rose: '#fecdd3' },
    'minimal-dark': { gold: '#5c4b14', mint: '#14493a', rose: '#5e2337' },
    'steins-gate': { gold: '#6e3b0d', mint: '#124f3c', rose: '#6a1f36' },
    'steins-gate-light': { gold: '#ffe0a3', mint: '#bcebd8', rose: '#ffc9d4' },
  }
  return { ...defaults[theme], ...prefs?.highlights?.[theme] }
}

export function readingStyle(theme: ThemeId, prefs?: ReadingPrefs) {
  const palette = colors(theme, prefs)
  const hl = highlightColors(theme, prefs)
  return {
    '--read-size': (prefs?.size ?? 100) + '%',
    '--read-strength': (prefs?.strength ?? 95) + '%',
    '--read-font': fontFamilyFor(prefs?.font),
    '--key-concept': palette.concept,
    '--key-focus': palette.focus,
    '--key-trap': palette.trap,
    '--hl-gold': hl.gold,
    '--hl-mint': hl.mint,
    '--hl-rose': hl.rose,
  } as CSSProperties
}

export function StudyText({ text, field, keywords, range, copy = true, code = false, prose }: {
  text: string; field: string; keywords?: Keyword[]; range?: { start: number; end: number }; copy?: boolean; code?: boolean; prose?: boolean
}) {
  const { owner, items } = useContext(StudyContext)
  const { customColors } = useContext(HighlightPaletteContext)
  const start = range?.start ?? 0, end = range?.end ?? text.length
  const visible = text.slice(start, end)
  const parts = fragments(text, field, items, keywords)
  function render(a: number, b: number) {
    if (!parts) return text.slice(a, b)
    return parts.filter(p => p.start < b && p.start + p.text.length > a).map(p => {
      const content = text.slice(Math.max(a, p.start), Math.min(b, p.start + p.text.length))
      const attrs = p.color ? highlightAttrs(p.color, customColors, p.style) : undefined
      return p.kind ? <mark key={p.start} data-kind={p.kind} {...attrs}>{content}</mark>
        : attrs ? <span key={p.start} {...attrs}>{content}</span> : content
    })
  }
  const tokens = markdownParts(visible,code)
  const formatted = tokens.some(p => p.kind !== 'text')
  const allowProse = prose ?? !/^(?:stem$|option-|left-|user-answer$|answer$|(?:point-)?title-)/.test(field)
  const readable = formatted || (allowProse && needsProseLayout(visible))
  return <span className="study-text" data-study-owner={owner} data-study-field={field}
    data-study-offset={start || undefined} data-study-raw={formatted ? visible : undefined}>
    {readable ? <MarkdownText text={visible} parts={tokens} copy={copy} prose={allowProse} render={(a,b) => render(start+a,start+b)}/> : render(start,end)}
  </span>
}

const sample: Keyword[] = [
  { term: '栈', kind: 'concept' },
  { term: '后进先出', kind: 'focus' },
  { term: '先进先出', kind: 'trap' },
]

export function ReadingSettings({
  theme,
  prefs = {},
  save,
}: {
  theme: ThemeId
  prefs?: ReadingPrefs
  save: (prefs: ReadingPrefs) => void
}) {
  const palette = colors(theme, prefs)
  const hl = highlightColors(theme, prefs)
  const customColors = prefs.customColors || []
  const customFonts = prefs.customFonts || []
  const themeName = THEMES.find((t) => t.id === theme)?.name || '当前主题'

  const [newName, setNewName] = useState('')
  const [newHex, setNewHex] = useState('#7dd3fc')
  const [newScope, setNewScope] = useState<'global' | ThemeId>('global')
  const [fontMsg, setFontMsg] = useState('')
  const [fontErr, setFontErr] = useState('')

  function addCustomColor() {
    const name = newName.trim()
    if (!name || !isHexColor(newHex)) return
    const next: CustomHighlightColor = {
      id: crypto.randomUUID().slice(0, 8),
      name: name.slice(0, 16),
      hex: newHex,
      scope: newScope,
    }
    save({ ...prefs, customColors: [...customColors, next] })
    setNewName('')
  }

  function removeCustomColor(id: string) {
    save({ ...prefs, customColors: customColors.filter((c) => c.id !== id) })
  }

  async function importFont(file?: File) {
    if (!file) return
    setFontMsg('')
    setFontErr('')
    if (file.size > 20 * 1024 * 1024) {
      setFontErr('字体文件请控制在 20 MB 以内。')
      return
    }
    if (!/\.(ttf|otf|woff2?)$/i.test(file.name)) {
      setFontErr('请选择 TTF、OTF、WOFF 或 WOFF2 字体文件。')
      return
    }
    try {
      const buf = await file.arrayBuffer()
      const id = crypto.randomUUID().slice(0, 8)
      const name = file.name.replace(/\.[^.]+$/, '').slice(0, 28)
      await registerCustomFont(id, buf)
      await saveFontBinary(id, name, buf)
      save({
        ...prefs,
        font: 'custom:' + id,
        customFonts: [...customFonts, { id, name }],
      })
      setFontMsg(`已导入并启用字体「${name}」`)
    } catch {
      setFontErr('无法加载该字体文件，请确认文件未损坏。')
    }
  }

  async function removeCurrentCustomFont() {
    if (!prefs.font?.startsWith('custom:')) return
    const id = prefs.font.slice(7)
    await deleteFontBinary(id).catch(() => {})
    save({
      ...prefs,
      font: 'system',
      customFonts: customFonts.filter((f) => f.id !== id),
    })
    setFontMsg('已移除自定义字体')
  }

  return (
    <section className="card stack reading-settings">
      <div className="between">
        <h3>
          <Type />
          阅读、字体与标注配色
        </h3>
        <button
          type="button"
          className="link"
          onClick={() =>
            save({
              ...prefs,
              size: undefined,
              strength: undefined,
              font: 'system',
              colors: { ...prefs.colors, [theme]: {} },
              highlights: { ...prefs.highlights, [theme]: {} },
            })
          }
        >
          重置阅读设置
        </button>
      </div>
      <small>调整题目、解析和资料正文。关键词与划词标注默认色均按当前主题单独保存。</small>
      <div className="read-sliders">
        {(['size', 'strength'] as const).map((key) => {
          const label = key === 'size' ? '正文字号' : '文字深浅'
          const value = prefs[key] ?? (key === 'size' ? 100 : 95)
          return (
            <label key={key}>
              <span className="between">
                {label}
                <output>{value}%</output>
              </span>
              <input
                type="range"
                aria-label={label}
                min={key === 'size' ? 85 : 70}
                max={key === 'size' ? 150 : 100}
                step="5"
                value={value}
                onChange={(e) => save({ ...prefs, [key]: Number(e.target.value) })}
              />
            </label>
          )
        })}
      </div>

      <div className="read-palette-group">
        <small>阅读字体</small>
        <div className="row font-row">
          <select
            aria-label="阅读字体"
            value={prefs.font || 'system'}
            onChange={(e) => save({ ...prefs, font: e.target.value })}
          >
            {FONT_PRESETS.map((f) => (
              <option key={f.id} value={f.id}>
                {f.label}
              </option>
            ))}
            {customFonts.map((f) => (
              <option key={f.id} value={'custom:' + f.id}>
                自定义 · {f.name}
              </option>
            ))}
          </select>
          <label className="outline picker-btn">
            <Upload size={15} />
            导入字体
            <input
              type="file"
              aria-label="导入字体文件"
              accept=".ttf,.otf,.woff,.woff2"
              onChange={(e) => {
                importFont(e.target.files?.[0])
                e.target.value = ''
              }}
            />
          </label>
          {prefs.font?.startsWith('custom:') && (
            <button
              type="button"
              className="icon"
              aria-label="删除当前自定义字体"
              onClick={removeCurrentCustomFont}
            >
              <Trash2 size={16} />
            </button>
          )}
        </div>
        {fontMsg && <small className="good">{fontMsg}</small>}
        {fontErr && <p role="alert">{fontErr}</p>}
      </div>

      <div className="read-palette-group">
        <small>AI 关键词颜色</small>
        <div className="read-palette">
          {(Object.keys(categories) as Kind[]).map((kind) => (
            <label key={kind}>
              <input
                type="color"
                aria-label={categories[kind] + '颜色'}
                value={palette[kind]}
                onChange={(e) =>
                  save({
                    ...prefs,
                    colors: { ...prefs.colors, [theme]: { ...prefs.colors?.[theme], [kind]: e.target.value } },
                  })
                }
              />
              {categories[kind]}
            </label>
          ))}
        </div>
      </div>

      <div className="read-palette-group">
        <small>划词标注默认色（随当前主题：{themeName}）</small>
        <div className="read-palette">
          {(Object.keys(swatches) as PresetColor[]).map((c) => (
            <label key={c}>
              <input
                type="color"
                aria-label={`标注${swatches[c]}颜色`}
                value={hl[c]}
                onChange={(e) =>
                  save({
                    ...prefs,
                    highlights: {
                      ...prefs.highlights,
                      [theme]: { ...prefs.highlights?.[theme], [c]: e.target.value },
                    },
                  })
                }
              />
              {swatches[c]}
            </label>
          ))}
        </div>
      </div>

      <div className="read-palette-group">
        <small>自定义标注色板（可添加多个并命名，归类到全局或当前主题）</small>
        {customColors.length > 0 && (
          <div className="row custom-color-list">
            {customColors.map((c) => {
              const scopeLabel =
                c.scope === 'global' ? '全局' : THEMES.find((t) => t.id === c.scope)?.name || c.scope
              return (
                <span key={c.id} className="custom-color-chip">
                  <span className="dot" style={{ background: c.hex }} />
                  <b>{c.name}</b>
                  <small>{scopeLabel}</small>
                  <button
                    type="button"
                    aria-label={`删除颜色 ${c.name}`}
                    onClick={() => removeCustomColor(c.id)}
                  >
                    ×
                  </button>
                </span>
              )
            })}
          </div>
        )}
        <div className="quick-color-form">
          <input
            type="color"
            aria-label="自定义色板色值"
            value={newHex}
            onChange={(e) => setNewHex(e.target.value)}
          />
          <input
            type="text"
            aria-label="自定义色板名称"
            maxLength={16}
            placeholder="颜色名称，如：公式 / 考点"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
          />
          <select
            aria-label="自定义色板归属"
            value={newScope}
            onChange={(e) => setNewScope(e.target.value as 'global' | ThemeId)}
          >
            <option value="global">全局可用</option>
            <option value={theme}>仅{themeName}</option>
          </select>
          <button type="button" className="outline" disabled={!newName.trim()} onClick={addCustomColor}>
            <Plus size={15} />
            添加颜色
          </button>
        </div>
      </div>

      <p className="read-sample">
        <StudyText field="preview" text="栈遵循后进先出，别和队列的先进先出混淆。" keywords={sample} />
      </p>
    </section>
  )
}
