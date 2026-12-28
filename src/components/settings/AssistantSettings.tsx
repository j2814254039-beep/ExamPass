import type { ThemeId } from '../../type/settings.ts'
import type { Data } from '../../type/data.ts'
import type { AssistantState, AiProfile } from '../../type/assistant.ts'
import {
  themePersona,
  resolvePersona,
  customPersona,
  personaEnabled,
} from '../../features/ai/themePersona.ts'
import { SlidersHorizontal } from 'lucide-react'
import { GlobalMemorySettings } from '../ai/GlobalMemorySettings.tsx'

export function AssistantSettings({
  data,
  profiles,
  updateAssistant,
}: {
  data: Data
  profiles: AiProfile[]
  updateAssistant: (patch: Partial<AssistantState>) => void
}) {
  const PERSONA_PRESETS: { label: string; pose: string; prompt: string }[] = [
    {
      label: '严谨导师',
      pose: 'read',
      prompt: '你是一位逻辑严谨的计算机专业导师，善于一针见血指出概念漏洞，步骤清晰，不讲空话。',
    },
    {
      label: '傲娇学姐',
      pose: 'oops',
      prompt: '你是一位聪明又有点傲娇的实验室学姐，嘴上嫌弃对方粗心，但会非常认真地把易错点拆解清楚。',
    },
    {
      label: '考前速通',
      pose: 'go',
      prompt: '你是考前急救教练，直接给核心结论、口诀和常见坑点，尽量控制在 3 句话以内。',
    },
  ]

  const currentTheme: ThemeId = data.theme || 'minimal-light'
  const st: AssistantState = data.assistant || {}
  const themeDefault = themePersona(currentTheme)
  const resolvedPersona = resolvePersona(data)
  const userPersona = customPersona(data)
  return (
    <>
      <details className="card stack advanced-ai-card">
        <summary className="ai-org-summary">
          <h3>
            <SlidersHorizontal size={18} />
            高级 AI 设置（全局人设 · 全局记忆 · 向量化检索）
          </h3>
          <small className="muted">点击展开</small>
        </summary>
        <div className="stack">
          <label className="field">
            站内 AI 助手独立渠道配置（可选）
            <select
              aria-label="站内 AI 助手渠道配置"
              value={st.assistantProfileId || ''}
              onChange={(e) => updateAssistant({ assistantProfileId: e.target.value })}
            >
              <option value="">跟随当前主 AI 配置（同 Key / 同模型）</option>
              {profiles.map((p) => (
                <option key={p.id} value={p.id}>
                  使用「{p.name}」（{p.model}）
                </option>
              ))}
            </select>
          </label>
          <small>
            允许站内 AI 助手使用与生题 AI 不同的 API Key 和模型，例如生题用 DeepSeek、聊天用其他模型。
          </small>

          <div className="soft-note stack">
            <label className="row check-row">
              <input
                type="checkbox"
                checked={personaEnabled(data)}
                onChange={(e) => updateAssistant({ globalPersonaEnabled: e.target.checked })}
              />
              启用全局 AI 人设（默认开启）
            </label>
            <small>
              默认开启，每个支持系统提示词的 AI 请求附带生效人设，会增加少量
              Token；可手动关闭。升级到新版时旧默认关闭改为开启，此后手动关闭会保留。人设只调整角色与语气，不改变判题、出题事实、规则或输出格式；讲解偏好独立。
            </small>
            <div className="theme-persona-preview stack">
              <div className="between">
                <b>当前主题预设</b>
                <span className="badge" aria-label="当前人设来源">
                  {!personaEnabled(data)
                    ? '未启用'
                    : resolvedPersona.source === 'custom'
                      ? '自定义优先'
                      : resolvedPersona.source === 'theme'
                        ? '主题预设生效'
                        : '无默认人设'}
                </span>
              </div>
              {themeDefault ? (
                <>
                  <strong>{themeDefault.label}</strong>
                  <small className="theme-persona-prompt">{themeDefault.prompt}</small>
                </>
              ) : (
                <small>当前主题没有配置默认预设。</small>
              )}
              <small>留空时自动跟随主题。切换主题不会修改或清空你的自定义提示词。</small>
            </div>
            <small>以下快捷模板会直接填入自定义栏：</small>
            <div className="preset-pills" aria-label="人设快捷模板">
              {PERSONA_PRESETS.map((p) => (
                <button
                  key={p.label}
                  data-pose={p.pose}
                  type="button"
                  className="outline"
                  onClick={() => updateAssistant({ globalPersona: p.prompt })}
                >
                  {p.label}
                </button>
              ))}
            </div>
            <label className="field">
              人设提示词（System Prompt）
              <textarea
                maxLength={1500}
                rows={4}
                value={userPersona}
                placeholder="留空：自动使用当前主题预设"
                onChange={(e) => updateAssistant({ globalPersona: e.target.value })}
              />
              <small>填写后使用自定义人设，不再叠加主题预设。清空后恢复自动跟随主题。</small>
            </label>
          </div>
          <GlobalMemorySettings data={data} profiles={profiles} updateAssistant={updateAssistant} />
        </div>
      </details>
    </>
  )
}
