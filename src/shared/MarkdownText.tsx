import {markdownParts} from './markdown.ts'
import type {ReactNode} from 'react'

export function MarkdownText({text,render}:{text:string;render?:(start:number,end:number)=>ReactNode}) {
  return <span className="markdown-text">{markdownParts(text).map(({start,end,kind})=>{
    const body=render?render(start,end):text.slice(start,end)
    return <span key={start} className={'md-'+kind} data-raw-start={start}>{body}</span>
  })}</span>
}
