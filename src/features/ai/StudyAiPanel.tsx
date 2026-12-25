import { ReplyCost } from '../usage/UsageView.tsx'
import type { Usage } from '../usage/usage.ts'
import {useEffect,useState} from 'react'
import {useAiRequest} from './useAiRequest.ts'
import {ArrowUp, ChevronDown, ChevronRight, MessageCircle, Sparkles} from 'lucide-react'
import {studyContextAsk} from './ai.ts'
import {message} from '../../shared/Panels.tsx'
import {MarkdownText} from '../../shared/MarkdownText.tsx'
import {CopyButton} from '../../shared/CopyText.tsx'
import {PagedStudyText} from '../reading/PagedStudyText.tsx'

export function StudyAiPanel({scope,context,purpose,ready,openSettings,bankId,onReturnToMaterial}:{scope:string;context:string;purpose:'资料问答'|'学习总结';ready:boolean;openSettings:()=>void;bankId?:string;onReturnToMaterial?:()=>void}) {
  const task=useAiRequest<{question:string;answer:string;cost?:Usage}[]>(scope)
  const {busy,error,pending}=task.state
  const replies=task.state.value??[]
  const [question,setQuestion]=useState(pending??'')
  const [expanded,setExpanded]=useState<number|null>(replies.length?replies.length-1:null)
  useEffect(()=>{
    if(replies.length){setExpanded(replies.length-1);setQuestion('')}
  },[replies.length])
  async function run() {
    const text=purpose==='学习总结'?'分析当前范围的答题情况，归纳薄弱点，给出优先复习任务。':question.trim()
    if(!text||busy||!context.trim())return
    if(!ready){openSettings();return}
    await task.run(async previous=>{
      let cost:Usage|undefined
      const answer=await studyContextAsk(context,text,purpose,bankId,r=>cost=r)
      return [...(previous??[]),{question:text,answer,cost}]
    },message,text)
  }
  return <section className="card stack study-ai">
    <div className={"between study-ai-header"+(onReturnToMaterial?" study-ai-sticky":"")}>
      <h3><Sparkles size={17}/>{purpose==='资料问答'?'就当前资料问 AI':'AI 学习总结'}</h3>
      <div className="row study-ai-header-actions">{!!replies.length&&<span className="badge">{replies.length} 轮</span>}{onReturnToMaterial&&<button type="button" className="outline" onClick={onReturnToMaterial}><ArrowUp size={15}/>返回资料</button>}</div>
    </div>
    <small>{purpose==='资料问答'?'这一区域是独立的资料问答，回复不会改写原资料；点击才调用已设置的 AI。':'基于当前范围的练习摘要与最近作答记录，点击才调用已设置的 AI。'}</small>
    {!!replies.length&&<div className="stack study-ai-turns" aria-label={purpose==='资料问答'?'资料问答记录':'学习总结记录'}>
      {replies.map((r,i)=>{
        const open=expanded===i
        const label=purpose==='资料问答'?'我的提问':'总结任务'
        return <article key={i} className="study-ai-turn">
          <button type="button" className="study-ai-turn-toggle" aria-expanded={open} aria-label={`${open?'折叠':'展开'}第 ${i+1} 轮`} onClick={()=>setExpanded(x=>x===i?null:i)}>
            <span className="study-ai-turn-label"><MessageCircle size={16}/>{label} {String(i+1).padStart(2,'0')}</span>
            {!open&&<span className="study-ai-turn-preview">{r.question}</span>}
            {open?<ChevronDown size={16}/>:<ChevronRight size={16}/>}
          </button>
          {open&&<>
            <div className="study-ai-question"><MarkdownText text={r.question}/></div>
            <div className="study-ai-answer stack">
              <div className="between study-ai-answer-head"><strong><Sparkles size={16}/> {purpose==='资料问答'?'AI 回复':'AI 总结'}</strong><CopyButton text={r.answer} label="复制完整回复"/></div>
              <ReplyCost row={r.cost}/>
              <PagedStudyText key={i} field={'study-ai-reply-'+i} text={r.answer} target={650} label="AI 回复目标页码"/>
            </div>
          </>}
        </article>
      })}
    </div>}
    {busy&&<p className="muted" role="status">正在分析，请稍候…</p>}
    <div className="study-ai-compose stack">
      {purpose==='资料问答'&&<label className="field">我的新提问<textarea aria-label="资料提问" placeholder="想了解这份资料中的什么？" maxLength={1500} disabled={busy} value={busy?(pending??question):question} onChange={e=>setQuestion(e.target.value)}/></label>}
      <button className="outline" disabled={busy||!context.trim()||(purpose==='资料问答'&&!question.trim())} onClick={run}>{busy?'分析中…':purpose==='资料问答'?'发送资料问题':'生成 AI 总结'}</button>
      {error && <p role="alert">{error}</p>}
    </div>
  </section>
}
