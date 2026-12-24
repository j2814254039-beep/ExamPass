import {markdownParts} from './markdown.ts'
import type {ReactNode} from 'react'
import {CopyButton} from './CopyText.tsx'

export function MarkdownText({text,render}:{text:string;render?:(start:number,end:number)=>ReactNode}) {
  return <span className="markdown-text">{markdownParts(text).map(({start,end,kind})=>{
    const body=render?render(start,end):text.slice(start,end)
    if(kind==='block'&&!render) return <span className="md-code-card" key={start}>
      <span className="md-code-head"><small>CODE</small><CopyButton text={text.slice(start,end)} label="复制代码"/></span>
      <code className="md-code-content">{body}</code>
    </span>
    return <span key={start} className={'md-'+kind} data-raw-start={start}>{body}</span>
  })}</span>
}
