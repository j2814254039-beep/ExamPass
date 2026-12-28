import test from 'node:test'
import assert from 'node:assert/strict'
import { emptyMemory, queueRecord, switchToTextMode, attachVector, compatibleVectors, retrieveGlobal, migrationPlan, completeVectorMigration, removeRecord, editTextRecord, organizationDue, bump, migrateGlobalMemory, allRecords, unreviewed } from '../src/features/ai/globalMemory.ts'
import { unpackMemoryReply, explicitPreference } from '../src/features/ai/memoryRuntime.ts'
import { bindMemoryRuntime } from '../src/features/ai/memoryRuntime.ts'
import { switchGlobalMemoryMode, organizeGlobalMemory, undoGlobalMemoryOrganization } from '../src/api/memory.ts'
import { chatWithAssistant } from '../src/api/assistant.ts'
import { ask } from '../src/api/study.ts'
import { lookupWord } from '../src/api/dictionary.ts'
import { saveKey, setAiConfig } from '../src/api/config.ts'
import { initialData, example } from '../src/features/banks/example.ts'
import { exportBackupJson, parseBackupJson } from '../src/core/storage.ts'

const record=(id,content,bankId)=>({id,content,kind:'learning',purpose:'AI 判题',at:1,bankId})
test('three modes keep separate stores, never automatically backfill old text',()=>{
  const old=record('old','栈的操作顺序','bank1'),fresh=record('new','调度算法','bank1')
  let s=queueRecord(emptyMemory(),old)
  s=switchToTextMode(s,'hybrid')
  assert.equal(s.vectors.length,0)
  s=queueRecord(s,fresh);s=attachVector(s,fresh,[1,0],'model')
  assert.deepEqual(s.text.map(r=>r.id),['old','new'])
  assert.equal(s.vectors.length,1)
  assert.deepEqual(retrieveGlobal(s,'栈的操作顺序','bank1','model').map(r=>r.id),['old'])
  assert.ok(retrieveGlobal(s,'栈的操作顺序','bank1','model',[1,0]).some(r=>r.id==='new'))
  s=switchToTextMode(s,'text')
  s=queueRecord(s,record('off','关闭期间新增'))
  s=switchToTextMode(s,'hybrid')
  assert.deepEqual(s.vectors.map(r=>r.id),['new'])
  assert.equal(compatibleVectors(s,'changed-model').length,0)
  s=editTextRecord(s,'new','调度算法新内容')
  assert.equal(s.vectors.length,0)
  assert.equal(s.text.length,3)
  const plan=migrationPlan(s,'model')
  assert.equal(plan.length,3)
  assert.throws(()=>completeVectorMigration(s,[]),/迁移未完成/)
  s=completeVectorMigration(s,plan.map(({record:r})=>({...r,vector:[1,0],indexKey:'model'})))
  assert.equal(s.mode,'vector'); assert.equal(s.text.length,0)
  assert.throws(()=>retrieveGlobal(s,'栈','bank1','model'),/不可用/)
  assert.throws(()=>retrieveGlobal(s,'栈','bank1','changed',[1,0]),/不可用/)
  s=queueRecord(s,record('pending','纯向量待写入'))
  assert.equal(s.pending.length,1)
  assert.throws(()=>retrieveGlobal(s,'栈',undefined,'model',[1,0]),/不可用/)
  s=attachVector(s,s.pending[0],[1,0],'model')
  assert.equal(s.pending.length,0)
  s=removeRecord(s,'old'); assert.equal(s.vectors.length,3)
  s=switchToTextMode(s,'text'); assert.equal(s.text.length,3)
})
test('legacy memory migrates and both stores survive backup and use the new default persona',()=>{
  const data=initialData()
  data.assistant={vectorEnabled:true,embeddingApiUrl:'https://example.test/v1',embeddingModel:'m',memories:[{id:'legacy',content:'复习操作系统',source:'manual',at:1,vector:[1,0]}]}
  const store=migrateGlobalMemory(data.assistant)
  assert.equal(store.mode,'hybrid');assert.equal(store.text.length,1);assert.equal(store.vectors.length,1)
  data.assistant.globalMemory=store
  const restored=parseBackupJson(exportBackupJson(data))
  assert.deepEqual(restored.assistant.globalMemory.text,store.text)
  assert.equal(restored.assistant.globalMemory.vectors.length,1)
  assert.equal(restored.assistant.globalPersonaEnabled,true)
})
test('summary is stripped from business response, no raw secret or recursive housekeeping',()=>{
  const r=unpackMemoryReply('答案。<EXAMPASS_MEMORY>学习了栈；API Key: sk-example1234567890123</EXAMPASS_MEMORY>',false,{purpose:'AI 助手'})
  assert.equal(r.content,'答案。');assert.doesNotMatch(r.summary,/sk-example/)
  const structured=unpackMemoryReply('{"correct":true,"_memory_summary":"判题正确"}',true,{purpose:'AI 判题'})
  assert.deepEqual(JSON.parse(structured.content),{correct:true});assert.equal(structured.summary,'判题正确')
  assert.equal(explicitPreference('以后请先给结论'),'以后请先给结论')
  assert.equal(explicitPreference('之前记住的内容是什么？'),undefined)
  assert.equal(explicitPreference('记住 API Key abc'),undefined)
  let s=emptyMemory()
  for(let i=0;i<20;i++)s=queueRecord(s,{...record(String(i),'摘要'),kind:'event',at:Date.now()})
  assert.ok(organizationDue(s));assert.ok(!organizationDue(bump(s,{autoOrganize:false})))
})

