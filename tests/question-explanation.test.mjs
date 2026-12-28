import test from 'node:test'
import assert from 'node:assert/strict'
import { example } from '../src/features/banks/example.ts'
import { saveGeneratedExplanation } from '../src/features/practice/questionExplanation.ts'
import { generateQuestionExplanation } from '../src/api/study.ts'
import { saveKey, setAiConfig } from '../src/api/config.ts'
const bank=example()
test('saving an AI explanation updates the original question by stable identity after reordering, without mutating attempts or answer',()=>{
 const q={...bank.questions[0],explanation:{origin:'material',refs:bank.questions[0].source.refs,text:''}}
 const other=bank.questions[1]
 const reordered={...bank,questions:[other,q],entries:{0:{uid:'other'},1:{uid:'target',wrong:true}}}
 const explanation={origin:'ai',refs:q.source.refs,text:'**解析**',usageId:'usage-row'}
 const patch=saveGeneratedExplanation(reordered,q,'target',explanation)
 assert.equal(patch.questions[1].explanation,explanation)
 assert.equal(patch.questions[0],other)
 assert.equal(patch.questions[1].answer,q.answer)
 assert.equal(patch.entries,undefined)
 assert.deepEqual(saveGeneratedExplanation({...reordered,questions:[other]},q,'target',explanation),{})
 assert.deepEqual(saveGeneratedExplanation({...reordered,questions:[other,{...q,answer:{...q.answer,values:['changed']}}]},q,'target',explanation),{})
 assert.deepEqual(saveGeneratedExplanation({...reordered,questions:patch.questions},q,'target',explanation),{})
})
test('dedicated explanation calls the model once and associates usage without changing answer',async t=>{
 await saveKey('test-key')
 setAiConfig()
 t.after(async()=>{await saveKey('');setAiConfig()})
 const q=bank.questions[0]
 let usage, payload
 const mock=t.mock.method(globalThis,'fetch',async(_,init)=>{
  payload=JSON.parse(init.body)
  return Response.json({choices:[{finish_reason:'stop',message:{content:'**答案依据**：最晚入栈的元素先出栈。'}}],usage:{prompt_tokens:120,completion_tokens:20}})
 })
 const res=await generateQuestionExplanation(q,bank.pages,bank.id,0,row=>usage=row)
 assert.equal(mock.mock.callCount(),1)
 assert.equal(usage.purpose,'题目解析')
 assert.equal(res.usageId,usage.id)
 assert.equal(res.origin,'ai')
 assert.match(res.text,/答案依据/)
 assert.match(payload.messages[0].content,/不修改题干、答案/)
 assert.ok(payload.messages[1].content.includes(q.stem))
 assert.ok(!payload.messages[1].content.includes('已标记不会'))
})
