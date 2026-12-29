import { modelsUrl, getAiConfig, getActiveKeySlot, keyFor } from './config.ts'
import { native } from './device.ts'
import { beginUsage } from '../features/usage/usage.ts'
import { fetchModels } from './transport.ts'

export async function testAndFetchModels(apiUrl?: string, slot?: string): Promise<string[]> {
  const endpoint = modelsUrl(apiUrl ?? getAiConfig().apiUrl)
  const useSlot = slot || getActiveKeySlot()
  if (!native && !keyFor(useSlot)) throw Error('请先保存 API Key。')
  const finish = beginUsage({ purpose: '校验模型' }, '', endpoint)
  try {
    const models = await fetchModels(endpoint, useSlot, finish.signal)
    finish(models.length > 0)
    return models
  } catch (e) {
    finish(false)
    throw e
  }
}
