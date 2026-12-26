import { citations, validate, sectionOf, type Bank, type Page, type Question } from '../../core/quiz.ts'
import { explanationFingerprint } from './questionExplanation.ts'

export type ReimportResult = { candidate: Question; usageId?: string }

/** A missing or dangling original question reference cannot authorize re-extraction. */
export function reimportPages(q: Question, pages: Page[]): Page[] {
  const refs=q.source?.refs
  if(!Array.isArray(refs)||!refs.length||!refs.every(id=>pages.some(p=>p.id===id&&p.text.trim())))return []
  return citations(q,pages).filter(p=>p.text.trim())
}
export function reimportFingerprint(q: Question) {
  return JSON.stringify([explanationFingerprint(q),q.section,q.explanation,q.display])
}
export function validateReimport(raw: unknown, old: Question, pages: Page[]): Question {
  const batch=raw as {questions?:unknown}
  if(!batch||!Array.isArray(batch.questions)||batch.questions.length!==1)throw Error('重录必须且只能返回一道候选题。')
  const candidate=batch.questions[0] as Question|undefined
  if(!candidate||candidate.source?.kind!==old.source.kind||!Array.isArray(candidate.source.refs)||
    !candidate.source.refs.some(id=>old.source.refs.includes(id)))throw Error('候选题与本题来源不一致，已保留原题。')
  // The model cannot claim a new answer was manually supplied by the user.
  if(candidate.answer?.origin==='user'&&
     (old.answer.origin!=='user'||JSON.stringify(candidate.answer.values)!==JSON.stringify(old.answer.values)))
    throw Error('候选题错误标注了手动参考答案，已保留原题。')
  const result=validate({questions:[candidate],review:[],notice:''},pages,old.source.kind==='derived')
  if(result.questions.length!==1)throw Error('候选题未通过题干、答案或来源核对，已保留原题。')
  const q=result.questions[0]
  // Construct persisted fields explicitly; never accept model-provided usage IDs.
  const {type,stem,options,left,source,answer,explanation,rubric,display}=q
  return {type,stem,options,left,source,answer,display,
    explanation:{origin:explanation.origin,refs:explanation.refs,text:explanation.text},
    rubric,section:old.section||sectionOf(old,pages)}
}

export function replaceReimportedQuestion(bank: Bank, old: Question, uid: string | undefined, index: number, candidate: Question): Partial<Bank> {
  if(!reimportPages(old,bank.pages).length || !reimportPages(candidate,bank.pages).length)return {}
  try { validateReimport({questions:[candidate]},old,reimportPages(old,bank.pages)) } catch { return {} }
  const matches=bank.questions.flatMap((q,i)=>reimportFingerprint(q)===reimportFingerprint(old)&&(!uid||bank.entries[i]?.uid===uid)?[i]:[])
  if(matches.length!==1||(!uid&&matches[0]!==index))return {}
  const at=matches[0]
  const prior=bank.entries[at]
  // Preserve historical attempts, favorites, wrong status, discussions and notes.
  // A changed question/answer cannot inherit an unfinished draft or old verdict.
  const changed=JSON.stringify([old.type,old.stem,old.options,old.left,old.answer.values,old.rubric])!==
    JSON.stringify([candidate.type,candidate.stem,candidate.options,candidate.left,candidate.answer.values,candidate.rubric])
  const entries=prior&&changed?{...bank.entries,[at]:{
    ...prior,
    history:prior.history?.length?prior.history:prior.result?[prior.result]:[],
    draft:[],result:undefined,
  }}:bank.entries
  return {questions:bank.questions.map((q,i)=>i===at?candidate:q),entries}
}
