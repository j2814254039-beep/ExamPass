import type { Item, Question } from './quiz.ts'

/** Formatting is optional presentation metadata, never part of the source or answer. */
export type QuestionDisplay = { stem?: string; options?: Record<string,string>; left?: Record<string,string> }

// Only remove balanced code/math delimiters. Code contents (including quotes,
// operators, indentation and spaces) must match the original exactly.
export function verifiedDisplay(raw:string, value:unknown):string|undefined {
  if(typeof value!=='string'||value===raw||value.length>raw.length*2+256)return
  const normalize=(s:string)=>s.replace(/\r\n/g,'\n')
  const formatted=value.replace(/\r\n/g,'\n')
  const unwrapped=formatted.replace(
    /^(`{3,}|~{3,})[ \t]*[\w.+#-]*[ \t]*\n([\s\S]*?)^\1[ \t]*(?:\n|$)|(`+)([^\n]+?)\3|\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]|\\\(([^\n]+?)\\\)|(?<![\\$])\$([^$\n]+?)\$/gm,
    (_match,_fence,block,_tick,inline,mathBlock,bracket,paren,math)=>block??inline??mathBlock??bracket??paren??math,
  )
  const original=normalize(raw)
  if((unwrapped===original||unwrapped===original+'\n'&&/^(`{3,}|~{3,})[ \t]*$/m.test(formatted))&&unwrapped!==formatted)return value
}

export function normalizeQuestionDisplay(q:Question):QuestionDisplay|undefined {
  const d=q.display
  if(!d||typeof d!=='object')return
  const result:QuestionDisplay={}
  const stem=verifiedDisplay(q.stem,d.stem)
  if(stem)result.stem=stem
  for(const key of ['options','left'] as const){
    const entries=(Array.isArray(q[key])?q[key]!:[]).flatMap(item=>{
      const v=verifiedDisplay(item.text,d[key]&&Object.hasOwn(d[key],item.id)?d[key][item.id]:undefined)
      return v?[[item.id,v]]:[]
    })
    if(entries.length)result[key]=Object.fromEntries(entries)
  }
  return Object.keys(result).length?result:undefined
}
export const questionStem=(q:Question)=>verifiedDisplay(q.stem,q.display?.stem)??q.stem
export function questionItem(q:Question,item:Item,key:'options'|'left'='options'){
  return verifiedDisplay(item.text,q.display?.[key]?.[item.id])??item.text
}
