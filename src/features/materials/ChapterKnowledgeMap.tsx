import { useLayoutEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { BookOpen, ChevronDown, GitFork, Minus, Plus, RotateCcw } from 'lucide-react'
import type { ChapterNote } from '../../core/quiz.ts'
import { MarkdownText } from '../../shared/MarkdownText.tsx'
import { PagedStudyText } from '../reading/PagedStudyText.tsx'
import { StudyText } from '../reading/Reading.tsx'

type Selection={topic:number;point?:number}
type Layout='tree'|'mind'

/** A visual hierarchy derived entirely from existing note data. It does not
 * infer relationships or generate additional AI requests. */
export function ChapterKnowledgeMap({note,sourceLinks}:{note:ChapterNote;sourceLinks:(refs?:string[])=>ReactNode}){
 const [selected,setSelected]=useState<Selection|null>(null)
 const [expanded,setExpanded]=useState<Set<number>>(()=>new Set())
 const [layout,setLayout]=useState<Layout>('tree')
 const [zoom,setZoom]=useState(100)
 const [canvasWidth,setCanvasWidth]=useState(0)
 const viewport=useRef<HTMLDivElement>(null)
 const pan=useRef<{id:number;x:number;y:number;left:number;top:number}|null>(null)
 const topic=selected?note.topics[selected.topic]:undefined
 const point=topic&&selected?.point!==undefined?topic.points?.[selected.point]:undefined
 const active=topic?selected:null
 const branches=note.topics.flatMap((t,i)=>t.points?.length?[i]:[])
 const openCount=branches.filter(i=>expanded.has(i)).length
 const totalPoints=note.topics.reduce((sum,t)=>sum+(t.points?.length||0),0)

 // CSS zoom scales both labels and connector geometry; using the measured base
 // width lets zooming beyond the viewport produce real, pannable overflow.
 useLayoutEffect(()=>{
  const el=viewport.current
  if(!el)return
  const measure=()=>setCanvasWidth(el.clientWidth)
  measure()
  if(typeof ResizeObserver!=='undefined'){
   const observer=new ResizeObserver(measure)
   observer.observe(el)
   return ()=>observer.disconnect()
  }
  window.addEventListener('resize',measure)
  return ()=>window.removeEventListener('resize',measure)
 },[])

 function toggleTopic(i:number){
  const hasPoints=!!note.topics[i]?.points?.length
  if(hasPoints&&!expanded.has(i)){
   setExpanded(current=>new Set(current).add(i))
   setSelected({topic:i})
  }else{
   if(hasPoints)setExpanded(current=>{const next=new Set(current);next.delete(i);return next})
   setSelected(current=>current?.topic===i?null:hasPoints?current:{topic:i})
  }
 }
 function togglePoint(i:number,j:number){
  setSelected(current=>current?.topic===i&&current.point===j?{topic:i}:{topic:i,point:j})
 }
 function expandAll(){setExpanded(new Set(branches))}
 function collapseAll(){setExpanded(new Set());setSelected(null)}
 function resetView(){setZoom(100);viewport.current?.scrollTo({top:0,left:0})}
 function switchLayout(next:Layout){
  setLayout(next)
  viewport.current?.scrollTo({top:0,left:0})
 }
 // Touch users get native, momentum-enabled scrolling. For mouse users the
 // blank canvas can also be dragged without interfering with node clicks.
 function startPan(e:PointerEvent<HTMLDivElement>){
  if(e.pointerType!=='mouse'||e.button!==0||(e.target as Element).closest('button,a,input,select,textarea'))return
  const el=e.currentTarget
  if(el.scrollWidth<=el.clientWidth&&el.scrollHeight<=el.clientHeight)return
  pan.current={id:e.pointerId,x:e.clientX,y:e.clientY,left:el.scrollLeft,top:el.scrollTop}
  el.setPointerCapture(e.pointerId)
  el.dataset.dragging='true'
  e.preventDefault()
 }
 function movePan(e:PointerEvent<HTMLDivElement>){
  const prior=pan.current
  if(prior?.id!==e.pointerId)return
  const el=e.currentTarget
  el.scrollLeft=prior.left+prior.x-e.clientX
  el.scrollTop=prior.top+prior.y-e.clientY
 }
 function endPan(e:PointerEvent<HTMLDivElement>){
  if(pan.current?.id!==e.pointerId)return
  pan.current=null
  delete e.currentTarget.dataset.dragging
 }

 return <section className="chapter-knowledge-map stack" aria-label="章节知识结构图">
  <div className="knowledge-toolbar">
   <div className="knowledge-toolbar-summary">
    <strong><GitFork size={15}/> 章节导图</strong>
    <small>{note.topics.length} 个知识点 · {totalPoints} 个细分要点 · 已展开 {openCount}/{branches.length} 个分支</small>
   </div>
   <div className="knowledge-controls" role="group" aria-label="导图布局">
    <button type="button" className="knowledge-tool" aria-pressed={layout==='tree'} onClick={()=>switchLayout('tree')}>纵向树</button>
    <button type="button" className="knowledge-tool" aria-pressed={layout==='mind'} onClick={()=>switchLayout('mind')}>横向图</button>
   </div>
   <div className="knowledge-controls" role="group" aria-label="导图展开与折叠">
    <button type="button" className="knowledge-tool" disabled={!branches.length||openCount===branches.length} onClick={expandAll}>全部展开</button>
    <button type="button" className="knowledge-tool" disabled={!openCount&&!active} onClick={collapseAll}>全部收起</button>
   </div>
   <div className="knowledge-controls knowledge-zoom" role="group" aria-label="导图缩放">
    <button type="button" className="knowledge-tool" aria-label="缩小导图" disabled={zoom<=60} onClick={()=>setZoom(z=>Math.max(60,z-20))}><Minus size={16}/></button>
    <output aria-label="导图缩放比例">{zoom}%</output>
    <button type="button" className="knowledge-tool" aria-label="放大导图" disabled={zoom>=160} onClick={()=>setZoom(z=>Math.min(160,z+20))}><Plus size={16}/></button>
    <button type="button" className="knowledge-tool" aria-label="重置导图视图" onClick={resetView}><RotateCcw size={14}/><span>重置</span></button>
   </div>
  </div>
  <div className="knowledge-map-viewport" ref={viewport} tabIndex={0} aria-label="可滑动的知识导图" onPointerDown={startPan} onPointerMove={movePan} onPointerUp={endPan} onPointerCancel={endPan} onLostPointerCapture={endPan}>
   <div className="knowledge-map-canvas" data-layout={layout} style={{width:layout==='mind'?Math.max(canvasWidth,720):canvasWidth||'100%',zoom:zoom/100}}>
    <div className="knowledge-root">
     <button type="button" className="knowledge-node knowledge-root-node" aria-pressed={!active} onClick={()=>setSelected(null)}>
      <BookOpen size={17}/><span><MarkdownText text={note.section} copy={false}/></span><small>{note.topics.length} 个知识点 · {totalPoints} 个要点</small>
     </button>
    </div>
    {!!note.topics.length&&<div className="knowledge-trunk" aria-hidden="true"/>}
    {note.topics.length?<div className="knowledge-branches">
     {note.topics.map((t,i)=>{
      const isActive=active?.topic===i
      const isOpen=expanded.has(i)&&!!t.points?.length
      return <div key={i} className="knowledge-branch" data-expanded={isOpen}>
       <button type="button" className="knowledge-node knowledge-topic-node" aria-pressed={isActive} aria-expanded={t.points?.length?isOpen:undefined} onClick={()=>toggleTopic(i)}>
        <span className="knowledge-node-index">{String(i+1).padStart(2,'0')}</span><strong><MarkdownText text={t.title} copy={false}/></strong>
        <small>{t.points?.length||0} 个细分要点</small>{!!t.points?.length&&<ChevronDown className={isOpen?'knowledge-chevron open':'knowledge-chevron'} size={14}/>}
       </button>
       {isOpen&&<div className="knowledge-points">
        {t.points?.map((p,j)=><button type="button" key={j} className="knowledge-node knowledge-point-node" aria-pressed={isActive&&active?.point===j} onClick={()=>togglePoint(i,j)}>
         <span className="knowledge-node-index">{i+1}.{j+1}</span><span><MarkdownText text={p.title} copy={false}/></span>
        </button>)}
       </div>}
      </div>
     })}
    </div>:<small className="muted">本章尚无细分知识点。</small>}
   </div>
  </div>
  <small className="knowledge-map-hint">点知识点展开/收起分支，点细分要点查看详情；可滑动画布或放大阅读。</small>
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
