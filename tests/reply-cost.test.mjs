import test from 'node:test'
import assert from 'node:assert/strict'
import { ask, grade } from '../src/api/study.ts'
import { lookupMissingWord } from '../src/api/dictionary.ts'
import { saveKey, setAiConfig } from '../src/api/config.ts'
import { initialData } from '../src/features/banks/example.ts'
import { onUsage,updateUsage,summarize } from '../src/features/usage/usage.ts'

test('reply observers return the very same usage records counted once by the ledger',async t=>{
 setAiConfig();await saveKey('mock-receipt')
 t.after(()=>saveKey(''))
 let ledger=[];const unsub=onUsage(row=>ledger=updateUsage(ledger,row));t.after(unsub)
 const d=initialData(),b=d.banks[0],q=b.questions[0],receipts=[],payloads=[]
 const mock=t.mock.method(globalThis,'fetch',async (_,init)=>{
   const p=JSON.parse(init.body);payloads.push(p)
   const n=payloads.length
   const content=n===1?'模拟追问':n===2?JSON.stringify({correct:true,feedback:'有依据'}):JSON.stringify({found:true,explanation:'词义'})
   return Response.json({choices:[{message:{content}}],usage:{prompt_tokens:10*n,completion_tokens:5*n,cost:n/100,currency:'CNY'}})
 })
 await ask(d,q,b.pages,[{role:'assistant',content:'上一条',usageId:'local-only-id'},{role:'user',content:'解释'}],true,[],b.id,0,r=>receipts.push(r))
 await grade({...q,rubric:null},b.pages,['A'],b.id,0,r=>receipts.push(r))
 await lookupMissingWord('testword',b.id,r=>receipts.push(r))
 assert.equal(mock.mock.calls.length,3)
 assert.equal(ledger.length,3)
 assert.equal(new Set(receipts.map(r=>r.id)).size,3)
 assert.deepEqual(ledger.map(r=>r.id).sort(),receipts.map(r=>r.id).sort())
 assert.equal(summarize(ledger).cny,.06)
 assert.equal(summarize(ledger).tokens,90)
 assert.ok(payloads.every(p=>p.messages.every(m=>!Object.hasOwn(m,'usageId'))))
})
