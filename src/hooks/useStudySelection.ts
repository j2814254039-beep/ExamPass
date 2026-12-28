import type { TextSelection } from '../type/reading.ts'
import { useEffect } from 'react'

export const listeners = new Map<string, (selection?: TextSelection) => void>()

// A single listener covers all pages, including touch selections across colored spans.
export function useStudySelection() {
  useEffect(() => {
    let active: string | undefined
    function read() {
      const selected = document.getSelection()
      const range = selected?.rangeCount ? selected.getRangeAt(0) : undefined
      const host = (node: Node) =>
        (node instanceof Element ? node : node.parentElement)?.closest<HTMLElement>('[data-study-owner]')
      const el = range && !range.collapsed ? host(range.startContainer) : undefined
      const owner = el?.dataset.studyOwner
      if (active && active !== owner) listeners.get(active)?.()
      active = owner
      if (!owner || !el || !range) return
      const notify = listeners.get(owner)
      const quote = range.toString()
      if (host(range.endContainer) !== el || !quote.trim()) return notify?.()
      const prefix = document.createRange()
      prefix.selectNodeContents(el)
      prefix.setEnd(range.startContainer, range.startOffset)
      let start=prefix.toString().length, anchoredQuote=quote
      const raw=el.dataset.studyRaw
      if(raw!==undefined){
        const offset=(node:Node,n:number)=>{
          const token=(node instanceof Element?node:node.parentElement)?.closest<HTMLElement>('[data-raw-start]')
          if(!token||!el.contains(token))return undefined
          const part=document.createRange();part.selectNodeContents(token);part.setEnd(node,n)
          return Number(token.dataset.rawStart)+part.toString().length
        }
        const a=offset(range.startContainer,range.startOffset),b=offset(range.endContainer,range.endOffset)
        if(a===undefined||b===undefined||a>=b)return notify?.()
        start=a;anchoredQuote=raw.slice(a,b)
      }
      const r = range.getBoundingClientRect()
      notify?.({
        anchor: { field: el.dataset.studyField!, start: start + Number(el.dataset.studyOffset || 0), quote:anchoredQuote },
        rect: { left: r.left, top: r.top, right: r.right, bottom: r.bottom },
      })
    }
    document.addEventListener('selectionchange', read)
    return () => document.removeEventListener('selectionchange', read)
  }, [])
}
