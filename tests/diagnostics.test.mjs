import test from 'node:test'
import assert from 'node:assert/strict'
import { clearDiagnostics, readDiagnostics, recordDiagnostic } from '../src/features/ai/diagnostics.ts'

class FakeStorage {
  values = new Map()
  failGet = false
  failSet = false
  failRemove = false
  getItem(key) {
    if (this.failGet) throw Error('get failed')
    return this.values.has(key) ? this.values.get(key) : null
  }
  setItem(key, value) {
    if (this.failSet) throw Error('set failed')
    this.values.set(key, String(value))
  }
  removeItem(key) {
    if (this.failRemove) throw Error('remove failed')
    this.values.delete(key)
  }
}

function installStorage(value) {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value })
  return () => {
    if (original) Object.defineProperty(globalThis, 'localStorage', original)
    else delete globalThis.localStorage
  }
}

function entry(index, overrides = {}) {
  return {
    id: 'diag-' + index,
    at: 1700000000000 + index,
    purpose: '章节整理',
    model: 'deepseek-chat',
    durationMs: 100 + index,
    outcome: 'success',
    reason: '请求完成',
    status: 200,
    inputChars: 120,
    outputChars: 80,
    maxTokens: 4096,
    finishReason: 'stop',
    promptTokens: 30,
    completionTokens: 20,
    contextChars: 500,
    sentContextChars: 400,
    ...overrides,
  }
}

test('keeps the newest 100 allowlisted diagnostics and drops every non-interface field', () => {
  const storage = new FakeStorage()
  const restore = installStorage(storage)
  try {
    clearDiagnostics()
    for (let i = 0; i <= 104; i++) {
      recordDiagnostic(entry(i, {
        outcome: i % 3 === 0 ? 'error' : i % 3 === 1 ? 'partial' : 'success',
        reason: '结果收集中',
        rawError: 'RAW_ERROR_CANARY',
        url: 'https://url-canary.invalid/private',
        prompt: 'PROMPT_CANARY',
        apiKey: 'sk-KEY_CANARY',
        body: 'BODY_CANARY',
      }))
    }

    const items = readDiagnostics()
    assert.equal(items.length, 100)
    assert.equal(items[0].id, 'diag-104')
    assert.equal(items.at(-1).id, 'diag-5')
    assert.equal(storage.values.size, 1)

    const raw = [...storage.values.values()][0]
    for (const canary of ['RAW_ERROR_CANARY', 'url-canary', 'PROMPT_CANARY', 'KEY_CANARY', 'BODY_CANARY']) {
      assert.ok(!raw.includes(canary))
    }
    const stored = JSON.parse(raw)
    assert.equal(stored.length, 100)
    assert.deepEqual(Object.keys(stored[0]).sort(), Object.keys(entry(104)).sort())
    assert.deepEqual(stored[0], {
      id: 'diag-104',
      at: 1700000000104,
      purpose: '章节整理',
      model: 'deepseek-chat',
      durationMs: 204,
      outcome: 'success',
      reason: '结果收集中',
      status: 200,
      inputChars: 120,
      outputChars: 80,
      maxTokens: 4096,
      finishReason: 'stop',
      promptTokens: 30,
      completionTokens: 20,
      contextChars: 500,
      sentContextChars: 400,
    })
  } finally {
    clearDiagnostics()
    restore()
  }
})

test('falls back to bounded memory when localStorage throws or contains invalid data', () => {
  const storage = new FakeStorage()
  const restore = installStorage(storage)
  try {
    clearDiagnostics()
    recordDiagnostic(entry(0))
    const key = [...storage.values.keys()][0]
    storage.values.set(key, '{invalid json')
    assert.deepEqual(readDiagnostics().map(item => item.id), ['diag-0'])

    clearDiagnostics()
    storage.failSet = true
    for (let i = 0; i <= 104; i++) recordDiagnostic(entry(i, { reason: '写入异常回退' }))
    const memoryItems = readDiagnostics()
    assert.equal(memoryItems.length, 100)
    assert.equal(memoryItems[0].id, 'diag-104')
    assert.equal(memoryItems.at(-1).id, 'diag-5')
    assert.equal(storage.values.size, 0)

    storage.failSet = false
    storage.failRemove = true
    clearDiagnostics()
    assert.deepEqual(readDiagnostics(), [])
    storage.failRemove = false
    clearDiagnostics()
  } finally {
    clearDiagnostics()
    restore()
  }
})

test('rejects malformed entries and handles an unavailable localStorage getter', () => {
  const storage = new FakeStorage()
  const restoreStorage = installStorage(storage)
  try {
    clearDiagnostics()
    recordDiagnostic(entry(1, { outcome: 'unknown' }))
    recordDiagnostic(entry(2, { maxTokens: Number.NaN }))
    recordDiagnostic(entry(3))
    assert.deepEqual(readDiagnostics().map(item => item.id), ['diag-3'])
  } finally {
    clearDiagnostics()
    restoreStorage()
  }

  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    get() { throw Error('storage unavailable') },
  })
  try {
    recordDiagnostic(entry(9, { reason: '无存储权限' }))
    assert.deepEqual(readDiagnostics().map(item => item.id), ['diag-9'])
    clearDiagnostics()
    assert.deepEqual(readDiagnostics(), [])
  } finally {
    if (original) Object.defineProperty(globalThis, 'localStorage', original)
    else delete globalThis.localStorage
  }

  const restore = installStorage(storage)
  try {
    clearDiagnostics()
  } finally {
    clearDiagnostics()
    restore()
  }
})
