export type MarkdownPart={start:number;end:number;kind:'text'|'code'|'block'|'bold'|'heading'}
/** Small safe display layer: only formatting, never HTML or remote resources. */
export function markdownParts(text:string): MarkdownPart[] {
  const out:MarkdownPart[]=[]
  const add=(start:number,end:number,kind:MarkdownPart['kind'])=>{if(end>start)out.push({start,end,kind})}
  const plain=(start:number,end:number)=>{
    const raw=text.slice(start,end)
    // Bare code is a display hint only: require consecutive code-like
    // lines, don't modify the original prompt or interpret embedded HTML.
    const lines=[...raw.matchAll(/[^\n]*(?:\n|$)/g)].filter(m=>m[0].length)
    let plainStart=0,codeStart=-1,codeEnd=0,count=0
    const flush=()=>{
      if(count>=2){add(start+plainStart,start+codeStart,'text');add(start+codeStart,start+codeEnd,'block');plainStart=codeEnd}
      codeStart=-1;count=0
    }
    for(const m of lines){
      const line=m[0].trim()
      const code=/^(?:#include\b|import\s|(?:public |private |static )*(?:class|def|function|const|let|var|int|void|String|return|if|for|while)\b|[{};]+$|[A-Za-z_$][\w.$]*(?:\s*\(|\s*=))/.test(line)
        && (!/[。！？]/.test(line))
      if(code){if(codeStart<0)codeStart=m.index!;codeEnd=m.index!+m[0].length;count++}
      else flush()
    }
    flush();add(start+plainStart,end,'text')
  }
  const inline=(start:number,end:number)=>{
    const raw=text.slice(start,end)
    let p=0
    const pattern=/(`([^`\n]+)`|\*\*([^*\n]+)\*\*|^#{1,6}[ \t]+([^\n]+))/gm
    for(const m of raw.matchAll(pattern)){
      const i=m.index!
      plain(start+p,start+i)
      const value=m[2]??m[3]??m[4]
      const off=m[2]!==undefined?1:m[3]!==undefined?2:m[0].length-value.length
      add(start+i+off,start+i+off+value.length,m[2]!==undefined?'code':m[3]!==undefined?'bold':'heading')
      p=i+m[0].length
    }
    plain(start+p,end)
  }
  let pos=0
  for(const m of text.matchAll(/^```[^\n]*\n([\s\S]*?)^```[ \t]*(?:\r?$)/gm)){
    const i=m.index!
    inline(pos,i)
    const start=i+m[0].indexOf('\n')+1
    add(start,start+m[1].length,'block')
    pos=i+m[0].length
  }
  inline(pos,text.length)
  return out
}
