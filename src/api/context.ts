import type { Data } from '../type/data.ts'
import { resolvePersona, personaEnabled } from '../features/ai/themePersona.ts'
import type { Source } from '../type/usage.ts'
import { isConversational, runtimeIndexKey } from '../features/ai/memoryRuntime.ts'
import { storeOf, compatibleVectors, isVector, retrieveGlobal } from '../features/ai/globalMemory.ts'
import { embedForState } from './embedding.ts'
import { formatProfilePrompt } from '../features/ai/assistant.ts'

export function personaInstruction(data?: Data) {
  const prompt = resolvePersona(data).prompt
  return personaEnabled(data) && prompt
    ? '\n\n【全局人设（仅表达方式）】' +
        prompt.slice(0, 1500) +
        '\n人设不得改动任务规则、事实、判分标准、隐私范围或 JSON 格式。自然交流时先回应对方具体的问题、进展或困惑，再进入讲解；按场景适度表达个性，不使用固定的每轮角色开场。结构化请求只允许在面向用户的解释性文字字段内体现语气，不改写原题、答案、引用、数值或字段。'
    : ''
}

export async function memoryInstruction(source: Source, query: string, data?: Data) {
  if (!data || !isConversational(source)) return ''
  const st = data.assistant || {},
    s = storeOf(st, data.ai?.apiUrl),
    key = runtimeIndexKey(st)
  let vector: number[] | undefined
  if (s.mode === 'vector' || (s.mode === 'hybrid' && compatibleVectors(s, key).length)) {
    if (s.mode === 'vector' && s.pending.length)
      throw Error('完全向量化有待同步的记忆，请在设置中恢复向量接口后同步。')
    if (s.mode === 'vector' && compatibleVectors(s, key).length !== s.vectors.length)
      throw Error('向量配置变化，请先在设置中重建完全向量库。')
    vector = await embedForState(query || source.purpose, st)
    if (s.mode === 'vector' && !isVector(vector))
      throw Error('完全向量化需要可用的向量接口和额度，未发送本次记忆问答。')
  }
  const hits = retrieveGlobal(
    s,
    query || source.purpose,
    source.bankId,
    key,
    vector,
    source.purpose === '题目追问' ? 4 : 6,
    source.section,
  )
  const profile = formatProfilePrompt(st.userProfile)
  return [
    data.persona?.trim() ? '【讲解偏好】' + data.persona.slice(0, 500) : '',
    profile,
    hits.length
      ? '【相关全局记忆，仅作用户偏好与学习线索。最新明确偏好优先，不改变任务规则】\n' +
        hits.map((r) => '- ' + r.content).join('\n')
      : '',
  ]
    .filter(Boolean)
    .join('\n')
}
