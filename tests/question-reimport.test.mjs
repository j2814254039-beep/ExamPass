import test from 'node:test'
import assert from 'node:assert/strict'
import { example } from '../src/features/banks/example.ts'
import { validate } from '../src/core/quiz.ts'
import { questionStem, questionItem, verifiedDisplay } from '../src/core/questionDisplay.ts'
import { markdownParts } from '../src/shared/markdown.ts'
import { reimportPages, validateReimport, replaceReimportedQuestion } from '../src/features/practice/questionReimport.ts'
import { reimportQuestion } from '../src/api/questions.ts'
import { saveKey, setAiConfig } from '../src/api/config.ts'
const bank=example(), q=bank.questions[0]
const stem='下面的 C 代码输出什么？\nint x = 2;\n  printf("%d", x);'
const display='下面的 C 代码输出什么？\n```c\nint x = 2;\n  printf("%d", x);\n```'
test('display formatting is verified separately from exact original source',()=>{
 const formatted={...q,stem,type:'single_choice',options:[{id:'A',text:'x^2'},{id:'B',text:'x + 1'}],source:{kind:'original',refs:['P1']},answer:{origin:'material',refs:['P1'],values:['A']},explanation:{origin:'material',refs:['P1'],text:''},rubric:null,display:{stem:display,options:{A:'$x^2$',B:'$x + 2$',C:'unrelated'}}}
 const pages=[{id:'P1',label:'1',text:stem+'\nA. x^2\nB. x + 1\n答案 A'}]
 const result=validate({questions:[formatted],review:[],notice:''},pages)
 const saved=result.questions[0]
 assert.equal(saved.stem,stem)
 assert.equal(questionStem(saved),display)
 assert.deepEqual(saved.answer.values,['A'])
 assert.equal(questionItem(saved,saved.options[0]),'$x^2$')
 assert.equal(questionItem(saved,saved.options[1]),'x + 1')
 assert.equal(saved.display.options.C,undefined)
 assert.equal(markdownParts(questionStem(saved)).find(p=>p.kind==='block').language,'c')
 assert.equal(markdownParts(questionItem(saved,saved.options[0]))[0].kind,'formula')
 assert.equal(verifiedDisplay(stem,display.replace('  printf',' printf')),undefined)
 assert.equal(verifiedDisplay(stem,display.replace('2;','3;')),undefined)
 assert.equal(verifiedDisplay('a * b','`a * b`'),'`a * b`')
 assert.equal(verifiedDisplay('x²','$$x²$$'),'$$x²$$')
 assert.equal(verifiedDisplay('x^2','\\(x^2\\)'),'\\(x^2\\)')
})
test('reimport requires citations and one valid candidate; preserves old until confirmed',()=>{
 const pages=reimportPages(q,bank.pages)
 assert.ok(pages.length)
 assert.deepEqual(reimportPages({...q,source:{...q.source,refs:['absent']}},bank.pages),[])
 const candidate=validateReimport({questions:[{...q,explanation:{...q.explanation,text:'新解析'}}]},q,pages)
 assert.equal(candidate.explanation.text,'新解析')
 assert.notEqual(q.explanation.text,'新解析')
 assert.throws(()=>validateReimport({questions:[q,q]},q,pages),/一道/)
 assert.throws(()=>validateReimport({questions:[{...q,stem:'资料不存在的题干'}]},q,pages),/核对/)
 const withEntry={...bank,entries:{0:{uid:'target',saved:true,wrong:true,draft:['B'],result:{values:['B'],correct:false}}}}
 const patch=replaceReimportedQuestion(withEntry,q,'target',0,candidate)
 assert.equal(patch.questions[0].explanation.text,'新解析')
 assert.equal(patch.entries,withEntry.entries)
 assert.equal(patch.questions[1],bank.questions[1])
 assert.deepEqual(replaceReimportedQuestion(withEntry,q,'stale',0,candidate),{})
 const different={...candidate,answer:{...candidate.answer,values:[q.options.find(o=>!q.answer.values.includes(o.id)).id]}}
 const changed=replaceReimportedQuestion(withEntry,q,'target',0,different)
 assert.equal(changed.entries[0].result,undefined)
 assert.equal(changed.entries[0].history[0].correct,false)
 assert.equal(changed.entries[0].saved,true)
})
test('reimport sends optional user request and old question exactly once',async t=>{
 await saveKey('test-key');setAiConfig();globalThis.__EXTRACTION_RULES__='录入规则'
 t.after(async()=>{await saveKey('');setAiConfig();delete globalThis.__EXTRACTION_RULES__})
 let payload
 const mock=t.mock.method(globalThis,'fetch',async(_,init)=>{
  payload=JSON.parse(init.body)
  return Response.json({choices:[{finish_reason:'stop',message:{content:JSON.stringify({questions:[{...q,explanation:{...q.explanation,text:'新解析'}}]})}}],usage:{prompt_tokens:120,completion_tokens:40}})
 })
 const result=await reimportQuestion(q,bank.pages,'核对旧答案',bank.id,0)
 assert.equal(mock.mock.callCount(),1)
 assert.equal(result.candidate.explanation.text,'新解析')
 const input=JSON.parse(payload.messages.at(-1).content)
 assert.equal(input.本次操作,'重录单道题目')
 assert.equal(input.用户补充要求,'核对旧答案')
 assert.equal(input.旧题.stem,q.stem)
 assert.ok(result.usageId)
 await assert.rejects(reimportQuestion({...q,source:{...q.source,refs:[]}},bank.pages,'',bank.id,0))
 assert.equal(mock.mock.callCount(),1)
})
