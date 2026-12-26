import { cosineSimilarity, localRelevance, type AssistantState } from './assistant.ts'
import type { Source } from '../usage/usage.ts'

export type MemoryMode = 'text' | 'hybrid' | 'vector'
export type MemoryKind = 'event' | 'preference' | 'learning' | 'manual'
export type MemoryRecord = {
  id: string; kind: MemoryKind; content: string; at: number; purpose: string
  bankId?: string; question?: number; section?: string; sessionId?: string; reviewed?: boolean; userCue?: string
}
export type VectorRecord = MemoryRecord & { vector: number[]; indexKey: string }
export type GlobalMemory = {
  version: 2; mode: MemoryMode; revision: number
  text: MemoryRecord[]; vectors: VectorRecord[]; pending: MemoryRecord[]
  stagedVectors?: VectorRecord[]
  autoOrganize: boolean; lastOrganizedAt?: number; lastAttemptAt?: number; error?: string
  undo?: { text: MemoryRecord[]; vectors: VectorRecord[]; pending: MemoryRecord[]; mode: MemoryMode; profile?: AssistantState['userProfile']; expectedRevision:number }
}

export const MEMORY_MODES: Record<MemoryMode, string> = {
  text: '普通文本（默认）', hybrid: '双库混合', vector: '完全向量化',
}
export const MEMORY_MIGRATION_WARNING = '完全向量化需要将所有历史记忆迁移到向量库，可能产生额外 API 费用并耗时。迁移成功后不再维护独立文本库；向量模型或额度不可用时，依赖记忆的 AI 请求将无法使用，不会回退到文本。失败会保留原模式；原文随向量记录保存。'
const KINDS = new Set(['event','preference','learning','manual'])
export const isVector = (v: unknown): v is number[] => Array.isArray(v) && v.length > 0 && v.length <= 8192 && v.every(x=>typeof x==='number'&&Number.isFinite(x)) && v.some(x=>x!==0)

// Keep compact summaries, never save a bearer key or an arbitrary copied document.
export function cleanMemory(text: string, limit = 180) {
  return text.replace(/(?:Bearer\s+|(?:api[ _-]?key|密钥|密码|token)\s*[:：=]\s*)[^\s，。；,;]+/gi, '[敏感信息已省略]')
    .replace(/\b(?:sk-|sk_|eyJ)[A-Za-z0-9_.-]{12,}/g,'[敏感信息已省略]')
    .replace(/\s+/g,' ').trim().slice(0,limit)
}
/** Short evidence from the actual user input, not the model's inferred answer.
 * Omit long pasted text and potentially identifying/credential data. */
