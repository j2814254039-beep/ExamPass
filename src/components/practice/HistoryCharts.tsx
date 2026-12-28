import { type summary, duration } from '../../features/practice/progress.ts'
import type { ChartDay, ResponseRecord } from '../../type/practice.ts'
import { useState } from 'react'
import { dailyWindow } from '../../features/practice/historyCharts.ts'
import { ChevronLeft, ChevronRight } from 'lucide-react'

type Summary = ReturnType<typeof summary>

const statuses = [{key:'correct',label:'答对'},{key:'wrong',label:'答错'},{key:'pending',label:'待判定'}] as const

const W=344,H=154,L=33,R=9,T=12,B=28

const PW=W-L-R,PH=H-T-B

const short=(date:string)=>date.slice(5).replace('-','/')

function dayLabel(d:ChartDay){return `${d.date} · ${d.count} 题 · 正确率 ${d.rate===null?'—':d.rate+'%'}`}

function xAt(i:number,n:number){return L+PW*(i+.5)/Math.max(1,n)}

function showLabel(i:number,n:number){const interval=Math.max(1,Math.ceil(n/5));return i===0||i===n-1||(i%interval===0&&n-1-i>=Math.max(2,interval-1))}

function Grid({items,labels,maximum}:{items:ChartDay[];labels:number[];maximum:number}){
 return <>
  {labels.map(v=>{const y=T+PH*(1-v/maximum);return <g key={v}><line x1={L} x2={W-R} y1={y} y2={y} className="chart-gridline"/><text x={L-5} y={y+3} textAnchor="end" className="chart-label">{v}</text></g>})}
  {items.map((d,i)=>showLabel(i,items.length)&&<text key={d.date} x={xAt(i,items.length)} y={H-9} textAnchor="middle" className="chart-label">{short(d.date)}</text>)}
 </>
}

function VolumeChart({items,selected,choose}:{items:ChartDay[];selected:string;choose:(d:string)=>void}){
 const max=Math.max(1,...items.map(d=>d.count)), step=Math.max(1,Math.ceil(max/3)), top=step*3
 const width=PW/Math.max(1,items.length),bar=Math.min(30,width*.72)
 return <svg className="history-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="每日练习量堆叠柱状图，绿色答对、红色答错、暖色待判定">
   <Grid items={items} labels={[0,step,step*2,top]} maximum={top}/>
   {items.map((d,i)=>{
     let sum=0
     const x=xAt(i,items.length)
     return <g key={d.date} onClick={()=>choose(d.date)} className="chart-hit">
       {selected===d.date&&<rect x={x-width/2+1} y={T} width={Math.max(1,width-2)} height={PH} rx="4" className="chart-selected"/>}
       {statuses.map(s=>{const h=PH*d[s.key]/top;sum+=h;return h>0?<rect key={s.key} x={x-bar/2} y={T+PH-sum} width={bar} height={h} className={'chart-'+s.key}/>:null})}
       <rect x={x-width/2} y={T} width={width} height={PH} fill="transparent"><title>{dayLabel(d)}</title></rect>
     </g>
   })}
 </svg>
}

function AccuracyChart({items,selected,choose}:{items:ChartDay[];selected:string;choose:(d:string)=>void}){
 const n=items.length,w=PW/Math.max(1,n),y=(rate:number)=>T+PH*(1-rate/100)
 // Never join across dates without graded work.
 const segments:string[]=[];let current=''
 items.forEach((d,i)=>{if(d.rate===null){if(current)segments.push(current);current='';return}current+=(current?' L':'M')+xAt(i,n)+' '+y(d.rate)})
 if(current)segments.push(current)
 return <svg className="history-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="每日正确率折线图，未判定不计入分母，无判定记录不画点">
  <Grid items={items} labels={[0,25,50,75,100]} maximum={100}/>
  {segments.map((p,i)=><path key={i} d={p} strokeWidth="2.2" className="chart-trend" fill="none" strokeLinecap="round" strokeLinejoin="round"/>)}
  {items.map((d,i)=>{
    const x=xAt(i,n)
    return <g key={d.date} onClick={()=>choose(d.date)} className="chart-hit">
      {selected===d.date&&<line x1={x} x2={x} y1={T} y2={T+PH} className="chart-guide"/>}
      {d.rate!==null&&<circle cx={x} cy={y(d.rate)} r={selected===d.date?4.3:3} className="chart-point"/>}
      <rect x={x-w/2} y={T} width={w} height={PH} fill="transparent"><title>{dayLabel(d)}</title></rect>
    </g>
  })}
 </svg>
}

