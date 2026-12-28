import { type ReactNode, useState, useRef, useEffect, type CSSProperties, type ClipboardEvent } from 'react'
import type { MarkdownPart, MarkdownLayoutPart } from '../../type/markdown.ts'
import { copyText } from './CopyText.tsx'
import { MarkdownFormula } from './MarkdownFormula.tsx'
import { codeTokens, markdownParts } from '../../shared/markdown.ts'
import { layoutMarkdownParts } from '../../shared/proseLayout.ts'

// Chrome's clipboard serializer adds line breaks around MathML, even in a shadow tree.
function copyFormulaSelection(event: ClipboardEvent<HTMLSpanElement>) {
  const selection = document.getSelection()
  if (!selection?.rangeCount || selection.isCollapsed) return
  const range = selection.getRangeAt(0)
  for (const formula of event.currentTarget.querySelectorAll('.md-formula-source')) {
    if (!range.intersectsNode(formula)) continue
    event.clipboardData.setData('text/plain', selection.toString())
    event.preventDefault()
    return
  }
}

export function MarkdownText({text,render,copy=true,code=false,parts,prose=false}:{text:string;render?:(start:number,end:number)=>ReactNode;copy?:boolean;code?:boolean;parts?:MarkdownPart[];prose?:boolean}) {
  const [copied,setCopied]=useState<number>()
  const timer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined)
  useEffect(()=>()=>clearTimeout(timer.current),[])
  const body=(a:number,b:number)=>render?render(a,b):text.slice(a,b)
  const copyBlock=async(p:MarkdownPart)=>{
    setCopied(await copyText(text.slice(p.start,p.end)) ? p.start : -p.start - 1)
    clearTimeout(timer.current);timer.current=setTimeout(()=>setCopied(undefined),1600)
  }
  const renderParts=(list:MarkdownLayoutPart[]):ReactNode=>list.map((p,i)=>{
    const {start,end,kind}=p
    if(kind==='paragraph')return <span key={i} className="md-paragraph">{renderParts(p.children)}</span>
    if(kind==='separator')return <span key={i} className="md-paragraph-sep" data-raw-start={start}>{body(start,end)}</span>
    if(kind==='block')return <span key={i} className="md-codebox">
      <span className="md-codebar" data-md-ui="true"><span>{p.language||'CODE'}</span>{copy&&<button type="button" className="md-copy" aria-label="复制代码" onClick={e=>{e.stopPropagation();void copyBlock(p)}}>{copied===start?'已复制':copied===-start-1?'请长按复制':'复制'}</button>}</span>
      <span className="md-block" data-raw-start={start}>{codeTokens(text,start,end).map(t=><span key={t.start} className={'md-syntax-'+t.kind}>{body(t.start,t.end)}</span>)}</span>
    </span>
    if(kind==='table')return <span className="md-table-scroll" key={i}><span role="table" className="md-table">{p.rows?.map((row,j)=><span key={j} role="row" className="md-row">{row.map((c,k)=><span key={k} role={j?'cell':'columnheader'} className="md-cell">{renderParts(c.children||[])}</span>)}</span>)}</span></span>
    if(kind==='rule')return <span key={i} className="md-rule" aria-hidden="true"/>
    if(kind==='formula')return <MarkdownFormula key={i} source={text.slice(start,end)} start={start} block={p.block}>{body(start,end)}</MarkdownFormula>
    if(p.children)return <span key={i} className={'md-'+kind} data-level={p.level} data-marker={p.marker} style={kind==='list'?{'--md-indent':p.level||0} as CSSProperties:undefined}>{renderParts(p.children)}</span>
    return <span key={i} className={'md-'+kind} data-raw-start={start} title={kind==='link'?p.destination:undefined}>{body(start,end)}</span>
  })
  const source=parts??markdownParts(text,code)
  return <span className={'markdown-text'+(prose?' md-prose':'')} onCopy={copyFormulaSelection}>{renderParts(prose ? layoutMarkdownParts(text,source) : source)}</span>
}
