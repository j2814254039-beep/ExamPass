import { test } from 'node:test'
import assert from 'node:assert/strict'
import { beginUsage, measure, money, onUsage, peakAt, summarize, updateUsage } from '../src/features/usage/usage.ts'
import { ask, grade } from '../src/api/study.ts'
import { saveKey, setAiConfig } from '../src/api/config.ts'
import { testAndFetchModels } from '../src/api/models.ts'
import { initialData } from '../src/features/banks/example.ts'

const api = 'https://api.deepseek.com/chat/completions'
const started = Date.parse('2026-12-23T09:00:00+08:00')
const base = { id: 'row', purpose: '出题', started, model: 'deepseek-flash', status: '已返回' }
const tokens = {
  prompt_tokens: 1000,
  completion_tokens: 200,
  prompt_cache_hit_tokens: 600,
  total_tokens: 1200,
}

test('Beijing peak boundaries, weekends and offline holidays', () => {
  for (const [date, peak] of [
    ['2026-12-23T08:59', false],
    ['2026-12-23T09:00', true],
    ['2026-12-23T12:00', false],
    ['2026-12-23T14:00', true],
    ['2026-12-23T18:00', false],
    ['2026-12-26T11:00', false],
    ['2026-10-01T11:00', false],
    ['2027-02-08T11:00', false],
  ])
    assert.equal(peakAt(Date.parse(date + ':00+08:00')), peak)
})

test('cache hits, reasoning tokens and distinct currencies are not double counted', () => {
  const flash = measure(base, api, tokens)
  assert.equal(flash.cny, 0.002424)
  assert.equal(measure({ ...base, started: started - 1 }, api, tokens).cny, 0.001212)
  assert.equal(measure({ ...base, model: 'deepseek-v4-pro' }, api, tokens).cny, 0.00918)
  const custom = measure(
    base,
    'https://test.invalid',
    {
      prompt_tokens: 1000,
      completion_tokens: 200,
      prompt_tokens_details: { cached_tokens: 600 },
      completion_tokens_details: { reasoning_tokens: 100 },
    },
    { input: 1, cached: 0.2, output: 2 },
  )
  assert.equal(custom.cny, 0.00092)
  const usd = measure(base, api, { ...tokens, currency: 'USD', cost: 0.01 })
  assert.equal(usd.usd, 0.01)
  assert.equal(money([flash, usd]), '约 ¥0.002424 + $0.01')
  assert.equal(measure(base, api, { ...tokens, cost: 0.1, currency: 'CNY' }).cny, 0.1)
  assert.equal(
    measure(base, api, { prompt_tokens: 1, completion_tokens: 0, prompt_cache_hit_tokens: 1 }).cny,
    0.00000004,
  )
})

test('unknown pricing, missing tokens, malformed records and overlapping requests', (t) => {
  assert.equal(measure(base, 'https://api.deepseek.com.invalid', tokens).cny, undefined)
  assert.equal(measure({ ...base, model: 'unknown' }, api, tokens).cny, undefined)
  assert.equal(measure(base, api, { ...tokens, prompt_cache_hit_tokens: 2000 }).cny, undefined)
  let rows = []
  t.after(
    onUsage((row) => {
      rows = updateUsage(rows, row)
    }),
  )
  const a = beginUsage({ purpose: '出题', bankId: 'a' }, base.model, api)
  const b = beginUsage({ purpose: '归类题目', bankId: 'b' }, base.model, api)
  assert.equal(summarize(rows).pending, 2)
  b(true, tokens)
  a(false)
  assert.equal(rows.length, 2)
  assert.equal(rows[1].bankId, 'b')
  assert.equal(rows[1].total, 1200)
  assert.equal(summarize(rows).unknown, 1)
  assert.equal(money(rows.slice(0, 1)), '费用未知')
})

test('ask, failed grading and model checks record usage without prompt or secrets', async (t) => {
  setAiConfig()
  await saveKey('mock-key')
  t.after(() => saveKey(''))
  const data = initialData()
  const { pages, questions } = data.banks[0]
  let rows = []
  t.after(
    onUsage((row) => {
      rows = updateUsage(rows, row)
    }),
  )
  const mock = t.mock.method(globalThis, 'fetch', async () =>
    Response.json({ usage: tokens, choices: [{ message: { content: '这是测试' } }] }),
  )
  await ask(data, questions[0], pages, [{ role: 'user', content: '敏感内容' }], false, [], 'a', 0)
  mock.mock.mockImplementation(async () =>
    Response.json({ usage: tokens, choices: [{ finish_reason: 'length' }] }),
  )
  await assert.rejects(grade(questions[5], pages, ['draft'], 'b', 5))
  mock.mock.mockImplementation(async () => Response.json({ data: [{ id: 'deepseek-flash' }] }))
  await testAndFetchModels()
  assert.deepEqual(
    rows.map((r) => [r.purpose, r.bankId, r.question]),
    [
      ['校验模型', undefined, undefined],
      ['AI 判题', 'b', 5],
      ['题目追问', 'a', 0],
    ],
  )
  assert.equal(rows[1].status, '失败')
  assert.equal(summarize(rows).tokens, 2400)
  assert.equal(summarize(rows).unknown, 0)
  assert.doesNotMatch(JSON.stringify(rows), /mock-key|敏感内容|draft|这是测试/)
})
