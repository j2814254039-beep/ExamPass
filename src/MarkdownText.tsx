import { markdownParts, codeTokens, type MarkdownPart } from './markdown.ts'
import { useEffect, useRef, useState, type ReactNode, type CSSProperties } from 'react'

async function copyText(text:string){
  try{if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(text);return}}catch{}
  const node=document.createElement('textarea')
  node.value=text;node.style.position='fixed';node.style.opacity='0';node.style.inset='0 auto auto 0'
  const old=document.activeElement as HTMLElement|null
  document.body.append(node);node.select()
  try{if(!document.execCommand('copy'))throw Error('copy failed')}finally{node.remove();old?.focus({preventScroll:true})}
}

export function MarkdownText({text,render,copy=true,code=false,parts}:{text:string;render?:(start:number,end:number)=>ReactNode;copy?:boolean;code?:boolean;parts?:MarkdownPart[]}) {
  const [copied,setCopied]=useState<number>()
  const timer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined)
  useEffect(()=>()=>clearTimeout(timer.current),[])
  const body=(a:number,b:number)=>render?render(a,b):text.slice(a,b)
  const copyBlock=async(p:MarkdownPart)=>{
    try{await copyText(text.slice(p.start,p.end));setCopied(p.start)}catch{setCopied(-p.start-1)}
    clearTimeout(timer.current);timer.current=setTimeout(()=>setCopied(undefined),1600)
  }
  const renderParts=(list:MarkdownPart[]):ReactNode=>list.map((p,i)=>{
    const {start,end,kind}=p
    if(kind==='block')return <span key={i} className="md-codebox">
      <span className="md-codebar" data-md-ui="true"><span>{p.language||'CODE'}</span>{copy&&<button type="button" className="md-copy" aria-label="复制代码" onClick={e=>{e.stopPropagation();void copyBlock(p)}}>{copied===start?'已复制':copied===-start-1?'请长按复制':'复制'}</button>}</span>
      <span className="md-block" data-raw-start={start}>{codeTokens(text,start,end).map(t=><span key={t.start} className={'md-syntax-'+t.kind}>{body(t.start,t.end)}</span>)}</span>
    </span>
    if(kind==='table')return <span className="md-table-scroll" key={i}><span role="table" className="md-table">{p.rows?.map((row,j)=><span key={j} role="row" className="md-row">{row.map((c,k)=><span key={k} role={j?'cell':'columnheader'} className="md-cell">{renderParts(c.children||[])}</span>)}</span>)}</span></span>
    if(kind==='rule')return <span key={i} className="md-rule" aria-hidden="true"/>
    if(p.children)return <span key={i} className={'md-'+kind} data-level={p.level} data-marker={p.marker} style={kind==='list'?{'--md-indent':p.level||0} as CSSProperties:undefined}>{renderParts(p.children)}</span>
    return <span key={i} className={'md-'+kind} data-raw-start={start} title={kind==='link'?p.destination:undefined}>{body(start,end)}</span>
  })
  return <span className="markdown-text">{renderParts(parts??markdownParts(text,code))}</span>
}
