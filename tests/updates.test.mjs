import { test } from 'node:test'
import assert from 'node:assert/strict'
import { updateKey, repositories, isNewer, loadUpdates, versionURL, installerURL } from '../src/features/updates/updates.ts'
import { publishedVersion } from '../src/api/updates.ts'
import { saveKey } from '../src/api/config.ts'
import { testAndFetchModels } from '../src/api/models.ts'

test('installer links use only validated versions and the official package paths', () => {
  assert.equal(installerURL('1.2.3','android'), 'https://orzzz.ltd/exampass/ExamPass-1.2.3-android.apk')
  assert.equal(installerURL('1.2.3','windows'), 'https://orzzz.ltd/exampass/ExamPass-1.2.3-windows-x64.exe')
  for (const version of ['../1.2.3', '1.2.3?x', '1.2.3#', '01.2.3', 'https://example.invalid']) {
    assert.throws(()=>installerURL(version,'android'))
  }
})
test('compare published versions numerically, no downgrade or invalid releases', () => {
  assert.ok(isNewer('0.10.0', '0.9.9'))
  assert.ok(isNewer('1.0.0', '0.99.9'))
  assert.ok(isNewer('0.4.12', '0.4.2'))
  for (const value of ['0.4.1', '0.3.9', '1.2', '01.3.1', '2.0.0-beta', '1.2.3/anything', null]) {
    assert.equal(isNewer(value, '0.4.1'), false)
  }
})
test('check on each launch by default, retaining previous explicit opt-outs and skipped releases', () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  let saved = null
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key) => {
        assert.equal(key, updateKey)
        return saved
      },
    },
  })
  try {
    assert.equal(loadUpdates().auto, true)
    saved = JSON.stringify({ auto: true, attempt: Date.now(), latest: '1.2.3', skipped: '1.2.3' })
    assert.deepEqual(loadUpdates(), { auto: true, skipped: '1.2.3' })
    saved = JSON.stringify({ auto: false, skipped: 'oops' })
    assert.deepEqual(loadUpdates(), { auto: false, skipped: '' })
    saved = 'invalid'
    assert.equal(loadUpdates().auto, true)
  } finally {
    if (original) Object.defineProperty(globalThis, 'localStorage', original)
    else delete globalThis.localStorage
  }
})
test('installed hosts allow both exact repository links', async () => {
  const { readFileSync } = await import('node:fs')
  for (const path of ['android/MainActivity.java', 'windows/ExamPass.cs']) {
    const source = readFileSync(path, 'utf8')
    for (const url of Object.values(repositories)) assert.ok(source.includes(JSON.stringify(url)))
  }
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
test('announcement dismissal is specific to installed version and release notes accompany the current version',async()=>{
 const {shouldShowAnnouncement}=await import('../src/features/updates/updates.ts')
 const {releaseFor}=await import('../src/features/updates/releaseNotes.ts')
 const {readFileSync}=await import('node:fs')
 const version=JSON.parse(readFileSync('package.json','utf8')).version
 assert.ok(releaseFor(version))
 assert.ok(shouldShowAnnouncement({auto:false,skipped:''},version))
 assert.equal(shouldShowAnnouncement({auto:false,skipped:'',announcementDismissed:version},version),false)
 assert.ok(shouldShowAnnouncement({auto:false,skipped:'',announcementDismissed:'0.5.1'},version))
})