test('runtime uses one summary per business call, respects persona switch and strict vector failure',async t=>{
  let data=initialData()
  data.assistant={globalMemory:{...emptyMemory(),autoOrganize:false},globalPersona:'耐心学姐',globalPersonaEnabled:false,
    embeddingApiUrl:'https://dashscope.aliyuncs.com/compatible-mode/v1/embeddings',embeddingModel:'qwen3.7-text-embedding-flash',embeddingProfileId:'embedding'}
  data.persona='先结论后举例'
  function bind(){ bindMemoryRuntime(data,fn=>{data={...data,assistant:fn(data.assistant||{})};bind()}) }
  bind();setAiConfig()
  await saveKey('test-chat');await saveKey('test-embedding','embedding')
  t.after(async()=>{await saveKey('');await saveKey('','embedding')})
  const calls=[];let failVector=false,vectorBudget=Infinity
  t.mock.method(globalThis,'fetch',async (url,init)=>{
    const body=JSON.parse(init.body);calls.push({url,body})
    if(url.endsWith('/embeddings'))return failVector||vectorBudget--<=0?new Response(null,{status:403}):Response.json({data:[{embedding:[1,0]}],usage:{total_tokens:3}})
    if(body.messages[0].content.includes('全局学习记忆整理助手')){
      const evidence=JSON.parse(body.messages[1].content).近期摘要.filter(r=>r.purpose==='AI 助手').map(r=>r.id)
      return Response.json({choices:[{message:{content:JSON.stringify({profile:{summary:'喜欢结论优先',style:'简洁'},records:evidence.length>=2?[{kind:'preference',content:'偏好短解释',evidenceIds:evidence}]:[]})}}]})
    }
    return Response.json({choices:[{message:{content:'示例答案<EXAMPASS_MEMORY>学习了栈的概念</EXAMPASS_MEMORY>'}}]})
  })
  const session={id:'s',title:'测试',messages:[],createdAt:0,updatedAt:0}
  assert.equal(await chatWithAssistant(data,session,'以后请先给结论'),'示例答案')
  assert.equal(calls.length,1);assert.doesNotMatch(calls[0].body.messages[0].content,/耐心学姐/)
  assert.match(calls[0].body.messages[0].content,/先结论后举例/)
  assert.ok(data.assistant.globalMemory.text.some(r=>r.kind==='preference'))
  data={...data,assistant:{...data.assistant,globalPersonaEnabled:true}};bind()
  await lookupWord('stack')
  assert.match(calls.at(-1).body.messages[0].content,/耐心学姐/)
  assert.doesNotMatch(calls.at(-1).body.messages[0].content,/先结论后举例/)
  const before=data.assistant.globalMemory.text.length
  await switchGlobalMemoryMode('hybrid')
  assert.equal(data.assistant.globalMemory.vectors.length,0)
  await chatWithAssistant(data,session,'栈的概念')
  await new Promise(r=>setTimeout(r,25))
  assert.equal(data.assistant.globalMemory.text.length,before+1)
  assert.equal(data.assistant.globalMemory.vectors.length,1)
  vectorBudget=1
  await assert.rejects(switchGlobalMemoryMode('vector'),/迁移失败/)
  assert.equal(data.assistant.globalMemory.mode,'hybrid')
  assert.equal(data.assistant.globalMemory.text.length,before+1)
  assert.ok(data.assistant.globalMemory.stagedVectors.length>=1)
  const remaining=migrationPlan(data.assistant.globalMemory,JSON.stringify(['https://dashscope.aliyuncs.com/compatible-mode/v1/embeddings','qwen3.7-text-embedding-flash',0])).filter(x=>!x.vector).length
  const oldCalls=calls.length
  vectorBudget=Infinity
  await switchGlobalMemoryMode('vector')
  assert.equal(calls.length-oldCalls,remaining)
  assert.equal(data.assistant.globalMemory.mode,'vector')
  assert.equal(data.assistant.globalMemory.text.length,0)
  assert.equal(data.assistant.globalMemory.vectors.length,before+1)
  failVector=true
  const prior=calls.length
  await assert.rejects(chatWithAssistant(data,session,'问题'),/完全向量化/)
  assert.equal(calls.length,prior+1)
  assert.ok(calls.at(-1).url.endsWith('/embeddings'))
  failVector=false
  await switchGlobalMemoryMode('text')
  assert.equal(data.assistant.globalMemory.text.length,before+1)
  const count=allRecords(data.assistant.globalMemory).length
  await organizeGlobalMemory(true)
  assert.equal(unreviewed(data.assistant.globalMemory).length,0)
  assert.ok(allRecords(data.assistant.globalMemory).length>=count)
  assert.ok(allRecords(data.assistant.globalMemory).every(r=>r.purpose!=='记忆整理'||r.kind!=='event'))
  undoGlobalMemoryOrganization()
  assert.ok(unreviewed(data.assistant.globalMemory).length>0)
})
