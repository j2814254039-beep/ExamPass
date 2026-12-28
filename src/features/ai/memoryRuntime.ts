import type { AssistantState } from '../../type/assistant.ts'
import type { Data } from '../../type/data.ts'
import {
  storeOf,
  embeddingIndexKey,
  cleanMemory,
  allRecords,
  queueRecord,
  isVector,
  bump,
  attachVector,
  cleanUserCue,
  nextRecord,
  switchToTextMode,
  migrationPlan,
  completeVectorMigration,
} from './globalMemory.ts'
import type { GlobalMemory, MemoryRecord, MemoryMode, VectorRecord } from '../../type/memory.ts'
import type { Source } from '../../type/usage.ts'

type Update = (fn:(current:AssistantState)=>AssistantState)=>void

type Embed = (text:string,st:AssistantState)=>Promise<number[]|undefined>

let current: Data|undefined

let write: Update|undefined

export function bindMemoryRuntime(data:Data,update:Update){
  current=data;write=update
}

export function memoryRuntimeData(){return current}

export function memorySnapshot(){return storeOf(current?.assistant,current?.ai?.apiUrl)}

export function updateMemory(fn:(store:GlobalMemory,st:AssistantState)=>Partial<AssistantState>){
  write?.(st=>({...st,...fn(storeOf(st,current?.ai?.apiUrl),st),memories:undefined}))
}

export function runtimeIndexKey(st:AssistantState){return embeddingIndexKey(st,current?.ai?.apiUrl)}

// Bulk operations are summarized once when a completed result is saved, not per
// subrequest; otherwise an import creates dozens of low-value memory entries.
const NO_REQUEST_SUMMARY = new Set(['记忆整理','记忆向量化','校验模型','出题','复查出题','补充答案','生成大纲','整理大纲','归类题目','章节笔记','AI 去重','图片识别','题目重录'])

export const isBusinessRequest=(source:Source)=>!NO_REQUEST_SUMMARY.has(source.purpose)

export const isConversational=(source:Source)=>['AI 助手','题目追问','资料问答','学习总结','题目解析'].includes(source.purpose)

// Preserve the original business response. Model summaries are appended to the
// same call, never a second paid summarization request.
export function summaryInstruction(structured:boolean,source:Source){
  if(!isBusinessRequest(source))return ''
  const rule='另外为本次成功请求提供一小段记忆摘要（50～150字，概括主题、结果、已证实的学习信息；如果用户明确表达交流习惯、提问方式、长期兴趣或回答/总结偏好，也可记录，不根据一次提问猜测性格或喜好；不要抄原文、记录密钥或把模型猜测当作用户事实；无法归纳时只写任务完成情况）。不影响原任务的正确性。'
  return structured?rule+' 若篇幅允许，在原 JSON 对象顶层增加 "_memory_summary" 字符串，不改变其余字段。':
    rule+' 在正常答案之后另起一行附上 <EXAMPASS_MEMORY>摘要</EXAMPASS_MEMORY>，摘要放在标签内。'
}

export function unpackMemoryReply(raw:string,structured:boolean,source:Source,query=''){
  let content=raw,summary=''
  if(structured){
    try{
      const parsed=JSON.parse(raw)
      if(parsed&&typeof parsed==='object'&&!Array.isArray(parsed)&&Object.hasOwn(parsed,'_memory_summary')){
        if(typeof parsed._memory_summary==='string')summary=parsed._memory_summary
        delete parsed._memory_summary
        content=JSON.stringify(parsed)
      }
    }catch{}
  }else{
    const match=raw.match(/\s*<EXAMPASS_MEMORY>([\s\S]*?)<\/EXAMPASS_MEMORY>\s*$/)
    if(match){
      const body=raw.slice(0,match.index).trim()
      if(body){content=body;summary=match[1]}
    }
  }
  if(!summary.trim()){
    // Fallback cost is zero. Never copy large extraction documents into memory.
    if(source.purpose==='图片识别')summary='图片文字识别已完成，结果已进入资料处理流程。'
    else if(structured){
      let details=''
      try{
        const v=JSON.parse(content)
        if(typeof v.summary==='string')details=v.summary
        else if(typeof v.feedback==='string')details=v.feedback
        else if(typeof v.explanation==='string')details=v.explanation
        else if(Array.isArray(v.questions))details=`获得 ${v.questions.length} 道候选题，等待核对。`
        else if(Array.isArray(v.duplicates))details=`发现 ${v.duplicates.length} 个可能重复项。`
      }catch{}
      summary=`${source.purpose}完成。${details}`
    }else summary=`${source.purpose}：${query?cleanMemory(query,55)+'；':''}${cleanMemory(content,90)}`
  }
  return {content,summary:cleanMemory(summary,150)||`${source.purpose}完成。`}
}

export function explicitPreference(query:string){
  // Only an explicit first-person, future-oriented instruction in menu chat.
  const text=query.trim()
  if(!text||text.length>500||/不要记住|不用记|别记住/.test(text)||!(/^(?:请)?(?:以后|今后|从现在开始|记住|默认|每次)/.test(text)||/我(?:喜欢|偏好|不喜欢|希望.*(?:以后|每次))/.test(text)))return undefined
  if(/密码|密钥|API\s*Key|验证码|银行卡|身份证/i.test(text))return undefined
  return cleanMemory(text,180)
}

