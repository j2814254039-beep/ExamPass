import { test } from 'node:test'
import assert from 'node:assert/strict'
import { example, initialData } from '../src/features/banks/example.ts'
import {
  setActiveKeySlot,
  saveKey,
  hasKey,
  normalizeApiUrl,
  modelsUrl,
  embeddingsUrl,
  setAiConfig,
} from '../src/api/config.ts'
import { recognizeImageToText } from '../src/api/images.ts'
import { createEmbedding } from '../src/api/embedding.ts'
import { ask, grade } from '../src/api/study.ts'
import { processJob } from '../src/api/questions.ts'
import { testAndFetchModels } from '../src/api/models.ts'
test('DeepSeek request boundary and failure responses', async (t) => {
  setAiConfig()
  const { pages, questions } = example()
  const [q] = questions
  const data = initialData()
  data.memory = 'private-note'
  const mock = t.mock.method(globalThis, 'fetch', async (url, config) => {
    assert.equal(url, 'https://api.deepseek.com/chat/completions')
    assert.equal(config.redirect, 'error')
    assert.ok(!config.body.includes('private-note'))
    assert.ok(!config.body.includes('test-token'))
    return Response.json({ choices: [{ message: { content: '提示' } }] })
  })
  assert.equal(await hasKey(), false)
  await saveKey('test-token')
  const reply = await ask(data, q, pages, [{ role: 'user', content: '提示' }], false, [])
  assert.equal(reply, '提示')
  const body = mock.mock.calls[0].arguments[1].body
  assert.ok(body.includes('[P12]') && !body.includes('[P32]') && !body.includes('[P13]'))
  globalThis.__EXTRACTION_RULES__ = 'test'
  const content = JSON.stringify({ questions: [questions[2], q], review: [], notice: '' })
  mock.mock.mockImplementation(async () => Response.json({ choices: [{ message: { content } }] }))
  const result = await processJob(
    { pages, templates: [], templateOnly: false, label: 'Test' },
    'original',
    5,
    '',
  )
  assert.equal(result.questions.length, 1)
  assert.equal(result.questions[0].source.kind, 'original')
  mock.mock.mockImplementation(async () => new Response(null, { status: 401 }))
  await assert.rejects(grade(questions[5], pages, ['abc']), /API Key/)
  await saveKey('')
  assert.equal(await hasKey(), false)
})

test('custom AI channel URL, model, sampling params and system persona prompt', async (t) => {
  assert.equal(normalizeApiUrl('https://api.openai.com/v1/'), 'https://api.openai.com/v1/chat/completions')
  assert.equal(
    normalizeApiUrl('https://openrouter.ai/api/v1/chat/completions'),
    'https://openrouter.ai/api/v1/chat/completions',
  )
  assert.throws(() => normalizeApiUrl('ftp://bad.example.com'), /https:\/\/ 或 http:\/\//)

  const { pages, questions } = example()
  const [q] = questions
  const data = initialData()
  data.ai = {
    apiUrl: 'https://api.openai.com/v1',
    model: 'gpt-4o-mini',
    temperature: 0.6,
    frequencyPenalty: 0.3,
    presencePenalty: 0.2,
    systemPrompt: '你是傲娇猫娘指导老师，回答精准简洁。',
  }
  data.assistant = {globalPersonaEnabled:true,globalPersona:data.ai.systemPrompt}
  setAiConfig(data.ai)
  await saveKey('custom-token')

  let seenUrl = ''
  let seenPayload = null
  t.mock.method(globalThis, 'fetch', async (url, config) => {
    seenUrl = url
    seenPayload = JSON.parse(config.body)
    return Response.json({ choices: [{ message: { content: '自定义渠道回复' } }] })
  })

  const reply = await ask(data, q, pages, [{ role: 'user', content: '给点思路' }], false, [])
  assert.equal(reply, '自定义渠道回复')
  assert.equal(seenUrl, 'https://api.openai.com/v1/chat/completions')
  assert.equal(seenPayload.model, 'gpt-4o-mini')
  assert.equal(seenPayload.temperature, 0.6)
  assert.equal(seenPayload.frequency_penalty, 0.3)
  assert.equal(seenPayload.presence_penalty, 0.2)
  assert.equal(seenPayload.thinking, undefined)
  assert.match(seenPayload.messages[0].content, /傲娇猫娘指导老师/)

  assert.equal(modelsUrl('https://api.openai.com/v1'), 'https://api.openai.com/v1/models')
  assert.equal(modelsUrl('https://api.deepseek.com/chat/completions'), 'https://api.deepseek.com/models')
  assert.equal(embeddingsUrl('https://api.siliconflow.cn/v1'), 'https://api.siliconflow.cn/v1/embeddings')
  assert.equal(embeddingsUrl('https://api.openai.com/v1/embeddings'), 'https://api.openai.com/v1/embeddings')
  assert.equal(embeddingsUrl('https://api.openai.com/v1/chat/completions'), 'https://api.openai.com/v1/embeddings')

  t.mock.method(globalThis, 'fetch', async (url, config) => {
    assert.equal(url, 'https://api.openai.com/v1/models')
    assert.equal(config.method, 'GET')
    return Response.json({ data: [{ id: 'gpt-4o-mini' }, { id: 'gpt-4o' }] })
  })
  const fetched = await testAndFetchModels('https://api.openai.com/v1')
  assert.deepEqual(fetched, ['gpt-4o', 'gpt-4o-mini'])

  t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 401 }))
  await assert.rejects(testAndFetchModels('https://api.openai.com/v1'), /API Key 无效/)

  setAiConfig()
  await saveKey('')
})

test('a new channel or embedding key never silently borrows the default credential',async t=>{

 await saveKey('sample-default','default')
 setActiveKeySlot('separate')
 const mock=t.mock.method(globalThis,'fetch',async()=>Response.json({data:[]}))
 try{
   assert.equal(await hasKey(),false)
   await assert.rejects(testAndFetchModels(),/保存 API Key/)
   await assert.rejects(recognizeImageToText('data:,','test.png'),/API Key/)
   assert.equal(await createEmbedding('sample',{slot:'embedding'}),undefined)
   assert.equal(mock.mock.callCount(),0)
   await saveKey('sample-other')
   await testAndFetchModels()
   assert.equal(mock.mock.calls[0].arguments[1].headers.Authorization,'Bearer sample-other')
   await saveKey('')
   assert.equal(await hasKey(),false)
 }finally{
   setActiveKeySlot()
   await saveKey('')
 }
})
