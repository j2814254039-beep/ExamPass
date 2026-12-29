import { QuestionTags } from '../common/QuestionTags.tsx'
import type { Question, Bank } from '../../type/quiz.ts'
import { types } from '../../core/defaults.ts'
import { MarkdownText } from '../common/MarkdownText.tsx'
import { questionStem, questionItem } from '../../core/questionDisplay.ts'
import type { Usage } from '../../type/usage.ts'
import { aiScope } from '../../features/ai/requestState.ts'
import { accountOf } from '../../features/usage/usage.ts'
import { reimportFingerprint, reimportPages } from '../../features/practice/questionReimport.ts'
import { useAiRequest, useAiSessionValue } from '../../hooks/useAiRequest.ts'
import type { ReimportResult } from '../../type/practice.ts'
import { useState } from 'react'
import { reimportQuestion } from '../../api/questions.ts'
import { message } from '../../shared/message.ts'
import { RefreshCw } from 'lucide-react'
import { Panel } from '../common/Panel.tsx'
import { RequestCost, ReplyCost } from '../usage/RequestCost.tsx'

function Snapshot({title,q}:{title:string;q:Question}) {
  return <section className="card stack reimport-snapshot">
    <h3>{title}</h3>
    <div className="row"><small>{types[q.type]}</small><QuestionTags q={q} /></div>
    <MarkdownText text={questionStem(q)}/>
    {!!q.left?.length&&<div className="stack"><strong>左列</strong>{q.left.map(o=><span key={o.id}>{o.id}. <MarkdownText text={questionItem(q,o,'left')}/></span>)}</div>}
    {!!q.options.length&&<div className="stack"><strong>选项</strong>{q.options.map(o=><span key={o.id}>{o.id}. <MarkdownText text={questionItem(q,o)}/></span>)}</div>}
    <div><strong>参考答案</strong><MarkdownText text={q.answer.values.join('、')||'暂无答案'}/></div>
    <div><strong>解析</strong><MarkdownText text={q.explanation.text||'暂无解析'}/></div>
    {q.rubric?.criteria?.length?<div><strong>评分标准</strong><MarkdownText text={q.rubric.criteria.map(c=>c.criterion+'（'+c.points+' 分）').join('\n')}/></div>:null}
    <small>原题引用：{q.source.refs.join('、')} · 答案引用：{q.answer.refs.join('、')||'无'}</small>
  </section>
}

export function QuestionReimport({bank,q,index,uid,ready,usage,disabled,onReplace,onSettings}:{
  bank:Bank;q:Question;index:number;uid?:string;ready:boolean;usage:Usage[];disabled:boolean;onReplace:(candidate:Question)=>void;onSettings:()=>void
}) {
  const scope=aiScope('question-reimport',accountOf(bank),uid??index,reimportFingerprint(q))
  const task=useAiRequest<ReimportResult>(scope)
  const [requirement,setRequirement]=useAiSessionValue<string>(aiScope('question-reimport-requirement',scope),'')
  const [open,setOpen]=useState(false)
  const linked=reimportPages(q,bank.pages)
  const candidate=task.state.value
  const busy=task.state.busy
  async function generate(){
    if(!linked.length||busy||candidate)return
    if(!ready){setOpen(false);onSettings();return}
    await task.run(()=>reimportQuestion(q,bank.pages,requirement,accountOf(bank),index),message,requirement)
  }
  const clear=()=>{task.clear();setRequirement('');setOpen(false)}
  return <div className="row reimport-action">
    <button type="button" className="link" disabled={disabled||!linked.length} onClick={()=>setOpen(true)}>
      <RefreshCw size={15}/>{busy?'重录中…':candidate?'查看重录结果':'重新录入'}
    </button>
    {!linked.length&&<small className="muted">无可核对资料索引，无法重录</small>}
    {open&&<Panel title="单题重新录入" close={()=>setOpen(false)}>
      <div className="stack">
        <small>只重录当前题，根据 {linked.length} 个已引用资料片段和旧题信息生成候选。可能产生 AI 费用；确认替换前不修改题库。</small>
        <label className="field">补充重录要求（可选）
          <textarea aria-label="补充重录要求" maxLength={1000} rows={3} value={requirement} disabled={busy||!!candidate} onChange={e=>setRequirement(e.target.value)} placeholder="如：旧答案有误，请重新核对；题型可能识别错误；保留原题代码。"/>
        </label>
        {!candidate&&<button type="button" className="solid" disabled={busy||!linked.length} onClick={()=>void generate()}>{busy?'正在重新识别…':'开始重录当前题'}</button>}
        {(busy||task.state.error)&&<RequestCost row={usage.find(r=>r.purpose==='题目重录'&&r.bankId===accountOf(bank)&&r.question===index)}/>}
        {task.state.error&&<p role="alert">{task.state.error}</p>}
        {candidate&&<>
          <ReplyCost label="本次重录" row={usage.find(r=>r.id===candidate.usageId)}/>
          <div className="reimport-compare"><Snapshot title="原题（未修改）" q={q}/><Snapshot title="新题（候选）" q={candidate.candidate}/></div>
          <div className="soft-note">替换只影响这一道题。历史作答、收藏、错题记录、笔记与旧对话保留；若题干或答案变化，本轮旧作答将重置，历史判定不被改写。</div>
          <div className="row reimport-decisions">
            <button type="button" className="outline" onClick={clear}>保留原题</button>
            <button type="button" className="solid" disabled={disabled} onClick={()=>{onReplace(candidate.candidate);clear()}}>使用重录新题</button>
          </div>
        </>}
      </div>
    </Panel>}
  </div>
}