function Distribution({sum}:{sum:Summary}){
 let offset=0
 return <div className="history-distribution">
   <svg viewBox="0 0 124 124" role="img" aria-label={`练习分布：答对 ${sum.correct}，答错 ${sum.wrong}，待判定 ${sum.pending}`}>
     <circle cx="62" cy="62" r="48" fill="none" strokeWidth="15" className="chart-ring-base"/>
     {statuses.map(s=>{const pct=sum.count?100*sum[s.key]/sum.count:0, dashoffset=-offset;offset+=pct;return pct>0?<circle key={s.key} cx="62" cy="62" r="48" pathLength="100" fill="none" strokeWidth="15" strokeDasharray={`${pct} ${100-pct}`} strokeDashoffset={dashoffset} transform="rotate(-90 62 62)" className={'chart-ring-'+s.key}/>:null})}
     <text x="62" y="60" textAnchor="middle" className="chart-total">{sum.count}</text>
     <text x="62" y="76" textAnchor="middle" className="chart-label">作答次数</text>
   </svg>
   <div className="chart-legend">
     {statuses.map(s=><div className="between" key={s.key}><span><i className={'chart-'+s.key}/>{s.label}</span><b>{sum[s.key]}</b><small>{sum.count?Math.round(sum[s.key]*100/sum.count):0}%</small></div>)}
     <small>正确率 {sum.rate}（仅已判定）</small>
   </div>
 </div>
}

export function HistoryCharts({dates,period,start,sum}:{dates:Map<string,ResponseRecord[]>;period:string;start:Date;sum:Summary}){
 const [page,setPage]=useState(0),[picked,setPicked]=useState('')
 const window=dailyWindow(dates,period,start,page)
 const selected=window.items.find(d=>d.date===picked)??window.items.filter(d=>d.count>0).at(-1)??window.items.at(-1)!
 const move=(next:number)=>{setPage(next);setPicked('')}
 return <section className="card stack history-charts" aria-label="学习统计图表">
  <div className="between"><h2>学习统计图表</h2><span className="badge">{period}</span></div>
  <div className="history-chart-panel stack">
   <h3>作答分布</h3><Distribution sum={sum}/>
  </div>
  <div className="between history-chart-tools">
   <div><strong>{short(window.items[0].date)} – {short(window.items.at(-1)!.date)}</strong><small> · 每段最多 14 天</small></div>
   <div className="row"><button type="button" className="outline" aria-label="前一段图表" disabled={window.index+1>=window.windows} onClick={()=>move(window.index+1)}><ChevronLeft size={16}/></button><button type="button" className="outline" aria-label="后一段图表" disabled={window.index===0} onClick={()=>move(window.index-1)}><ChevronRight size={16}/></button></div>
  </div>
  <div className="history-chart-grid">
   <div className="history-chart-panel stack"><h3>每日练习量</h3><VolumeChart items={window.items} selected={selected.date} choose={setPicked}/><small>柱高为当日作答次数，颜色与上方分布一致。</small></div>
   <div className="history-chart-panel stack"><h3>正确率趋势（%）</h3><AccuracyChart items={window.items} selected={selected.date} choose={setPicked}/><small>无已判定题目的一天不画点，不把缺失日期当作 0%。</small></div>
  </div>
  <div className="history-chart-detail">
   <label className="field">查看日期<select aria-label="图表查看日期" value={selected.date} onChange={e=>setPicked(e.target.value)}>{window.items.map(d=><option key={d.date} value={d.date}>{d.date}</option>)}</select></label>
   <div><strong>{selected.count} 题</strong><span>答对 {selected.correct} · 答错 {selected.wrong} · 待判定 {selected.pending}</span><small>正确率 {selected.rate===null?'—':selected.rate+'%'} · 用时 {duration(selected.ms)}</small></div>
  </div>
 </section>
}
