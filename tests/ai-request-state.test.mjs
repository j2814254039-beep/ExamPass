import {test} from 'node:test'
import assert from 'node:assert/strict'
import {aiScope,clearAiRequest,getAiRequest,runAiRequest,subscribeAiRequest} from '../src/features/ai/requestState.ts'
import {createTaskManager} from '../src/features/import/tasks.ts'

test('scope survives unmount, claims atomically, and keeps reply after completion',async()=>{
  const key=aiScope('summary','bank','chapter')
  let finish,requests=0
  const events=[]
  const stop=subscribeAiRequest(key,()=>events.push(getAiRequest(key)))
  const run=runAiRequest(key,async(previous,progress)=>{
    requests++
    progress('1/2')
    return new Promise(resolve=>finish=resolve)
  },undefined,'pending prompt')
  assert.equal(getAiRequest(key).busy,true)
  assert.equal(getAiRequest(key).pending,'pending prompt')
  stop()
  assert.equal(clearAiRequest(key),false)
  assert.equal(await runAiRequest(key,async()=>{requests++;return 'duplicate'}),false)
  assert.equal(requests,1)
  const remount=subscribeAiRequest(key,()=>events.push(getAiRequest(key)))
  assert.equal(getAiRequest(key).progress,'1/2')
  finish('original reply')
  assert.equal(await run,true)
  assert.deepEqual(getAiRequest(key),{busy:false,value:'original reply'})
  remount()
  assert.ok(events.length>=2)
  clearAiRequest(key)
})

test('failure releases lock, preserves last result, and independent scopes can run concurrently',async()=>{
  const key=aiScope('word','foo'),other=aiScope('word','bar')
  await runAiRequest(key,async()=>1)
  let reject
  const failing=runAiRequest(key,async()=>new Promise((_,r)=>reject=r))
  assert.equal(await runAiRequest(other,async()=>2),true)
  reject(Error('temporary error'))
  assert.equal(await failing,false)
  assert.deepEqual(getAiRequest(key),{busy:false,value:1,error:'temporary error'})
  assert.equal(await runAiRequest(key,async previous=>previous+1),true)
  assert.equal(getAiRequest(key).value,2)
  clearAiRequest(key);clearAiRequest(other)
})

test('identical running import is reused instead of paying for a second extraction',async()=>{
  let finish,calls=0
  const manager=createTaskManager(()=>{},async()=>{calls++;return new Promise(resolve=>finish=resolve)},1,null,false,null,null)
  const input={name:'notes',file:'notes.txt',plan:{mode:'original',strategy:'combined',split:true,count:1,notes:'',templates:[]},
    jobs:[{label:'notes.txt',pages:[{id:'P1',label:'P1',text:'sample'}],templates:[],templateOnly:false}]}
  const id=manager.enqueue(input)
  assert.equal(manager.enqueue(structuredClone(input)),id)
  assert.equal(manager.list().length,1)
  assert.equal(calls,1)
  finish({questions:[],review:[],notice:''})
  await new Promise(r=>setImmediate(r))
  assert.notEqual(manager.list()[0].status,'running')
})
