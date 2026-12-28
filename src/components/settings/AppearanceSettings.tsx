import type { ThemeId, AnswerMatch } from '../../type/settings.ts'
import type { Data } from '../../type/data.ts'
import { THEMES, ANSWER_MATCHES } from '../../core/defaults.ts'
import { Palette } from 'lucide-react'
import { TutorTemplateSettings } from './TutorTemplateSettings.tsx'
import { ReadingSettings } from '../reading/ReadingSettings.tsx'

export function AppearanceSettings({ data, update }: { data: Data; update: (patch: Partial<Data>) => void }) {
  const currentTheme: ThemeId = data.theme || 'minimal-light'
  return (
    <>
      <section className="card stack">
        <h3>
          <Palette />
          界面主题风格
        </h3>
        <div className="theme-grid">
          {THEMES.filter((t) => !t.hidden || data.steinsGateUnlocked || currentTheme === t.id).map((t) => (
            <button
              key={t.id}
              data-art={t.id}
              type="button"
              className={currentTheme === t.id ? 'theme-card active' : 'theme-card'}
              aria-pressed={currentTheme === t.id}
              onClick={() => update({ theme: t.id })}
            >
              <span className="theme-scene" aria-hidden="true" />
              <span className="swatches" aria-hidden="true">
                {t.swatches.map((c, i) => (
                  <span key={i} style={{ background: c }} />
                ))}
              </span>
              <strong>{t.name}</strong>
              <small>{t.desc}</small>
            </button>
          ))}
        </div>
        <label className="row check-row">
          <input
            type="checkbox"
            checked={data.decorations !== false}
            onChange={(e) => update({ decorations: e.target.checked })}
          />
          显示角色贴纸和主题背景
        </label>
        <small>关闭后保留主题配色，隐藏插画。主题和下方偏好会自动保存在本机。</small>
      </section>
      <section className="card stack">
        <h3>作答与判题</h3>
        <label className="field">
          文本匹配方式（填空题）
          <select
            value={data.answerMatch ?? 'strict'}
            onChange={(e) => update({ answerMatch: e.target.value as AnswerMatch })}
          >
            {Object.entries(ANSWER_MATCHES).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <small>
          仅影响文本填空；选择、判断、配对仍按正确选项判题。首字母模式仅忽略第一个英文字母的大小写。
        </small>
      </section>
      <TutorTemplateSettings
        templates={data.tutorTemplates}
        save={(tutorTemplates) => update({ tutorTemplates })}
      />
      <ReadingSettings theme={currentTheme} prefs={data.reading} save={(reading) => update({ reading })} />
    </>
  )
}
