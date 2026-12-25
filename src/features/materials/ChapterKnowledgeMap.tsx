import { useState, type ReactNode } from 'react'
import { BookOpen, ChevronDown, GitFork } from 'lucide-react'
import type { ChapterNote } from '../../core/quiz.ts'
import { MarkdownText } from '../../shared/MarkdownText.tsx'
import { PagedStudyText } from '../reading/PagedStudyText.tsx'
import { StudyText } from '../reading/Reading.tsx'

/** A visual hierarchy derived entirely from existing note data. It does not
 * infer relationships or generate additional AI requests. */
export function ChapterKnowledgeMap({note,sourceLinks}:{note:ChapterNote;sourceLinks:(refs?:string[])=>ReactNode}){
 const [selected,setSelected]=useState<{topic:number;point?:number}|null>(null)
 const topic=selected?note.topics[selected.topic]:undefined
 const point=topic&&selected?.point!==undefined?topic.points?.[selected.point]:undefined
 const active=topic?selected:null
 return <section className="chapter-knowledge-map stack" aria-label="章节知识结构图">
  <div className="knowledge-map-canvas">
   <div className="knowledge-root">
    <button type="button" className="knowledge-node knowledge-root-node" aria-pressed={!active} onClick={()=>setSelected(null)}>
     <BookOpen size={17}/><span><MarkdownText text={note.section} copy={false}/></span><small>{note.topics.length} 个知识点</small>
    </button>
   </div>
   <div className="knowledge-trunk" aria-hidden="true"/>
   {note.topics.length?<div className="knowledge-branches">
    {note.topics.map((t,i)=>{
     const isActive=active?.topic===i
     return <div key={i} className="knowledge-branch">
      <button type="button" className="knowledge-node knowledge-topic-node" aria-pressed={isActive} onClick={()=>setSelected({topic:i})}>
       <span className="knowledge-node-index">{String(i+1).padStart(2,'0')}</span><strong><MarkdownText text={t.title} copy={false}/></strong>
       <small>{t.points?.length||0} 个细分要点</small>{!!t.points?.length&&<ChevronDown className={isActive?'knowledge-chevron open':'knowledge-chevron'} size={14}/>}
      </button>
      {isActive&&!!t.points?.length&&<div className="knowledge-points">
       {t.points.map((p,j)=><button type="button" key={j} className="knowledge-node knowledge-point-node" aria-pressed={active?.point===j} onClick={()=>setSelected({topic:i,point:j})}>
        <span className="knowledge-node-index">{i+1}.{j+1}</span><span><MarkdownText text={p.title} copy={false}/></span>
       </button>)}
      </div>}
     </div>
    })}
   </div>:<small className="muted">本章尚无细分知识点。</small>}
  </div>
  <div className="knowledge-detail stack" aria-live="polite">
   <small><GitFork size={15}/> {active?(point?'细分要点':'核心知识点'):'章节概览'} · 点击图中节点查看完整说明</small>
   {!active?
     <PagedStudyText field="summary" text={note.summary} keywords={note.keywords}/>:
     point?<><h4><StudyText field={`point-title-${active.topic}-${active.point}`} text={point.title} keywords={note.keywords}/></h4><PagedStudyText field={`point-${active.topic}-${active.point}`} text={point.content} keywords={note.keywords}/>{sourceLinks(point.refs)}</>:
     topic?<><h4><StudyText field={`title-${active.topic}`} text={topic.title} keywords={note.keywords}/></h4><PagedStudyText field={`topic-${active.topic}`} text={topic.content} keywords={note.keywords}/>{sourceLinks(topic.refs)}</>:null
   }
  </div>
 </section>
}
