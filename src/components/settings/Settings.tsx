import type { KeyProps } from '../../type/settings.ts'
import type { Data } from '../../type/data.ts'
import type { AssistantState } from '../../type/assistant.ts'
import { serviceOrigin } from '../../api/config.ts'
import { native } from '../../api/device.ts'
import { RefreshCw, KeyRound, Sparkles } from 'lucide-react'
import { KeyForm, WebApiNotice } from './KeyForm.tsx'
import { AppearanceSettings } from './AppearanceSettings.tsx'
import { BackupSettings } from './BackupSettings.tsx'
import { AssistantSettings } from './AssistantSettings.tsx'
import { ModelSettings } from './ModelSettings.tsx'
import { useAiProfiles } from '../../hooks/useAiProfiles.ts'

export function Settings({
  keys,
  data,
  update,
  continueGuide,
  onUpdateAssistant,
}: {
  continueGuide?: () => void
  keys: KeyProps
  data: Data
  update: (patch: Partial<Data>) => void
  onUpdateAssistant: (patch: Partial<AssistantState>) => void
}) {
  const channel = useAiProfiles({ data, keys, update, onUpdateAssistant })
  const { profiles, activeProfileId, resetCheck, testing, checkErr, checkMsg, checkConnection } = channel
  const checkButton = (
    <button
      type="button"
      id={continueGuide ? 'guide-check' : undefined}
      className={continueGuide ? 'solid' : 'outline'}
      disabled={testing || !keys.ready}
      onClick={checkConnection}
    >
      <RefreshCw size={15} />
      {testing ? '校验中…' : '校验并获取模型'}
    </button>
  )
  const checkResult = (
    <>
      {checkMsg && (
        <p className="good" role="status">
          {checkMsg}。实际出题还需可用余额。
        </p>
      )}
      {checkErr && <p role="alert">{checkErr}</p>}
    </>
  )
  const keyForm = (
    <KeyForm
      key={activeProfileId}
      slot={activeProfileId}
      guided={!!continueGuide}
      keys={{
        ...keys,
        onKey: (value) => {
          resetCheck()
          keys.onKey(value)
        },
      }}
    />
  )
  return (
    <div className="stack">
      {continueGuide && (
        <section className="card stack intro-check">
          <h3>
            <KeyRound />
            填写并校验密钥
          </h3>
          <small>
            当前渠道 · {profiles.find((p) => p.id === activeProfileId)?.name}　{serviceOrigin(keys.apiUrl)}
          </small>
          {keyForm}
          <small>
            {keys.ready ? '密钥已保存。' : '先粘贴并保存密钥。'}校验只查询可用模型，不会发送课件。
          </small>
          <div className="row">
            {checkButton}
            <button type="button" className="outline" onClick={continueGuide}>
              {checkMsg ? '继续导入资料' : '跳过校验'}
            </button>
          </div>
          {checkResult}
          {!native && <WebApiNotice />}
        </section>
      )}
      <AppearanceSettings data={data} update={update} />
      <div className="settings-grid">
        <ModelSettings
          channel={channel}
          continueGuide={continueGuide}
          keyForm={keyForm}
          checkButton={checkButton}
          checkResult={checkResult}
        />
        <section className="card stack">
          <h3>
            <Sparkles />
            AI 讲解偏好
          </h3>
          <small>独立设置解题和总结方式，不改变 AI 的人设。</small>
          <label className="field">
            讲解偏好
            <textarea
              maxLength={500}
              rows={2}
              value={data.persona}
              onChange={(e) => update({ persona: e.target.value })}
            />
            <small>告诉 AI 你想怎么学，例如先举例，再分步骤解释。</small>
          </label>
          <small>长期学习习惯与备忘统一在下方高级 AI 设置的全局记忆中管理。</small>
        </section>
      </div>
      <AssistantSettings data={data} profiles={profiles} updateAssistant={onUpdateAssistant} />
      <BackupSettings data={data} update={update} />
    </div>
  )
}
