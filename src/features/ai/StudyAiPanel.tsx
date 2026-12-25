import {useState} from 'react'
import {Sparkles} from 'lucide-react'
import {studyContextAsk} from './ai.ts'
import {message} from '../../shared/Panels.tsx'
import {MarkdownText} from '../../shared/MarkdownText.tsx'

export function StudyAiPanel({context,purpose,ready,openSettings,bankId}:{context:string;purpose:'资料问答'|'学习总结';ready:boolean;openSettings:()=>void;bankId?:string}) {
  const [question,setQuestion]=useState('')
  const [replies,setReplies]=useState<{question:string;answer:string}[]>([])
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  async function run() {
    const text=purpose==='学习总结'?'分析当前范围的答题情况，归纳薄弱点，给出优先复习任务。':question.trim()
    if(!text||busy||!context.trim())return
    if(!ready){openSettings();return}
    setBusy(true);setError('')
    try {const answer=await studyContextAsk(context,text,purpose,bankId);setReplies(r=>[...r,{question:text,answer}]);setQuestion('')}
    catch(e){setError(message(e))} finally{setBusy(false)}
  }
  return <section className="card stack study-ai">
    <h3><Sparkles size={17}/>{purpose==='资料问答'?'就当前资料问 AI':'AI 学习总结'}</h3>
    <small>{purpose==='资料问答'?'仅发送当前显示的资料内容及你的问题。':'仅发送当前范围内的练习摘要与最近作答记录。'}点击即调用已设置的 AI 接口。</small>
    {replies.map((r,i)=><div key={i} className="stack"><strong><MarkdownText text={r.question}/></strong><MarkdownText text={r.answer}/></div>)}
    {purpose==='资料问答'&&<textarea aria-label="资料提问" placeholder="想了解这份资料中的什么？" maxLength={1500} value={question} onChange={e=>setQuestion(e.target.value)}/>}
    <button className="outline" disabled={busy||!context.trim()||(purpose==='资料问答'&&!question.trim())} onClick={run}>{busy?'分析中…':purpose==='资料问答'?'发送资料问题':'生成 AI 总结'}</button>
    {error && <p role="alert">{error}</p>}
  </section>
}
