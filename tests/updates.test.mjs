import { test } from 'node:test'
import assert from 'node:assert/strict'
import { due, interval, isNewer, loadUpdates, publishedVersion, versionURL } from '../src/features/updates/updates.ts'
import { saveKey, testAndFetchModels } from '../src/features/ai/ai.ts'

test('compare published versions numerically, no downgrade or invalid releases', () => {
  assert.ok(isNewer('0.10.0', '0.9.9'))
  assert.ok(isNewer('1.0.0', '0.99.9'))
  assert.ok(isNewer('0.4.12', '0.4.2'))
  for (const value of ['0.4.1', '0.3.9', '1.2', '01.3.1', '2.0.0-beta', '1.2.3/anything', null]) {
    assert.equal(isNewer(value, '0.4.1'), false)
  }
})
test('checks require opt-in and are throttled after attempts even when offline', () => {
  const now = Date.now()
  assert.equal(due(loadUpdates(), now), false)
  const prefs = { ...loadUpdates(), auto: true, attempt: now }
  assert.equal(due(prefs, now + interval - 1), false)
  assert.equal(due(prefs, now + interval), true)
})
test('request a fixed public version file without credentials or release-controlled links', async (t) => {
  const request = t.mock.method(globalThis, 'fetch', async (url, config) => {
    assert.equal(url, 'https://orzzz.ltd/exampass/version.json')
    assert.equal(config.credentials, 'omit')
    assert.equal(config.redirect, 'error')
    assert.equal(config.referrerPolicy, 'no-referrer')
    assert.equal(config.body, undefined)
    assert.equal(config.headers, undefined)
    return Response.json({ version: '0.4.2', url: 'https://example.invalid/' })
  })
  assert.equal(await publishedVersion(), '0.4.2')
  for (const res of [
    new Response('oops', { status: 404 }),
    new Response('<html>'),
    Response.json({ version: 'a' }),
    Response.json({ version: '1.2.3', data: 'x'.repeat(1024) }),
  ]) {
    request.mock.mockImplementation(async () => res)
    await assert.rejects(publishedVersion())
  }
  await saveKey('placeholder')
  await assert.rejects(testAndFetchModels(versionURL + '?'), /下载站/)
  assert.equal(request.mock.calls.length, 5)
  await saveKey('')
})
