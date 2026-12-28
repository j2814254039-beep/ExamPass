import test from 'node:test'
import assert from 'node:assert/strict'
import { mergeOrganizedProfile } from '../src/features/ai/userProfile.ts'
import {cleanUserCue,emptyMemory,allRecords} from '../src/features/ai/globalMemory.ts'
import {initialData} from '../src/features/banks/example.ts'
import {formatProfilePrompt} from '../src/features/ai/assistant.ts'
import { bindMemoryRuntime } from '../src/features/ai/memoryRuntime.ts'
import { saveKey, setAiConfig } from '../src/api/config.ts'
import { chatWithAssistant } from '../src/api/assistant.ts'
import { ask, studyContextAsk } from '../src/api/study.ts'
import { processJob } from '../src/api/questions.ts'
import { organizeGlobalMemory, recordStudyAggregate, updateGlobalUserProfile } from '../src/api/memory.ts'
import {summaryInstruction} from '../src/features/ai/memoryRuntime.ts'
import {exportBackupJson,parseBackupJson} from '../src/core/storage.ts'

test('profile inference requires distinct actual user evidence, preserves edited fields and ignores unsupported claims',()=>{
 const cues=[
  {id:'1',kind:'event',purpose:'题目追问',content:'知识讲解',userCue:'给一个具体的例子',at:1},
  {id:'2',kind:'event',purpose:'资料问答',content:'资料回答',userCue:'能否用实际场景说明一下',at:2},
  {id:'3',kind:'event',purpose:'出题',content:'大量课件题目',at:3},
 ]
 const values={style:'例子优先',questionStyle:'常问实际例子',habits:'喜欢结合应用',interests:'对所有专业感兴趣',weaknesses:'数学很差'}
 const links={style:['1','2'],questionStyle:['1','2'],habits:['1','2'],interests:['3','missing'],weaknesses:['1','2']}
 const profile=mergeOrganizedProfile({summary:'',style:'我的手动偏好',manualFields:['style']},values,links,cues)
 assert.equal(profile.style,'我的手动偏好')
 assert.equal(profile.questionStyle,'常问实际例子')
 assert.equal(profile.habits,'喜欢结合应用')
 assert.equal(profile.interests,undefined)
 assert.equal(profile.weaknesses,undefined)
 assert.equal(mergeOrganizedProfile(undefined,values,{questionStyle:['1','1']},cues).questionStyle,undefined)
 assert.match(formatProfilePrompt(profile),/提问方式：常问实际例子/)
 assert.match(formatProfilePrompt(profile),/当前明确要求与用户手动讲解偏好优先/)
 assert.equal(cleanUserCue('我的密码123456'),undefined)
 assert.equal(cleanUserCue('a'.repeat(501)),undefined)
})

test('user profile learns from tutor and material questions, bulk calls do not create per-request memory; one aggregate survives backup',async t=>{
 let data=initialData()
 data.assistant={globalMemory:{...emptyMemory(),autoOrganize:false},globalPersonaEnabled:true}
 const bind=()=>bindMemoryRuntime(data,fn=>{data={...data,assistant:fn(data.assistant)};bind()})
 bind();setAiConfig();await saveKey('mock-chat')
 t.after(async()=>await saveKey(''))
 const calls=[]
 const bank=data.banks[0]
 const q=bank.questions[0]
 globalThis.__EXTRACTION_RULES__='mock extraction rules'
 t.after(()=>{delete globalThis.__EXTRACTION_RULES__})
 t.mock.method(globalThis,'fetch',async(_,init)=>{
  const p=JSON.parse(init.body);calls.push(p)
  if(p.messages[0].content.includes('全局学习记忆整理助手')){
    const events=JSON.parse(p.messages[1].content).近期摘要
    const ids=events.filter(r=>r.userCue).map(r=>r.id)
    return Response.json({choices:[{message:{content:JSON.stringify({profile:{style:'先给最小例子',questionStyle:'习惯追问实际用法',habits:'对照实际场景复习',interests:'没有证据的兴趣'},profileEvidence:{style:ids,questionStyle:ids,habits:ids,interests:['invented']},records:[]})}}]})
  }
  if(p.response_format) return Response.json({choices:[{message:{content:JSON.stringify({questions:[q],review:[],notice:''})}}]})
  return Response.json({choices:[{message:{content:'回复<EXAMPASS_MEMORY>解释知识点</EXAMPASS_MEMORY>'}}]})
 })
 await ask(data,q,bank.pages,[{role:'user',content:'可不可以举实际的例子？'}],true,[])
 await studyContextAsk('复习资料','这个概念的现实用途是什么？','资料问答')
 assert.equal(calls.length,2)
 assert.equal(allRecords(data.assistant.globalMemory).length,2)
 assert.deepEqual(allRecords(data.assistant.globalMemory).map(r=>r.userCue),['可不可以举实际的例子？','这个概念的现实用途是什么？'])
 const job={pages:bank.pages,label:'样例',templates:[],templateOnly:false}
 await processJob(job,'original',10,'')
 assert.equal(calls.length,3)
 assert.equal(allRecords(data.assistant.globalMemory).length,2)
 assert.doesNotMatch(calls.at(-1).messages[0].content,/_memory_summary/)
 for(const purpose of ['出题','复查出题','章节笔记','归类题目','整理大纲','AI 去重','图片识别'])assert.equal(summaryInstruction(false,{purpose}),'')
 await recordStudyAggregate('资料导入','整理了课件12道题',bank.id,'same-import')
 await recordStudyAggregate('资料导入','整理了课件12道题',bank.id,'same-import')
 assert.equal(calls.length,3)
 assert.equal(allRecords(data.assistant.globalMemory).length,3)
 assert.equal(allRecords(data.assistant.globalMemory).find(r=>r.purpose==='资料导入').reviewed,true)
 await organizeGlobalMemory(true)
 assert.equal(calls.length,4,'one organizer call, no separate profiling calls')
 assert.equal(data.assistant.userProfile.style,'先给最小例子')
 assert.equal(data.assistant.userProfile.questionStyle,'习惯追问实际用法')
 assert.equal(data.assistant.userProfile.habits,'对照实际场景复习')
 assert.equal(data.assistant.userProfile.interests,undefined)
 const backup=parseBackupJson(exportBackupJson(data))
 assert.ok(allRecords(backup.assistant.globalMemory).some(r=>r.userCue==='可不可以举实际的例子？'))
 assert.equal(backup.assistant.userProfile.questionStyle,'习惯追问实际用法')
 updateGlobalUserProfile('style','我手动选择简短回复')
 await chatWithAssistant(data,{id:'s',title:'s',messages:[],updatedAt:0},'再解释一下')
 assert.match(calls.at(-1).messages[0].content,/我手动选择简短回复/)
 assert.match(calls.at(-1).messages[0].content,/习惯追问实际用法/)
 assert.equal(data.assistant.userProfile.manualFields.includes('style'),true)
})
