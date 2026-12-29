import test from 'node:test'
import assert from 'node:assert/strict'
import { setImmediate as tick } from 'node:timers/promises'
import { activeConnections, AiCancelled, stopAllConnections, stopConnection } from '../src/features/ai/connections.ts'
import { saveKey, setAiConfig } from '../src/api/config.ts'
import { studyContextAsk } from '../src/api/study.ts'
import { createEmbedding } from '../src/api/embedding.ts'
import { testAndFetchModels } from '../src/api/models.ts'
import { recognizeImageToText } from '../src/api/images.ts'
import { createTaskManager } from '../src/features/import/tasks.ts'
import { generateChapterNotes } from '../src/api/chapters.ts'
import { example } from '../src/features/banks/example.ts'
import { onUsage } from '../src/features/usage/usage.ts'
import { readDiagnostics } from '../src/features/ai/diagnostics.ts'

async function intercept(t) {
  setAiConfig()
  await saveKey('test-only')
  const calls = []
  t.mock.method(globalThis, 'fetch', (_, {signal}) => new Promise((resolve, reject) => {
    calls.push({signal, resolve})
    signal.addEventListener('abort', () => reject(signal.reason), {once:true})
  }))
  t.after(async () => {
    stopAllConnections()
    await saveKey('')
    setAiConfig()
  })
  return calls
}

test('web cancellation aborts only the selected connection, clears busy state and preserves a distinct diagnostic', async t => {
  const calls = await intercept(t)
  const rows = []
  t.after(onUsage(row=>rows.push(row)))
  const ask = () => studyContextAsk('本章资料', '问题', '资料问答')
  const answer = ask()
  const models = testAndFetchModels()
  await tick()
  const target = activeConnections().find(group=>group.row.purpose==='资料问答')
  stopConnection(target.row.id)
  await assert.rejects(answer,AiCancelled)
  assert.equal(calls.filter(c=>c.signal.aborted).length,1)
  assert.equal(rows.at(-1).status,'已中断')
  assert.equal(readDiagnostics()[0].outcome,'cancelled')
  calls.find(c=>!c.signal.aborted).resolve(Response.json({data:[{id:'a'}]}))
  assert.deepEqual(await models,['a'])
  assert.equal(activeConnections().length,0)
  const retry = ask()
  await tick()
  stopConnection(target.row.id)
  assert.equal(calls.at(-1).signal.aborted,false)
  calls.at(-1).resolve(Response.json({choices:[{message:{content:'答案'}}]}))
  assert.equal(await retry,'答案')
})

test('cancel all covers OCR, model validation and embeddings without a silent fallback', async t => {
  const calls=await intercept(t)
  const promises=[recognizeImageToText('data:image/png;base64,AA==','example.png'),testAndFetchModels(),createEmbedding('demo')]
  await tick()
  assert.equal(calls.length,3)
  stopAllConnections()
  await Promise.all(promises.map(p=>assert.rejects(p,AiCancelled)))
  assert.ok(calls.every(c=>c.signal.aborted))
  assert.equal(activeConnections().length,0)
})

test('stop a parallel import immediately, skip queued jobs and retry with fresh connections',async t=>{
  const calls=await intercept(t)
  globalThis.__EXTRACTION_RULES__="测试"
  t.after(()=>{delete globalThis.__EXTRACTION_RULES__})
  const jobs=Array.from({length:4},(_,i)=>({pages:[{id:'P'+i,text:'测试',file:i+'.txt'}],label:i+'.txt',templates:[]}))
  const manager=createTaskManager(()=>{},undefined,2,null,true,null,null)
  const id=manager.enqueue({name:'测试',file:'测试',plan:{mode:'original',count:4,notes:'',templates:[]},jobs})
  await tick()
  assert.equal(calls.length,2)
  assert.equal(activeConnections()[0].count,2)
  manager.stop(id)
  await tick()
  assert.equal(manager.list()[0].status,'stopped')
  assert.equal(calls.length,2)
  assert.ok(calls.every(c=>c.signal.aborted))
  manager.retry(id)
  await tick()
  assert.equal(calls.length,4)
  stopAllConnections()
  await tick()
  assert.equal(manager.list()[0].status,'stopped')
  assert.equal(activeConnections().length,0)
})

test('parallel chapter generation stops without persisting fallback notes or requesting later chapters',async t=>{
  const calls=await intercept(t)
  const bank=example()
  const questions=bank.questions.map((q,i)=>({...q,section:'第'+i+'章'}))
  const notes=generateChapterNotes(questions,bank.pages,bank.name,bank.id)
  await tick()
  assert.equal(calls.length,3)
  stopConnection(activeConnections()[0].row.id)
  await assert.rejects(notes,AiCancelled)
  assert.equal(calls.length,3)
  assert.ok(calls.every(c=>c.signal.aborted))
  assert.equal(activeConnections().length,0)
})

test('Windows bridge cancels only the original ID and ignores late replies', async t => {
  const sent=[]
  let reply
  const previous=globalThis.examReply
  const chrome=globalThis.chrome
  t.after(()=>{globalThis.chrome=chrome;globalThis.examReply=previous})
  globalThis.chrome={webview:{
    postMessage(raw){sent.push(JSON.parse(raw))},
    addEventListener(_,fn){reply=data=>fn({data:JSON.stringify(data)})},
  }}
  const {device}=await import('../src/api/device.ts?win')
  const controller=new AbortController()
  const pending=device('models','','','','',controller.signal)
  controller.abort()
  await assert.rejects(pending,AiCancelled)
  assert.deepEqual(sent[1],{action:'cancel',id:sent[0].id})
  const retry=device('models')
  reply({id:sent[0].id,status:200,body:'old'})
  reply({id:sent[2].id,status:200,body:'new'})
  assert.equal((await retry).body,'new')
})
