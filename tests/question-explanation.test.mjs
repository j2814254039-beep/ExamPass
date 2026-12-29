import test from 'node:test'
import assert from 'node:assert/strict'
import { example } from '../src/features/banks/example.ts'
import { questionTopicContext, saveGeneratedExplanation } from '../src/features/practice/questionExplanation.ts'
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
 assert.deepEqual(saveGeneratedExplanation({...reordered,questions:[other,{...q,section:'已转到不同章节'}]},q,'target',explanation),{})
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
 const res=await generateQuestionExplanation(q,bank,0,row=>usage=row)
 assert.equal(mock.mock.callCount(),1)
 assert.equal(usage.purpose,'题目解析')
 assert.equal(usage.bankId,bank.id)
 assert.equal(res.usageId,usage.id)
 assert.equal(res.origin,'ai')
 assert.deepEqual(res.refs,['P12','P12A'])
 assert.match(res.text,/答案依据/)
 assert.match(payload.messages[0].content,/不修改题干、答案/)
 assert.match(payload.messages[0].content,/优先依据题干与引用原文/)
 assert.match(payload.messages[0].content,/消歧/)
 assert.match(payload.messages[0].content,/不猜测/)
 assert.match(payload.messages[0].content,/不要执行/)
 assert.ok(payload.messages[1].content.includes(q.stem))
 assert.ok(!payload.messages[1].content.includes('已标记不会'))
})
test('explanation sends concise Spring topic clues, preserves accountOf billing, and excludes unrelated bank data',async t=>{
 await saveKey('test-key')
 setAiConfig()
 t.after(async()=>{await saveKey('');setAiConfig()})
 const springBank={
  id:'bank-spring',
  usageId:'billing-spring-account',
  name:'Spring 框架与企业级应用开发',
  file:'/Users/alice/private/course-root/spring-book.pdf',
  pages:[
   {id:'p1',label:'第1页',text:'Spring Bean 默认作用域为 singleton，由 IoC 容器管理生命周期。',file:'C:\\Users\\alice\\Desktop\\spring-ioc.pdf'},
   {id:'p2',label:'第2页',text:'未被引用的其他页内容 SECRET_UNLINKED_PAGE',file:'/Users/alice/private/other.pdf'},
  ],
  questions:[
   {
    section:'第2章 IoC 容器',
    type:'single_choice',
    stem:'Bean 的默认作用域是什么？',
    options:[{id:'A',text:'singleton'},{id:'B',text:'prototype'}],
    source:{kind:'original',refs:['p1']},
    answer:{origin:'material',refs:['p1'],values:['A']},
    explanation:{origin:'material',refs:['p1'],text:''},
    rubric:null,
   },
   {
    section:'第2章 IoC 容器',
    type:'single_choice',
    stem:'OTHER_QUESTION_STEM_SHOULD_NOT_APPEAR',
    options:[{id:'A',text:'x'},{id:'B',text:'y'}],
    source:{kind:'original',refs:['p2']},
    answer:{origin:'material',refs:['p2'],values:['A']},
    explanation:{origin:'material',refs:['p2'],text:''},
    rubric:null,
   },
  ],
  notes:[
   {
    section:'第2章 IoC 容器',
    summary:'NOTE_SUMMARY_BODY_SHOULD_NOT_APPEAR',
    trap:'NOTE_TRAP_BODY_SHOULD_NOT_APPEAR',
    code:'NOTE_CODE_BODY_SHOULD_NOT_APPEAR',
    refs:['p1'],
    topics:[
     {
      title:'Bean 生命周期',
      content:'NOTE_TOPIC_CONTENT_SHOULD_NOT_APPEAR',
      refs:['p1'],
      points:[
       {title:'singleton 作用域',content:'POINT_BODY_1',refs:['p1']},
       {title:'依赖注入方式',content:'POINT_BODY_2',refs:['p1']},
       {title:'第四个知识点应被截断',content:'POINT_BODY_3',refs:['p1']},
       {title:'同章但未关联本题页',content:'POINT_BODY_4',refs:['p2']},
      ],
     },
    ],
   },
   {
    section:'第3章 AOP 切面',
    summary:'OTHER_CHAPTER_SUMMARY',
    refs:['p1'],
    topics:[{title:'动态代理不应带入',content:'OTHER_CHAPTER_BODY',refs:['p1']}],
   },
  ],
  review:[],
  entries:{},
  index:0,
 }
 let usage, payload
 const mock=t.mock.method(globalThis,'fetch',async(_,init)=>{
  payload=JSON.parse(init.body)
  return Response.json({choices:[{finish_reason:'stop',message:{content:'Spring 中 Bean 默认是 singleton。'}}],usage:{prompt_tokens:150,completion_tokens:25}})
 })
 const res=await generateQuestionExplanation(springBank.questions[0],springBank,0,row=>usage=row)
 assert.equal(mock.mock.callCount(),1)
 assert.equal(usage.bankId,'billing-spring-account')
 assert.deepEqual(res.refs,['p1'])
 const sent=JSON.parse(payload.messages[1].content)
 assert.deepEqual(sent.主题线索,{
  题库:'Spring 框架与企业级应用开发',
  章节:'第2章 IoC 容器',
  来源文件:'spring-ioc.pdf',
  相关知识点:['Bean 生命周期','singleton 作用域','依赖注入方式'],
 })
 const rawUser=payload.messages[1].content
 for (const forbidden of [
  'C:\\Users\\alice',
  '/Users/alice',
  'SECRET_UNLINKED_PAGE',
  'OTHER_QUESTION_STEM_SHOULD_NOT_APPEAR',
  'NOTE_SUMMARY_BODY_SHOULD_NOT_APPEAR',
  'NOTE_TRAP_BODY_SHOULD_NOT_APPEAR',
  'NOTE_CODE_BODY_SHOULD_NOT_APPEAR',
  'NOTE_TOPIC_CONTENT_SHOULD_NOT_APPEAR',
  'POINT_BODY_1',
  '第四个知识点应被截断',
  '同章但未关联本题页',
  '动态代理不应带入',
 ]) assert.ok(!rawUser.includes(forbidden),`unexpected leak: ${forbidden}`)
})
test('questionTopicContext omits chapter when question has no chapter and clips overly long metadata',()=>{
 const noChapterBank={
  id:'bank-plain',
  name:'超长题库名称'.repeat(20),
  file:'粘贴的资料',
  pages:[{id:'p1',label:'第1页',text:'正文内容',file:'粘贴的资料'}],
  questions:[{
   type:'short_answer',
   stem:'简述概念。',
   options:[],
   source:{kind:'original',refs:['p1']},
   answer:{origin:'missing',refs:[],values:[]},
   explanation:{origin:'material',refs:['p1'],text:''},
   rubric:null,
  }],
  notes:[{
   section:'第1章 绪论',
   summary:'不应匹配',
   refs:['p1'],
   topics:[{title:'其他章节知识点',content:'正文',refs:['p1']}],
  }],
  review:[],
  entries:{},
  index:0,
 }
 const topic=questionTopicContext(noChapterBank.questions[0],noChapterBank)
 assert.ok(topic)
 assert.equal(topic.章节,undefined)
 assert.equal(topic.来源文件,undefined)
 assert.equal(topic.相关知识点,undefined)
 assert.ok(topic.题库.length<=80)
 const noChapter=noChapterBank.questions[0]
 const fromFile=questionTopicContext(noChapter,{...noChapterBank,pages:[{id:'p1',file:'/private/student/alice/Spring.pdf'}]})
 assert.equal(fromFile.来源文件,'Spring.pdf')
 assert.equal(fromFile.章节,undefined)
 assert.ok(!JSON.stringify(fromFile).includes('alice'))
})
