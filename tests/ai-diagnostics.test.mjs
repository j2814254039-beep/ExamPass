import test from 'node:test'
import assert from 'node:assert/strict'
import { saveKey, setAiConfig } from '../src/api/config.ts'
import { studyContextAsk } from '../src/api/study.ts'
import { readDiagnostics } from '../src/features/ai/diagnostics.ts'

test('material Q&A uses a bounded context, keeps partial results, and never silently repeats paid calls', async (t) => {
  const calls = []
  setAiConfig({ apiUrl: 'https://private-api.example/test-secret', model: 'test-model' })
  await saveKey('secret-auth-value')
  t.after(async () => {
    await saveKey('')
    setAiConfig()
  })
  const context = JSON.stringify({
    section: '私密章节',
    summary: '长资料。'.repeat(10000),
    topics: [{ title: '栈溢出', content: '尾部应用：看调用栈。' }],
  })
  const question = '栈溢出怎么排查？'
  let respond
  t.mock.method(globalThis, 'fetch', async (_url, init) => {
    calls.push(JSON.parse(init.body))
    return respond()
  })
  let info, cost
  const ask = (opts = {}) =>
    studyContextAsk(
      context,
      question,
      '资料问答',
      undefined,
      (row) => {
        cost = row
      },
      {
        ...opts,
        onDiagnostic: (entry) => {
          info = entry
        },
      },
    )
  const mock = (reason, content) => () =>
    Response.json({
      choices: [{ finish_reason: reason, message: { content } }],
      usage: { prompt_tokens: 3500, completion_tokens: 4096 },
    })
  respond = mock('length', '**可读部分**\n<EXAMPASS_MEMORY>隐私摘要')
  assert.equal(await ask(), '**可读部分**')
  assert.equal(info.outcome, 'partial')
  assert.equal(info.finishReason, 'length')
  assert.equal(info.completionTokens, 4096)
  assert.equal(info.contextChars, context.length)
  assert.ok(info.sentContextChars <= 12000)
  assert.equal(info.model, 'test-model')
  assert.equal(calls[0].max_tokens, 4096)
  assert.match(calls[0].messages.at(-1).content, /栈溢出/)
  assert.equal(cost.status, '已返回')
  assert.equal(calls.length, 1)
  setAiConfig({ materialReplyTokens: 8192 })
  respond = mock('stop', '续写正文')
  assert.equal(await ask({ continuation: '**可读部分**' }), '续写正文')
  assert.equal(calls[1].max_tokens, 8192)
  assert.equal(info.maxTokens, 8192)
  assert.match(calls[1].messages.at(-1).content, /可读部分/)
  assert.equal(info.outcome, 'success')
  respond = mock('length', '')
  await assert.rejects(ask(), /输出上限.*诊断编号/)
  assert.equal(info.outcome, 'error')
  assert.equal(cost.status, '失败')
  respond = mock('content_filter', '不应显示')
  await assert.rejects(ask(), /过滤/)
  respond = mock('stop', '')
  await assert.rejects(ask(), /未返回正文/)
  respond = () => new Response('provider echoed private value')
  await assert.rejects(ask(), /有效 JSON/)
  respond = () =>
    Response.json({ error: { message: 'maximum context length private value' } }, { status: 400 })
  await assert.rejects(ask(), /上下文限制/)
  assert.equal(info.status, 400)
  respond = () => {
    throw new DOMException('private value', 'TimeoutError')
  }
  await assert.rejects(ask(), /超时/)
  respond = mock('private value', [{ type: 'text', text: '精简成功' }])
  assert.equal(await ask({ compact: true }), '精简成功')
  assert.equal(info.finishReason, 'other')
  assert.ok(info.sentContextChars <= 3200)
  assert.equal(calls.at(-1).max_tokens, 8192)
  assert.equal(calls.length, 9)
  const logs = readDiagnostics()
  assert.ok(logs.some((r) => r.id === info.id))
  assert.doesNotMatch(
    JSON.stringify(logs),
    /私密章节|secret|栈溢出|私密|长资料。|private|续写正文|可读部分|隐私摘要|精简成功/,
  )
})

test('model default omits the limit only for material Q&A and invalid preferences fall back safely', async (t) => {
  const calls = []
  await saveKey('mock-key')
  t.after(async () => {
    await saveKey('')
    setAiConfig()
  })
  t.mock.method(globalThis, 'fetch', async (_url, init) => {
    calls.push(JSON.parse(init.body))
    return Response.json({ choices: [{ finish_reason: 'stop', message: { content: '回答' } }] })
  })
  setAiConfig({ materialReplyTokens: 'auto' })
  await studyContextAsk('资料', '问题', '资料问答')
  assert.equal(Object.hasOwn(calls[0], 'max_tokens'), false)
  assert.equal(readDiagnostics()[0].maxTokens, 'auto')
  await studyContextAsk('记录', '问题', '学习总结')
  assert.equal(calls[1].max_tokens, 1600)
  for (const value of [null, -10, '12345', Infinity, 1.1]) {
    setAiConfig({ materialReplyTokens: value })
    await studyContextAsk('资料', '问题', '资料问答')
    assert.equal(calls.at(-1).max_tokens, 4096)
  }
})