export function cleanUserCue(value: unknown): string | undefined {
  if(typeof value!=='string')return
  const trimmed=value.trim()
  if(!trimmed || trimmed.length>500 || /密码|密钥|api\s*key|验证码|身份证|银行卡|Bearer\s|sk[-_][A-Za-z0-9]|token\s*[:=：]|https?:\/\/|[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}|\b\d{11,}\b|```/i.test(trimmed))return
  return cleanMemory(trimmed,120)||undefined
}
function record(raw: unknown): MemoryRecord | undefined {
  if (!raw || typeof raw !== 'object') return
  const x=raw as Partial<MemoryRecord>
  if (typeof x.id!=='string'||!x.id||typeof x.content!=='string'||!KINDS.has(x.kind||'')) return
  const content=cleanMemory(x.content,240)
  if (!content) return
  return {id:x.id,kind:x.kind!,content,at:Number.isFinite(x.at)?x.at!:0,purpose:typeof x.purpose==='string'?x.purpose.slice(0,40):'学习记忆',
    ...(typeof x.bankId==='string'?{bankId:x.bankId}:{}),...(typeof x.question==='number'?{question:x.question}:{}),...(typeof x.section==='string'?{section:x.section.slice(0,160)}:{}),...(typeof x.sessionId==='string'?{sessionId:x.sessionId}:{}),...(x.reviewed?{reviewed:true}:{}),...(x.kind==='event'&&cleanUserCue(x.userCue)?{userCue:cleanUserCue(x.userCue)}:{})}
}
const dedupe = <T extends MemoryRecord>(entries:T[]) => [...new Map(entries.map(r=>[r.id,r])).values()]
export function embeddingIndexKey(st: AssistantState, defaultUrl = '') {
  const raw=(st.embeddingApiUrl||defaultUrl||'').trim().replace(/\/+$/,'')
  const endpoint=raw.endsWith('/embeddings')?raw:raw.endsWith('/chat/completions')?raw.replace(/\/chat\/completions$/,'/embeddings'):raw?raw+'/embeddings':''
  return JSON.stringify([endpoint,st.embeddingModel||'text-embedding-3-small',st.embeddingDimensions||0])
}
export function emptyMemory():GlobalMemory {
  return {version:2,mode:'text',revision:0,text:[],vectors:[],pending:[],autoOrganize:true}
}
function readStore(raw:unknown):GlobalMemory|undefined {
  if(!raw||typeof raw!=='object')return
  const x=raw as Partial<GlobalMemory>
  if(x.version!==2)return
  const records=(r:unknown)=>Array.isArray(r)?dedupe(r.flatMap(v=>{const p=record(v);return p?[p]:[]})):[]
  const vectorRecords=(list:unknown):VectorRecord[]=>Array.isArray(list)?dedupe(list.flatMap(v=>{
    const r=record(v)
    return r&&isVector(v.vector)&&typeof v.indexKey==='string'?[{...r,vector:v.vector,indexKey:v.indexKey}]:[]
  })):[]
  const vectors=vectorRecords(x.vectors)
  const mode=x.mode==='hybrid'||x.mode==='vector'?x.mode:'text'
  const text=records(x.text),pending=records(x.pending)
  // A malformed or older backup may be incomplete. Keep unindexed records pending in strict mode.
  if(mode==='vector'){
    const ids=new Set(vectors.map(r=>r.id))
    for(const r of text)if(!ids.has(r.id))pending.push(r)
  }
  return {...emptyMemory(),mode,revision:Number.isSafeInteger(x.revision)?x.revision!:0,text:mode==='vector'?[]:text,vectors,pending:dedupe(pending),stagedVectors:vectorRecords(x.stagedVectors),
    autoOrganize:x.autoOrganize!==false,lastOrganizedAt:Number.isFinite(x.lastOrganizedAt)?x.lastOrganizedAt:undefined,
    lastAttemptAt:Number.isFinite(x.lastAttemptAt)?x.lastAttemptAt:undefined,error:typeof x.error==='string'?x.error:undefined,
    ...(x.undo && Array.isArray(x.undo.text)&&Array.isArray(x.undo.vectors)&&Array.isArray(x.undo.pending)?{undo:x.undo}:{})}
}
export function migrateGlobalMemory(st:AssistantState={},defaultUrl=''):GlobalMemory{
  const stored=readStore(st.globalMemory)
  if(stored)return stored
  const legacy=Array.isArray(st.memories)?st.memories:[]
  const text=dedupe(legacy.flatMap(m=>{
    const r=record({id:m?.id,content:m?.content,at:m?.at,kind:m?.source==='manual'?'manual':'learning',purpose:'迁移已有记忆'})
    return r?[r]:[]
  }))
  // Preserve previously stored vectors, but only use them under the configured index signature.
  const vectors=legacy.flatMap(m=>{
    const r=text.find(t=>t.id===m?.id)
    return r&&r.content===m.content.trim()&&isVector(m.vector)?[{...r,vector:m.vector,indexKey:embeddingIndexKey(st,defaultUrl)}]:[]
  })
  return {...emptyMemory(),mode:st.vectorEnabled?'hybrid':'text',text,vectors}
}
export const storeOf=(st:AssistantState|undefined,defaultUrl='')=>st?.globalMemory??migrateGlobalMemory(st,defaultUrl)
export const activeRecords=(s:GlobalMemory):MemoryRecord[]=>s.mode==='vector'?s.vectors:s.text
export const allRecords=(s:GlobalMemory):MemoryRecord[]=>dedupe([...activeRecords(s),...s.pending].map(({id,kind,content,at,purpose,bankId,question,section,sessionId,reviewed,userCue})=>({id,kind,content,at,purpose,bankId,question,section,sessionId,reviewed,...(userCue?{userCue}:{})})))
export const bump=(s:GlobalMemory,patch:Partial<GlobalMemory>):GlobalMemory=>({...s,...patch,revision:s.revision+1})
export function switchToTextMode(s:GlobalMemory,mode:'text'|'hybrid'):GlobalMemory{
  if(s.mode===mode)return s
  const text=allRecords(s)
  return bump(s,{mode,text,pending:[],error:undefined,undo:undefined})
}
export function nextRecord(source:Source,summary:string,kind:MemoryKind='event'):MemoryRecord{
  return {id:crypto.randomUUID(),kind,content:cleanMemory(summary,240),at:Date.now(),purpose:source.purpose,bankId:source.bankId,question:source.question,section:source.section,sessionId:source.sessionId}
}
export function queueRecord(s:GlobalMemory,r:MemoryRecord){
  if(!r.content||allRecords(s).some(x=>x.id===r.id))return s
  return s.mode==='vector'?bump(s,{pending:[...s.pending,r]}):bump(s,{text:[...s.text,r]})
}
export function compatibleVectors(s:GlobalMemory,indexKey:string){
  const live=new Map(activeRecords(s).map(r=>[r.id,r]))
  return s.vectors.filter(v=>v.indexKey===indexKey&&isVector(v.vector)&&live.get(v.id)?.content===v.content)
}
export function attachVector(s:GlobalMemory,r:MemoryRecord,vector:number[],indexKey:string){
  if(s.mode==='text'||!isVector(vector))return s
  const live=(s.mode==='vector'?s.pending:s.text).find(x=>x.id===r.id&&x.content===r.content)
  if(!live)return s
  if(s.mode==='vector'&&s.vectors.some(v=>v.indexKey!==indexKey||v.vector.length!==vector.length))return bump(s,{error:'向量配置变化，请先重建完全向量库。'})
  return bump(s,{vectors:[...s.vectors.filter(v=>v.id!==r.id),{...live,vector,indexKey}],pending:s.pending.filter(x=>x.id!==r.id),error:undefined})
}
export function removeRecord(s:GlobalMemory,id:string){
  // Deletion also clears any dormant index copy and undo snapshot so it cannot unexpectedly reappear.
  return bump(s,{text:s.text.filter(x=>x.id!==id),vectors:s.vectors.filter(x=>x.id!==id),pending:s.pending.filter(x=>x.id!==id),stagedVectors:s.stagedVectors?.filter(x=>x.id!==id),undo:undefined})
}
export function editTextRecord(s:GlobalMemory,id:string,content:string){
  const text=cleanMemory(content,240)
  if(!text||s.mode==='vector')return s
  return bump(s,{text:s.text.map(x=>x.id===id?{...x,content:text,at:Date.now()}:x),vectors:s.vectors.filter(x=>x.id!==id),stagedVectors:s.stagedVectors?.filter(x=>x.id!==id),undo:undefined})
}
export function migrationPlan(s:GlobalMemory,indexKey:string){
  const records=allRecords(s)
  const existing=new Map([...s.vectors,...(s.stagedVectors??[])].filter(v=>v.indexKey===indexKey&&isVector(v.vector)).map(v=>[v.id,v]))
  return records.map(r=>{
    const found=existing.get(r.id)
    return {record:r,vector:found?.content===r.content?found.vector:undefined}
  })
}
export function completeVectorMigration(s:GlobalMemory,vectors:VectorRecord[]):GlobalMemory{
  const records=allRecords(s)
  const size=vectors[0]?.vector.length
  if(vectors.length!==records.length||records.some(r=>!vectors.some(v=>v.id===r.id&&v.content===r.content&&isVector(v.vector)&&v.vector.length===size&&v.indexKey===vectors[0].indexKey)))
    throw Error('向量迁移未完成，保留原模式。')
  return bump(s,{mode:'vector',text:[],vectors,pending:[],stagedVectors:undefined,error:undefined,undo:undefined})
}
export function retrieveGlobal(s:GlobalMemory,query:string,bankId:string|undefined,indexKey:string,queryVector?:number[],limit=6,section?:string):MemoryRecord[]{
  if(s.mode==='vector'&&(!isVector(queryVector)||s.pending.length||compatibleVectors(s,indexKey).length!==s.vectors.length||s.vectors.some(v=>v.vector.length!==queryVector!.length)))
    throw Error('完全向量化记忆不可用，请检查向量额度、待同步记忆与模型配置。')
  const candidates=activeRecords(s).filter(r=>!bankId||!r.bankId||r.bankId===bankId)
  const vectors=new Map(compatibleVectors(s,indexKey).map(v=>[v.id,v]))
  // Explicit global preferences are always available in text/hybrid modes. Pure mode
  // exclusively ranks even preferences through the configured vector index.
  const pinned=s.mode==='vector'?[]:candidates.filter(r=>r.kind==='preference'&&!r.bankId).sort((a,b)=>b.at-a.at).slice(0,3)
  const scores=candidates.filter(r=>!pinned.some(p=>p.id===r.id)).map(r=>{
    const lexical=s.mode==='vector'?0:localRelevance(query,r.content)
    const v=vectors.get(r.id)
    const semantic=s.mode!=='text'&&queryVector?.length===v?.vector.length&&v?cosineSimilarity(queryVector!,v.vector):0
    const score=Math.max(lexical>=.12?lexical:0,semantic>=.35?semantic:0)*(r.kind==='event' && r.reviewed ? .72 : 1)
    return {r,score:score>0&&section&&r.section===section?score+.06:score}
  }).filter(x=>x.score>0).sort((a,b)=>b.score-a.score||b.r.at-a.r.at)
  const seen=new Set<string>()
  return [...pinned,...scores.map(x=>x.r)].filter(r=>{const key=(r.bankId||'')+'|'+r.content; if(seen.has(key))return false;seen.add(key);return true}).slice(0,limit)
}
export const unreviewed=(s:GlobalMemory)=>allRecords(s).filter(r=>r.kind==='event'&&!r.reviewed)
export function organizationDue(s:GlobalMemory,now=Date.now()){
  const events=unreviewed(s)
  if(!s.autoOrganize||!events.length||s.pending.length&&s.mode==='vector')return false
  if(s.lastAttemptAt&&now-s.lastAttemptAt<60*60*1000)return false
  return events.length>=20||now-(s.lastOrganizedAt??events.reduce((oldest,e)=>Math.min(oldest,e.at),now))>=86400000
}