const ongoing=new Set<string>()

export async function appendMemory(r:MemoryRecord,embed:Embed){
  if(!current||!write||!r.content||allRecords(memorySnapshot()).some(x=>x.id===r.id))return
  const st=current.assistant||{},mode=storeOf(st,current.ai?.apiUrl).mode,indexKey=runtimeIndexKey(st)
  updateMemory(s=>({globalMemory:queueRecord(s,r)}))
  if(mode==='text')return
  if(ongoing.has(r.id))return
  ongoing.add(r.id)
  try{
    const v=await embed(r.content,st)
    updateMemory((s,latest)=>{
      if(s.mode==='text'||runtimeIndexKey(latest)!==indexKey)return {}
      if(!isVector(v)){
        // Hybrid keeps a usable text entry; strict keeps a pending record and blocks memory requests.
        return {globalMemory:bump(s,{error:s.mode==='vector'?'向量写入失败：有记忆待同步，需恢复 Embedding 后重试。':'向量写入失败，本条已保留为文字记忆。'})}
      }
      return {globalMemory:attachVector(s,r,v,indexKey)}
    })
  }catch{updateMemory(s=>({globalMemory:bump(s,{error:'向量写入失败，原记忆保留或进入待同步队列。'})}))}finally{ongoing.delete(r.id)}
}

export function recordBusinessMemory(source:Source,summary:string,query:string,embed:Embed,userInput?:string){
  if(!current||!isBusinessRequest(source))return
  const cue=cleanUserCue(userInput)
  void appendMemory({...nextRecord(source,summary),...(cue?{userCue:cue}:{})},embed)
  if(source.purpose==='AI 助手'){
    const preference=explicitPreference(query)
    if(preference&&!allRecords(memorySnapshot()).some(x=>x.kind==='preference'&&x.content===preference)){
      void appendMemory(nextRecord(source,preference,'preference'),embed)
      if(/讲解|总结|回复|回答|代码|格式|详细|简洁|例子|示例|中文|分点|结论|表格|提纲/.test(preference))
        updateMemory((s,st)=>st.userProfile?.manualFields?.includes('style')?{}:({userProfile:{summary:st.userProfile?.summary||'',...st.userProfile,
          style:cleanMemory(preference+'；'+(st.userProfile?.style||''),350),updatedAt:Date.now()}}))
    }
  }
}

let migrating=false

export async function changeMode(mode:MemoryMode,embed:Embed,onProgress?:(done:number,total:number)=>void){
  if(!current||!write)throw Error('记忆尚未加载。')
  if(migrating)throw Error('记忆正在迁移，请稍候。')
  const st=current.assistant||{},s=storeOf(st,current.ai?.apiUrl)
  if(mode!=='vector'){
    updateMemory(now=>({globalMemory:switchToTextMode(now,mode)}))
    return
  }
  const key=runtimeIndexKey(st)
  const plan=migrationPlan(s,key)
  migrating=true
  const vectors:VectorRecord[]=[]
  try{
    let length=0
    onProgress?.(0,plan.length)
    for(let i=0;i<plan.length;i++){
      const {record,vector}=plan[i]
      let v=vector
      if(!v||length&&v.length!==length)v=await embed(record.content,st)
      if(!isVector(v)||length&&v.length!==length)throw Error('向量迁移失败，已保留原模式和历史记忆。')
      length=v.length
      vectors.push({...record,vector:v,indexKey:key})
      onProgress?.(i+1,plan.length)
    }
    if(runtimeIndexKey(current?.assistant||{})!==key||memorySnapshot().revision!==s.revision)
      throw Error('迁移过程中记忆或配置发生变化，请重新确认迁移。原数据仍保留。')
    await new Promise<void>((resolve,reject)=>updateMemory((now,latest)=>{
      if(now.revision!==s.revision||runtimeIndexKey(latest)!==key){reject(Error('记忆发生变化，未切换模式。'));return {}}
      try{const globalMemory=completeVectorMigration(now,vectors);resolve();return {globalMemory}}
      catch(e){reject(e);return {}}
    }))
  }catch(e){
    // Keep only non-active, completed work for an explicitly confirmed retry.
    // These staged vectors are never searched or used by ordinary/hybrid mode.
    if(vectors.length)updateMemory((now,latest)=>runtimeIndexKey(latest)===key
      ?{globalMemory:bump(now,{stagedVectors:vectors.filter(v=>allRecords(now).some(r=>r.id===v.id&&r.content===v.content)),error:'迁移未完成，已保留原模式；已生成的向量可供下次确认迁移续用。'})}:{})
    throw e
  }finally{migrating=false}
}

export async function retryPending(embed:Embed,onProgress?:(done:number,total:number)=>void){
  const st=current?.assistant||{},s=memorySnapshot(),key=runtimeIndexKey(st)
  if(s.mode!=='vector')return
  for(let i=0;i<s.pending.length;i++){
    const r=s.pending[i],v=await embed(r.content,st)
    if(!isVector(v)||s.vectors.some(x=>x.indexKey!==key||x.vector.length!==v.length))throw Error('同步失败，请检查向量配置和额度。')
    updateMemory((now,latest)=>runtimeIndexKey(latest)===key?{globalMemory:attachVector(now,r,v,key)}:{})
    onProgress?.(i+1,s.pending.length)
  }
}
