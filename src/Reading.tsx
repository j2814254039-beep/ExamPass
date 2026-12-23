import { StudyContext } from './Annotations.tsx'
import { fragments } from './annotations.ts'
import { useContext, type CSSProperties } from 'react'
import { Type } from 'lucide-react'
import type { ThemeId } from './quiz.ts'
import { categories, type Keyword, type Kind, type ReadingPrefs } from './reading.ts'

function colors(theme: ThemeId, prefs?: ReadingPrefs) {
  const defaultColors =
    theme === 'night'
      ? { concept: '#88d2ff', focus: '#ffcf75', trap: '#ffa2b7' }
      : { concept: '#00649b', focus: '#8d4b00', trap: '#b22552' }
  return { ...defaultColors, ...prefs?.colors?.[theme] }
}

export function readingStyle(theme: ThemeId, prefs?: ReadingPrefs) {
  const palette = colors(theme, prefs)
  return {
    '--read-size': (prefs?.size ?? 100) + '%',
    '--read-strength': (prefs?.strength ?? 95) + '%',
    '--key-concept': palette.concept,
    '--key-focus': palette.focus,
    '--key-trap': palette.trap,
  } as CSSProperties
}

export function StudyText({ text, field, keywords }: { text: string; field: string; keywords?: Keyword[] }) {
  const { owner, items } = useContext(StudyContext)
  const parts = fragments(text, field, items, keywords)
  return (
    <span className="study-text" data-study-owner={owner} data-study-field={field}>
      {parts
        ? parts.map((p) =>
            p.kind ? (
              <mark key={p.start} data-kind={p.kind} data-highlight={p.color}>
                {p.text}
              </mark>
            ) : p.color ? (
              <span data-highlight={p.color} key={p.start}>
                {p.text}
              </span>
            ) : (
              p.text
            ),
          )
        : text}
    </span>
  )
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
  return (
    <section className="card stack reading-settings">
      <div className="between">
        <h3>
          <Type />
          阅读与关键词
        </h3>
        <button
          type="button"
          className="link"
          onClick={() => save({ colors: { ...prefs.colors, [theme]: {} } })}
        >
          重置阅读设置
        </button>
      </div>
      <small>调整题目、解析和资料正文。三种关键词颜色按主题单独保存。</small>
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
      <p className="read-sample">
        <StudyText field="preview" text="栈遵循后进先出，别和队列的先进先出混淆。" keywords={sample} />
      </p>
    </section>
  )
}
