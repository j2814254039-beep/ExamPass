import { test } from 'node:test'
import assert from 'node:assert/strict'
import { example } from '../src/features/banks/example.ts'
import { exportBackupJson, migrateData, parseBackupJson, SCHEMA_VERSION } from '../src/core/storage.ts'

test('migrateData upgrades legacy v1 data without losing banks, progress, or interrupted usage', () => {
  const legacyBank = example()
  legacyBank.entries = { 0: { saved: true, draft: ['B'] } }
  const legacy = {
    banks: [legacyBank],
    active: 'non-existent-id',
    persona: '简洁讲解',
    usage: [{ id: 'u1', at: 1, purpose: '提取题目', status: '请求中' }],
  }
  const migrated = migrateData(legacy)
  assert.equal(migrated.schemaVersion, SCHEMA_VERSION)
  assert.equal(migrated.banks.length, 1)
  assert.equal(migrated.banks[0].entries[0].saved, true)
  assert.equal(migrated.active, legacyBank.id)
  assert.deepEqual(migrated.banks[0].run.ids,[0])
  assert.deepEqual(migrated.banks[0].entries[0].draft,['B'])
  assert.equal(migrated.banks[0].rounds,undefined)
  assert.deepEqual(migrated.materials, [])
  assert.equal(migrated.usage?.[0].status, '已中断')
})

test('exportBackupJson and parseBackupJson roundtrip and reject malformed backups', () => {
  const data = migrateData({
    banks: [example()],
    active: 'sample',
    reading: {
      font: 'serif',
      customColors: [{ id: 'c1', name: '公式', hex: '#66ccff', scope: 'global' }],
    },
  })
  const raw = exportBackupJson(data)
  const restored = parseBackupJson(raw)
  assert.equal(restored.schemaVersion, SCHEMA_VERSION)
  assert.equal(restored.reading?.font, 'serif')
  assert.equal(restored.reading?.customColors?.[0].name, '公式')

  assert.throws(() => parseBackupJson('not json'), /JSON/)
  assert.throws(() => parseBackupJson('{"foo":1}'), /备份文件/)
  assert.throws(() => parseBackupJson('{"banks":[]}'), /备份文件/)
  assert.throws(() => parseBackupJson(JSON.stringify({app:'其他应用',schemaVersion:SCHEMA_VERSION,data:{banks:[example()]}})), /备份文件/)
  assert.throws(() => parseBackupJson(JSON.stringify({app:'ExamPass',schemaVersion:SCHEMA_VERSION,data:{banks:[]}})), /没有可恢复/)
  assert.throws(() => parseBackupJson(JSON.stringify({app:'ExamPass',schemaVersion:SCHEMA_VERSION,data:{banks:[{}]}})), /损坏/)
  assert.throws(() => parseBackupJson(JSON.stringify({app:'ExamPass',schemaVersion:SCHEMA_VERSION+1,data:{banks:[example()]}})), /更新版本/)

  assert.equal(parseBackupJson(JSON.stringify({banks:[example()],active:'sample'})).banks[0].id,'sample')
  assert.throws(() => parseBackupJson(JSON.stringify({banks:[{questions:[null]}],active:'sample'})),/损坏/)
  const legacy = parseBackupJson(JSON.stringify({
    app:'ExamPass',schemaVersion:2,data:{schemaVersion:2,banks:[example()],active:'sample'}
  }))
  assert.equal(legacy.schemaVersion, SCHEMA_VERSION)
  assert.equal(legacy.banks[0].id, 'sample')
})

test('user dictionary additions persist in backups without the old 100 entry cap', () => {
  const data = migrateData({banks: [example()], dictionaryAdditions: Object.fromEntries(
    Array.from({length: 135}, (_, i) => ['WORD'+i, '释义'+i])
  )})
  const restored = parseBackupJson(exportBackupJson(data))
  assert.equal(Object.keys(restored.dictionaryAdditions).length, 135)
  assert.equal(restored.dictionaryAdditions.word0, '释义0')
  assert.equal(restored.dictionaryAdditions.word134, '释义134')
})

test('enabled legacy study memo is migrated without truncating its text or reintroducing duplicate memo',()=>{
  const memo='优先解释、再举例。'.repeat(65)
  const data=migrateData({banks:[example()],memory:memo,remember:true})
  assert.equal(data.remember,false)
  assert.equal(data.memory,memo)
  assert.ok(data.assistant.globalMemory.text.length>=2)
  const restored=parseBackupJson(exportBackupJson(data))
  assert.equal(restored.assistant.globalMemory.text.length,data.assistant.globalMemory.text.length)
  const inactive=migrateData({banks:[example()],memory:'旧未启用备忘',remember:false})
  assert.equal(inactive.assistant.globalMemory.text.length,0)
  assert.equal(inactive.memory,'旧未启用备忘')
})
