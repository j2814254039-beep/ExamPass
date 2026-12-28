import type { KeyProps, AiConfig } from '../type/settings.ts'
import type { Data } from '../type/data.ts'
import type { AssistantState, AiProfile } from '../type/assistant.ts'
import { useState } from 'react'
import { defaultProfileFromConfig } from '../features/ai/assistant.ts'
import { DEFAULT_AI_CONFIG } from '../core/defaults.ts'
import { useAiRequest } from './useAiRequest.ts'
import { aiScope } from '../features/ai/requestState.ts'
import { setActiveKeySlot, setAiConfig, saveKey } from '../api/config.ts'
import { message } from '../shared/message.ts'
import { testAndFetchModels } from '../api/models.ts'

export function useAiProfiles({
  data,
  keys,
  update,
  onUpdateAssistant,
}: {
  data: Data
  keys: KeyProps
  update: (patch: Partial<Data>) => void
  onUpdateAssistant: (patch: Partial<AssistantState>) => void
}) {
  const ai: Partial<AiConfig> = data.ai || {}
  const [localCheckErr, setCheckErr] = useState('')
  const [newProfileName, setNewProfileName] = useState('')

  const st: AssistantState = data.assistant || {}
  const profiles: AiProfile[] = st.profiles?.length
    ? st.profiles
    : [
        {
          ...ai,
          ...defaultProfileFromConfig(
            ai.apiUrl ?? DEFAULT_AI_CONFIG.apiUrl,
            ai.model ?? DEFAULT_AI_CONFIG.model,
          ),
        },
      ]
  const activeProfileId = st.activeProfileId || profiles[0].id
  const checkTask = useAiRequest<string[]>(
    aiScope('model-check', activeProfileId, ai.apiUrl ?? DEFAULT_AI_CONFIG.apiUrl),
  )
  const testing = checkTask.state.busy,
    models = checkTask.state.value ?? []
  const checkMsg =
    !testing && !checkTask.state.error && models.length
      ? `连接成功，Key 有效（已获取 ${models.length} 个模型）`
      : ''
  const checkErr = localCheckErr || checkTask.state.error

  const updateAssistant = onUpdateAssistant

  function activate(target: AiProfile, nextAssistant: AssistantState) {
    keys.onKey(false)
    setActiveKeySlot(target.id)
    const nextAi: Partial<AiConfig> = {
      ...ai,
      apiUrl: target.apiUrl,
      model: target.model,
      temperature: target.temperature,
      frequencyPenalty: target.frequencyPenalty,
      presencePenalty: target.presencePenalty,
      rate: target.rate,
    }
    setAiConfig(nextAi)
    update({ ai: nextAi })
    updateAssistant({
      profiles: nextAssistant.profiles,
      assistantProfileId: nextAssistant.assistantProfileId,
      embeddingProfileId: nextAssistant.embeddingProfileId,
      activeProfileId: target.id,
    })
    resetCheck()
  }

  function switchProfile(id: string) {
    const target = profiles.find((p) => p.id === id)
    if (target && id !== activeProfileId) activate(target, { ...st, profiles })
  }

  async function addProfile() {
    const name = newProfileName.trim()
    if (!name) return
    const item: AiProfile = {
      id: 'p_' + crypto.randomUUID().slice(0, 8),
      name: name.slice(0, 24),
      apiUrl: ai.apiUrl ?? DEFAULT_AI_CONFIG.apiUrl,
      model: ai.model ?? DEFAULT_AI_CONFIG.model,
      temperature: ai.temperature,
      frequencyPenalty: ai.frequencyPenalty,
      presencePenalty: ai.presencePenalty,
      rate: ai.rate,
    }
    const nextProfiles = [...profiles, item]
    setNewProfileName('')
    activate(item, { ...st, profiles: nextProfiles })
  }

  async function removeProfile(id: string) {
    if (profiles.length <= 1 || id === 'default') return
    try {
      await saveKey('', id)
    } catch {
      setCheckErr('密钥未能清除，已保留配置。请重试。')
      return
    }
    const remaining = profiles.filter((p) => p.id !== id)
    const next = {
      ...st,
      profiles: remaining,
      assistantProfileId: st.assistantProfileId === id ? undefined : st.assistantProfileId,
      embeddingProfileId: st.embeddingProfileId === id ? undefined : st.embeddingProfileId,
    }
    activate(remaining[0], next)
  }

  function resetCheck() {
    checkTask.clear()
    setCheckErr('')
  }
  const updateAi = (patch: Partial<AiConfig>) => {
    if ('apiUrl' in patch) resetCheck()
    if ('apiUrl' in patch || 'model' in patch) patch.rate = undefined
    const next = { ...ai, ...patch }
    setAiConfig(next)
    const syncedProfiles = profiles.map((p) =>
      p.id === activeProfileId
        ? {
            ...p,
            apiUrl: next.apiUrl ?? DEFAULT_AI_CONFIG.apiUrl,
            model: next.model ?? DEFAULT_AI_CONFIG.model,
            temperature: next.temperature,
            frequencyPenalty: next.frequencyPenalty,
            presencePenalty: next.presencePenalty,
            rate: next.rate,
          }
        : p,
    )
    update({ ai: next })
    updateAssistant({ profiles: syncedProfiles, activeProfileId })
  }
  async function checkConnection() {
    if (testing) return
    setCheckErr('')
    await checkTask.run(async () => {
      const list = await testAndFetchModels(ai.apiUrl ?? DEFAULT_AI_CONFIG.apiUrl, activeProfileId)
      if (!list.length) throw Error('没有获取到可用模型，请检查接口地址与账号权限。')
      return list
    }, message)
  }

  return {
    ai,
    profiles,
    activeProfileId,
    newProfileName,
    setNewProfileName,
    switchProfile,
    addProfile,
    removeProfile,
    resetCheck,
    testing,
    models,
    checkErr,
    checkMsg,
    checkConnection,
    updateAi,
  }
}
