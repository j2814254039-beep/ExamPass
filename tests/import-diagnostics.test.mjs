import test from 'node:test'
import assert from 'node:assert/strict'
import { processJob } from '../src/api/questions.ts'
import { saveKey, setAiConfig } from '../src/api/config.ts'
import { readDiagnostics, clearDiagnostics } from '../src/features/ai/diagnostics.ts'
import { example } from '../src/features/banks/example.ts'
import { createTaskManager } from '../src/features/import/tasks.ts'

test('import distinguishes HTTP success from schema failure and rejected questions without costing extra requests', async t => {
  setAiConfig()
  await saveKey('mock-key')
  globalThis.__EXTRACTION_RULES__ = 'test'
  clearDiagnostics()
  t.after(async () => { await saveKey(''); clearDiagnostics(); delete globalThis.__EXTRACTION_RULES__ })
  const { pages, questions } = example()
  const q = questions[0]
  const job = { pages, label: 'test', templates: [], templateOnly: false }
  let content = ''
  const calls = t.mock.method(globalThis, 'fetch', async () => Response.json({
    choices: [{finish_reason:'stop', message:{ content }}],
    usage:{prompt_tokens:6751, completion_tokens:1050},
  }))
  const run = () => processJob(job, 'original', 10, '')
  content = 'private-body-invalid'
  await assert.rejects(run(), /不是合法 JSON/)
  assert.equal(readDiagnostics()[0].outcome, 'error')
  assert.equal(readDiagnostics()[0].status, 200)
  assert.equal(readDiagnostics()[0].completionTokens, 1050)
  assert.doesNotMatch(JSON.stringify(readDiagnostics()), /private-body-invalid|mock-key/)
  content = JSON.stringify({notice:'private-notice'})
  await assert.rejects(run(), /缺少有效题目列表/)
  assert.equal(readDiagnostics()[0].outcome, 'error')
  content = JSON.stringify({questions:[{...q,stem:'private-edited-original'}]})
  assert.equal((await run()).questions.length, 0)
  assert.match(readDiagnostics()[0].reason, /候选 1 题，通过校验 0 题/)
  assert.equal(readDiagnostics()[0].outcome, 'error')
  content = JSON.stringify({questions:[]})
  assert.equal((await run()).questions.length, 0)
  assert.match(readDiagnostics()[0].reason,/模型没有返回题目/)
  content = '\x60\x60\x60json\n' + JSON.stringify({questions:[q]}) + '\n\x60\x60\x60'
  assert.equal((await run()).questions.length, 1)
  assert.equal(readDiagnostics()[0].outcome, 'success')
  content = JSON.stringify({questions:[q,{...q,source:{kind:'original',refs:['not-a-page']}}]})
  assert.equal((await run()).questions.length, 1)
  assert.equal(readDiagnostics()[0].outcome, 'partial')
  assert.match(readDiagnostics()[0].reason, /候选 2 题，通过校验 1 题/)
  assert.doesNotMatch(JSON.stringify(readDiagnostics()),/private-edited-original|private-notice|not-a-page/)
  assert.equal(calls.mock.callCount(), 6)
})

test('failed imports surface validation reasons even if other files were stopped', async () => {
  const {pages} = example()
  const job = {pages,label:'test',templates:[],templateOnly:false}
  const plan = {mode:'original',strategy:'separate',count:10,split:false,notes:'',templates:[]}
  let release
  const gate = new Promise(resolve => {release = resolve})
  const manager = createTaskManager(() => {}, async () => {
    await gate
    return {questions:[],review:[{reason:'原文中未找到完整题干',refs:[]}],notice:''}
  },1,null,false,null,null)
  const id = manager.enqueue({name:'test',file:'2 files',jobs:[job,job],plan})
  manager.stop(id)
  release()
  await new Promise(r => setImmediate(r))
  const task = manager.list()[0]
  assert.equal(task.status,'stopped')
  assert.match(task.error,/原文中未找到完整题干/)
})
