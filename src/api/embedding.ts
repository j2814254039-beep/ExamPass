import { AiCancelled } from '../features/ai/connections.ts'
import type { AssistantState } from '../type/assistant.ts'
import { cleanMemory, isVector } from '../features/ai/globalMemory.ts'
import type { RequestOverride } from '../type/api.ts'
import { getAiConfig, getActiveKeySlot, keyFor, embeddingsUrl } from './config.ts'
import { native } from './device.ts'
import { beginUsage } from '../features/usage/usage.ts'
import { sendCompletion } from './transport.ts'

export async function embedForState(text: string, st: AssistantState) {
  if (!st.embeddingApiUrl?.trim()) return undefined
  try {
    return await createEmbedding(cleanMemory(text, 2000), {
      apiUrl: st.embeddingApiUrl,
      model: st.embeddingModel || 'text-embedding-3-small',
      dimensions: st.embeddingDimensions,
      slot: st.embeddingProfileId || 'embedding',
    })
  } catch (error) {
    if (error instanceof AiCancelled) throw error
    return undefined
  }
}

export async function createEmbedding(
  input: string,
  opts?: { model?: string; apiUrl?: string; dimensions?: number; slot?: string },
  override?: RequestOverride,
): Promise<number[] | undefined> {
  const model = (opts?.model || '').trim() || 'text-embedding-3-small'
  const rawUrl = (opts?.apiUrl || '').trim() || override?.config?.apiUrl || getAiConfig().apiUrl
  const useSlot = opts?.slot || override?.slot || getActiveKeySlot()
  if (!native && !keyFor(useSlot)) return undefined
  const endpoint = embeddingsUrl(rawUrl)
  const finish = beginUsage({ purpose: '记忆向量化' }, model, endpoint)
  let ok = false
  let usage: unknown
  try {
    const reqBody: Record<string, unknown> = { model, input: input.slice(0, 2000), encoding_format: 'float' }
    if (typeof opts?.dimensions === 'number' && Number.isInteger(opts.dimensions) && opts.dimensions > 0) {
      reqBody.dimensions = opts.dimensions
    }
    const body = await sendCompletion(endpoint, JSON.stringify(reqBody), useSlot, finish.signal)
    const parsed = JSON.parse(body) as { data?: { embedding?: number[] }[]; usage?: unknown }
    usage = parsed.usage
    const vec = parsed.data?.[0]?.embedding
    if (isVector(vec)) {
      ok = true
      return vec
    }
  } catch (error) {
    if (error instanceof AiCancelled) throw error
    return undefined
  } finally {
    finish(ok, usage)
  }
  return undefined
}
