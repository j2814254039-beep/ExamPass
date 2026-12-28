import { USER_PROFILE_LABELS } from './assistant.ts'
import type { UserProfileField, UserProfile } from '../../type/assistant.ts'
import type { MemoryRecord } from '../../type/memory.ts'
import { cleanUserCue, cleanMemory } from './globalMemory.ts'

export const PROFILE_FIELDS = Object.keys(USER_PROFILE_LABELS) as UserProfileField[]

/** Repeated real user inputs, rather than multiple summaries of a batch or a retry. */
export function hasRepeatedUserEvidence(records: MemoryRecord[]) {
  return new Set(records.flatMap(r=>r.userCue?[cleanUserCue(r.userCue)?.toLowerCase().replace(/\s+/g,'')||'']:[]).filter(Boolean)).size>=2
}

function explicitEvidence(record: MemoryRecord) {
  return record.kind==='preference'&&record.purpose==='AI 助手'
}

/** Require citations for each changed facet. One incidental prompt is insufficient;
 * manual edits win, and learning weakness must have assessment evidence. */
export function mergeOrganizedProfile(previous: UserProfile|undefined, parsed: unknown, evidence: unknown, records: MemoryRecord[]): UserProfile {
  const next: UserProfile = {...previous,summary:previous?.summary||''}
  const byId=new Map(records.map(r=>[r.id,r]))
  if(!parsed||typeof parsed!=='object'||!evidence||typeof evidence!=='object')return next
  const fields=parsed as Record<string,unknown>,links=evidence as Record<string,unknown>
  let changed=false
  for(const key of PROFILE_FIELDS){
    if (previous?.manualFields?.includes(key))continue
    const value=fields[key], ids=links[key]
    if(typeof value!=='string'||!value.trim()||!Array.isArray(ids))continue
    const supported=[...new Set(ids)].flatMap(id=>typeof id==='string'&&byId.has(id)?[byId.get(id)!]:[])
    const repeated=hasRepeatedUserEvidence(supported)
    const explicit=supported.some(explicitEvidence)
    const assessment=new Set(supported.filter(r=>r.purpose==='AI 判题'||r.purpose==='学习总结').map(r=>r.content)).size>=2
    if(key==='weaknesses'?!assessment:key==='summary'?!(repeated||explicit||assessment):!(repeated||explicit))continue
    const cleaned=cleanMemory(value,180)
    if(cleaned&&cleaned!==next[key]){next[key]=cleaned;changed=true}
  }
  if(changed)next.updatedAt=Date.now()
  return next
}
