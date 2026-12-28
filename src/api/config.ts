import type { AiConfig } from '../type/settings.ts'
import { DEFAULT_AI_CONFIG } from '../core/defaults.ts'
import { native, device } from './device.ts'

// Preview keys never go to disk. Installed builds delegate auth and TLS to their native host.
const sessionKeys = new Map<string, string>()

let activeProfileSlot = 'default'

let activeConfig: AiConfig = { ...DEFAULT_AI_CONFIG }

export function keyFor(slot?: string) {
  const s = slot || activeProfileSlot || 'default'
  return sessionKeys.get(s) || ''
}

export function setActiveKeySlot(slot = 'default') {
  activeProfileSlot = slot || 'default'
}

export function getActiveKeySlot() {
  return activeProfileSlot
}

export function normalizeApiUrl(raw?: string) {
  const s = (raw || '').trim().replace(/\/+$/, '')
  if (!s) return DEFAULT_AI_CONFIG.apiUrl
  if (!/^https?:\/\/[^/\s]+/i.test(s)) throw Error('接口地址需以 https:// 或 http:// 开头。')
  if (/\/chat\/completions$/i.test(s)) return s
  return s + '/chat/completions'
}

export function modelsUrl(raw?: string) {
  return normalizeApiUrl(raw).replace(/\/chat\/completions$/i, '/models')
}

export function embeddingsUrl(raw?: string) {
  const s = (raw || '').trim().replace(/\/+$/, '')
  if (!s) return normalizeApiUrl(activeConfig.apiUrl).replace(/\/chat\/completions$/i, '/embeddings')
  if (!/^https?:\/\/[^/\s]+/i.test(s)) throw Error('Embedding 接口地址需以 https:// 或 http:// 开头。')
  if (/\/embeddings$/i.test(s)) return s
  if (/\/chat\/completions$/i.test(s)) return s.replace(/\/chat\/completions$/i, '/embeddings')
  return s + '/embeddings'
}

export function setAiConfig(cfg?: Partial<AiConfig>) {
  activeConfig = {
    ...DEFAULT_AI_CONFIG,
    ...(cfg || {}),
    apiUrl: (cfg?.apiUrl || '').trim() || DEFAULT_AI_CONFIG.apiUrl,
    model: (cfg?.model || '').trim() || DEFAULT_AI_CONFIG.model,
  }
}

export function getAiConfig(): AiConfig {
  return { ...activeConfig }
}

export async function hasKey(slot?: string) {
  const s = slot || activeProfileSlot || 'default'
  if (!native) return !!sessionKeys.get(s)
  const { body, status } = await device('has', '', '', s)
  return status === 200 && body === 'true'
}

export async function saveKey(raw: string, slot?: string) {
  const value = raw.trim()
  const s = slot || activeProfileSlot || 'default'
  if (value && !/^[!-~]{6,512}$/.test(value)) throw Error('请检查密钥，不能含空格或换行。')
  if (native) {
    if ((await device('save', value, '', s)).status !== 200) throw Error('本机未能安全保存密钥，请重试。')
  } else {
    if (value) sessionKeys.set(s, value)
    else sessionKeys.delete(s)
  }
}

export function serviceOrigin(apiUrl?: string) {
  try {
    return new URL(apiUrl?.trim() || DEFAULT_AI_CONFIG.apiUrl).origin
  } catch {
    return ''
  }
}
