import type { useAiProfiles } from '../../hooks/useAiProfiles.ts'
import { DEFAULT_AI_CONFIG } from '../../core/defaults.ts'
import { native } from '../../api/device.ts'
import { KeyRound, Trash2, Plus, ShieldCheck } from 'lucide-react'
import { ReplyLimitField } from '../ai/ReplyLimitField.tsx'
import { RateSettings } from '../usage/RateSettings.tsx'

export function ModelSettings({
  channel,
  continueGuide,
  keyForm,
  checkButton,
  checkResult,
}: {
  channel: ReturnType<typeof useAiProfiles>
  continueGuide?: () => void
  keyForm: React.ReactNode
  checkButton: React.ReactNode
  checkResult: React.ReactNode
}) {
  const {
    ai,
    profiles,
    activeProfileId,
    newProfileName,
    setNewProfileName,
    switchProfile,
    addProfile,
    removeProfile,
    models,
    updateAi,
  } = channel
  const CHANNEL_PRESETS: { label: string; apiUrl: string; model: string }[] = [
    { label: 'DeepSeek', apiUrl: 'https://api.deepseek.com/chat/completions', model: 'deepseek-flash' },
    { label: 'OpenAI', apiUrl: 'https://api.openai.com/v1/chat/completions', model: 'gpt-4o-mini' },
    {
      label: 'OpenRouter',
      apiUrl: 'https://openrouter.ai/api/v1/chat/completions',
      model: 'openai/gpt-4o-mini',
    },
    {
      label: '硅基流动',
      apiUrl: 'https://api.siliconflow.cn/v1/chat/completions',
      model: 'Qwen/Qwen2.5-7B-Instruct',
    },
  ]

  const parseNum = (raw: string): number | undefined => {
    const trimmed = raw.trim()
    if (!trimmed) return undefined
    const n = Number(trimmed)
    return Number.isFinite(n) ? n : undefined
  }
  return (
    <>
      <section className="card stack">
        <div className="between">
          <h3>
            <KeyRound />
            AI 渠道与参数
          </h3>
          <button
            type="button"
            className="link"
            onClick={() =>
              updateAi({
                apiUrl: DEFAULT_AI_CONFIG.apiUrl,
                model: DEFAULT_AI_CONFIG.model,
                materialReplyTokens: undefined,
                temperature: undefined,
                frequencyPenalty: undefined,
                presencePenalty: undefined,
              })
            }
          >
            恢复默认
          </button>
        </div>
        <div className="profile-bar stack">
          <div className="row">
            <select
              aria-label="切换 AI 配置套组"
              value={activeProfileId}
              onChange={(e) => switchProfile(e.target.value)}
            >
              {profiles.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}（{p.model}）
                </option>
              ))}
            </select>
            {activeProfileId !== 'default' && profiles.length > 1 && (
              <button
                type="button"
                className="icon"
                aria-label="删除当前配置套组"
                onClick={() => removeProfile(activeProfileId)}
              >
                <Trash2 size={16} />
              </button>
            )}
          </div>
          <div className="row">
            <input
              type="text"
              aria-label="新配置名称"
              maxLength={24}
              placeholder="新增一套 Key 配置，如：聊天专用"
              value={newProfileName}
              onChange={(e) => setNewProfileName(e.target.value)}
            />
            <button type="button" className="outline" disabled={!newProfileName.trim()} onClick={addProfile}>
              <Plus size={15} />
              新增配置
            </button>
          </div>
        </div>
        {!continueGuide && keyForm}
        <small>
          {native
            ? '点服务商名称可切换接口和模型。切换前请删除旧密钥，再填写新服务商的密钥。'
            : '网页版使用 DeepSeek 官方服务，首次使用保留默认设置即可。'}
        </small>
        <div className="preset-pills" aria-label="快捷渠道预设">
          {CHANNEL_PRESETS.filter((p) => native || p.label === 'DeepSeek').map((p) => (
            <button
              key={p.label}
              type="button"
              className="outline"
              onClick={() => updateAi({ apiUrl: p.apiUrl, model: p.model })}
            >
              {p.label}
            </button>
          ))}
        </div>
        <label className="field">
          接口地址（API URL）
          <input
            type="url"
            readOnly={!native}
            value={ai.apiUrl ?? DEFAULT_AI_CONFIG.apiUrl}
            placeholder="https://api.deepseek.com/chat/completions 或 /v1"
            onChange={(e) => updateAi({ apiUrl: e.target.value })}
          />
          <small>
            这是接收密钥和 AI 请求的地址。
            {native ? '只填写你信任的服务商提供的地址。' : '网页版已固定，无需填写。'}
          </small>
        </label>
        <label className="field">
          模型名称（Model）
          <div className="row">
            <input
              type="text"
              value={ai.model ?? DEFAULT_AI_CONFIG.model}
              placeholder="例如 deepseek-flash、gpt-4o-mini"
              onChange={(e) => updateAi({ model: e.target.value })}
            />
            {!continueGuide && checkButton}
          </div>
          <small>
            决定由哪个 AI 回答，速度和价格可能不同。「校验并获取模型」只查询可用模型，不会发送课件。
          </small>
        </label>
        {!continueGuide && checkResult}
        <ReplyLimitField
          value={ai.materialReplyTokens}
          onChange={(materialReplyTokens) => updateAi({ materialReplyTokens })}
        />
        {models.length > 0 && (
          <label className="field">
            选择已获取的模型（{models.length} 个）
            <select
              value={
                models.includes(ai.model ?? DEFAULT_AI_CONFIG.model)
                  ? (ai.model ?? DEFAULT_AI_CONFIG.model)
                  : ''
              }
              onChange={(e) => {
                if (e.target.value) updateAi({ model: e.target.value })
              }}
            >
              <option value="">点击从列表中选用模型…</option>
              {models.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
            <small>选中后会替换上方模型名称，下一次 AI 请求就会使用它。</small>
          </label>
        )}
        <RateSettings key={JSON.stringify([ai.apiUrl, ai.model])} rate={ai.rate} update={updateAi} />
        <small>以下三项影响 AI 的表达方式。留空使用模型默认值，部分模型可能忽略这些设置。</small>
        <div className="ai-param-grid">
          <label className="field">
            温度 (0~2)
            <input
              type="number"
              min={0}
              max={2}
              step={0.1}
              placeholder="默认"
              value={ai.temperature ?? ''}
              onChange={(e) => updateAi({ temperature: parseNum(e.target.value) })}
            />
            <small>越低越稳定，越高越灵活。提取原题时建议留空或调低。</small>
          </label>
          <label className="field">
            重复惩罚 (-2~2)
            <input
              type="number"
              min={-2}
              max={2}
              step={0.1}
              placeholder="默认"
              value={ai.frequencyPenalty ?? ''}
              onChange={(e) => updateAi({ frequencyPenalty: parseNum(e.target.value) })}
            />
            <small>正值减少用词重复，负值鼓励重复。专业术语较多时建议留空。</small>
          </label>
          <label className="field">
            话题惩罚 (-2~2)
            <input
              type="number"
              min={-2}
              max={2}
              step={0.1}
              placeholder="默认"
              value={ai.presencePenalty ?? ''}
              onChange={(e) => updateAi({ presencePenalty: parseNum(e.target.value) })}
            />
            <small>正值鼓励引入新话题，负值让回答更贴近已有话题。复习时建议留空。</small>
          </label>
        </div>
        <p className="muted">
          <ShieldCheck size={17} /> 「恢复默认」重置接口、模型、单价和上面三项参数，保留密钥与学习记录。
        </p>
      </section>
    </>
  )
}
