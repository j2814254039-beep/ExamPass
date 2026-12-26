export type MarkdownKind = 'text'|'code'|'block'|'bold'|'italic'|'strike'|'heading'|'quote'|'list'|'rule'|'link'|'table'|'formula'
export type MarkdownPart = {
  start:number; end:number; kind:MarkdownKind; level?:number; language?:string; marker?:string;
  children?:MarkdownPart[]; rows?:MarkdownPart[][]; destination?:string;
  /** Display formulas stay literal and use their own block spacing. */
  block?:boolean
  /** Includes syntax delimiters, for lossless page boundaries. */
  rawStart?:number; rawEnd?:number
}
type Range = {start:number;end:number}
type FormulaRange = Range & {block:boolean}
function part(start:number,end:number,kind:MarkdownKind,extra:Partial<MarkdownPart>={}):MarkdownPart {
  return {start,end,kind,...extra}
}
function formulaOpen(raw:string,i:number){
 if(raw[i]==='$')return raw[i+1]==='$'&&raw[i+2]!=='$'?{closer:'$$',length:2,block:true}:undefined
 if(raw[i]!=='\\')return
 const next=raw[i+1]
 if(next==='('||next==='[')return {closer:next==='('?'\\)':'\\]',length:2,block:next==='['}
 if(!raw.startsWith('\\begin{',i))return
 const brace=raw.indexOf('}',i+7),env=raw.slice(i+7,brace)
 if(brace>i+7&&/^[A-Za-z*]+$/.test(env))return {closer:`\\end{${env}}`,length:brace+1-i,block:false}
}
function scanFormulas(raw:string):FormulaRange[] {
 const out:FormulaRange[]=[],marker=/[$\\]/g
 for(let m;(m=marker.exec(raw));){
  const i=m.index,c=raw[i],next=raw[i+1]
  if(c==='$'&&next!=='$'){
   if(!next||/\s/.test(next))continue
   for(let j=i+1;j<raw.length&&raw[j]!=='\n';j++){
    if(raw[j]==='\\'){j++;continue}
    if(raw[j]==='$'){
     if(!/\s/.test(raw[j-1])&&!/[\d$]/.test(raw[j+1]||'')){out.push({start:i,end:j+1,block:false});marker.lastIndex=j+1}
     break
    }
   }
   continue
  }
  if(c==='\\'&&next==='$'){marker.lastIndex=i+2;continue}
  const open=formulaOpen(raw,i)
  if(!open)continue
  const from=i+open.length,end=raw.indexOf(open.closer,from)
  if(end>from){out.push({start:i,end:end+open.closer.length,block:open.block});marker.lastIndex=end+open.closer.length}
 }
 return out
}
function maskFormulas(raw:string,ranges:FormulaRange[]){
  let out='',pos=0
  for(const r of ranges){out+=raw.slice(pos,r.start)+'\uE000'.repeat(r.end-r.start);pos=r.end}
  return ranges.length?out+raw.slice(pos):raw
}
function inline(text:string,start:number,end:number):MarkdownPart[] {
  const out:MarkdownPart[]=[]
  const raw=text.slice(start,end)
  // Do not interpret HTML, images or arbitrary URLs, and keep exact source offsets.
  const formulas=scanFormulas(raw),masked=maskFormulas(raw,formulas)
  // Masking keeps formula characters invisible to emphasis while preserving offsets.
  const pattern=/(`+)([^\n]+?)\1|\*\*((?:`[^`\n]*`|[^*\n`]|\*(?!\*)|`(?![^`\n]*`))+?)\*\*|__((?:`[^`\n]*`|[^_\n`]|_(?!_)|`(?![^`\n]*`))+?)__|~~([^~\n]+)~~|(?<![\w*])\*([^*\n]+)\*(?!\*)|(?<![\w_])_([^_\n]+)_(?![\w_])|(?<!!)\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g
  let pos=0,nextFormula=0
  const emit=(from:number,to:number)=>{
    while(nextFormula<formulas.length&&formulas[nextFormula].end<=from)nextFormula++
    let cursor=from
    while(nextFormula<formulas.length&&formulas[nextFormula].start<to){
      const r=formulas[nextFormula]
      if(r.end>to)break
      if(r.start>cursor)out.push(part(start+cursor,start+r.start,'text'))
      out.push(part(start+r.start,start+r.end,'formula',r.block?{block:true}:{}))
      cursor=r.end;nextFormula++
    }
    if(cursor<to)out.push(part(start+cursor,start+to,'text'))
  }
  for(const m of masked.matchAll(pattern)){
    const i=m.index!
    emit(pos,i)
    const content=m[2]??m[3]??m[4]??m[5]??m[6]??m[7]??m[8]
    const kind:MarkdownKind=m[2]!==undefined?'code':m[3]!==undefined||m[4]!==undefined?'bold':m[5]!==undefined?'strike':m[8]!==undefined?'link':'italic'
    const off=m[2]!==undefined?m[1].length:kind==='bold'||kind==='strike'?2:1
    const a=start+i+off,b=a+content.length
    // A strong span can contain literal single stars (Dart async*) or
    // inline code and emphasis. Keep leaf offsets for study annotations.
    const nested=kind==='bold'||kind==='italic'||kind==='strike'?inline(text,a,b):undefined
    const destination=kind==='link'?raw.slice(i+m[0].length-1-m[9].length,i+m[0].length-1):undefined
    out.push(part(a,b,kind,{rawStart:start+i,rawEnd:start+i+m[0].length,
      ...(nested?.some(p=>p.kind!=='text')?{children:nested}:{}),
      ...(destination!==undefined?{destination}:{})}))
    pos=i+m[0].length
  }
  emit(pos,raw.length)
  return out
}
function linesOf(text:string,start=0,end=text.length):Range[]{
  return [...text.slice(start,end).matchAll(/[^\n]*(?:\n|$)/g)].filter(m=>m[0].length).map(m=>({start:start+m.index!,end:start+m.index!+m[0].length}))
}
const codeLike=(s:string)=>/^(?:#include\b|import\s|(?:public |private |static )*(?:class|def|function|const|let|var|int|void|String|return|if|for|while)\b|[{};]+$|[A-Za-z_$][\w.$]*(?:\s*\(|\s*=))/.test(s)&&!/[。！？]/.test(s)
const strongCode=(s:string)=>/^(?:#include\s*[<"]|(?:int|void|long|float|double|const|let|var|return|String)\b.*[;{}]|(?:def|class|function)\s+\w+.*[:{]|[\w.$]+\s*\(.*\);\s*$)/.test(s)&&!/[。！？]/.test(s)
const trimEnd=(text:string,r:Range)=>r.end-(text.slice(r.start,r.end).match(/\r?\n$/)?.[0].length??0)
function blockFormula(lines:Range[],i:number,r:Range,s:string,clean:(r:Range)=>string){
 let lead=0
 while(lead<4&&s[lead]===' ')lead++
 if(lead>3)return
 const head=s.slice(lead),open=formulaOpen(head,0)
 if(!open||head.startsWith('\\('))return
 const opener=head.slice(0,open.length),closer=open.closer,rest=head.slice(open.length),openerStart=r.start+lead
 for(let j=i;j<lines.length;j++){
  const line=j===i?rest:clean(lines[j]),at=line.lastIndexOf(closer)
  if(at<0)continue
  if(line.slice(at+closer.length).trim())return
  const end=j===i?openerStart+opener.length+at:lines[j].start+at
  return {part:part(openerStart,end+closer.length,'formula',{block:true,rawStart:r.start,rawEnd:j===i?r.end:lines[j].end}),next:j+1}
 }
}
function cells(text:string,r:Range):MarkdownPart[]{
  const end=trimEnd(text,r), raw=text.slice(r.start,end)
  let a=raw.startsWith('|')?1:0
  const result:MarkdownPart[]=[]
  for(let i=a;i<=raw.length;i++){
    if(i===raw.length||(raw[i]==='|'&&raw[i-1]!=='\\')){
      if(i===raw.length&&a===i&&raw.endsWith('|'))break
      const value=raw.slice(a,i), left=value.length-value.trimStart().length, right=value.trimEnd().length
      const st=r.start+a+left, en=r.start+a+Math.max(left,right)
      result.push(part(st,en,'text',{children:inline(text,st,en)}))
      a=i+1
    }
  }
  return result
}
/** Safe, offline Markdown display layer. Source ranges anchor annotations and pagination.
 * Raw HTML and images remain literal; only recognized formatting is transformed. */
export function markdownParts(text:string,forceCode=false):MarkdownPart[] {
  if(forceCode&&!/^\s*(?:```|~~~)/.test(text))return text.length?[part(0,text.length,'block')]:[]
  const out:MarkdownPart[]=[]
  const lines=linesOf(text)
  const clean=(r:Range)=>text.slice(r.start,trimEnd(text,r))
  let i=0
  while(i<lines.length){
    const r=lines[i],s=clean(r)
    const fence=s.match(/^ {0,3}(`{3,}|~{3,})\s*([\w.+#-]*)[^\n]*$/)
    if(fence){
      let j=i+1
      const close=new RegExp('^ {0,3}'+fence[1][0]+'{'+fence[1].length+',}[ \\t]*$')
      while(j<lines.length&&!close.test(clean(lines[j])))j++
      const end=j<lines.length?lines[j].start:text.length
      if(end>r.end)out.push(part(r.end,end,'block',{language:fence[2]||undefined,rawStart:r.start,rawEnd:j<lines.length?lines[j].end:end}))
      i=j+1;continue
    }
    // Display math may span several lines; keep the whole expression together.
    const display=blockFormula(lines,i,r,s,clean)
    if(display){out.push(display.part);i=display.next;continue}
    const heading=s.match(/^ {0,3}(#{1,6})[ \t]+(.+?)\s*#*$/)
    if(heading){
      const start=r.start+s.indexOf(heading[2],s.indexOf(heading[1])+heading[1].length)
      out.push(part(start,start+heading[2].length,'heading',{level:heading[1].length,children:inline(text,start,start+heading[2].length),rawStart:r.start,rawEnd:r.end}));i++;continue
    }
    if(i+1<lines.length&&s.includes('|')&&/^\s*\|?\s*:?-{3,}:?\s*(?:\|\s*:?-{3,}:?\s*)+\|?\s*$/.test(clean(lines[i+1]))){
      const header=cells(text,r), rows=[header];let j=i+2
      while(j<lines.length&&clean(lines[j]).includes('|')&&clean(lines[j]).trim()){rows.push(cells(text,lines[j]));j++}
      out.push(part(r.start,lines[j-1].end,'table',{rows,rawStart:r.start,rawEnd:lines[j-1].end}));i=j;continue
    }
    if(/^ {0,3}(?:(?:-\s*){3,}|(?:\*\s*){3,}|(?:_\s*){3,})$/.test(s)){
      out.push(part(r.start,trimEnd(text,r),'rule',{rawStart:r.start,rawEnd:r.end}));i++;continue
    }
    const quote=s.match(/^ {0,3}>[ \t]?(.*)$/)
    const list=s.match(/^(\s*)([-+*]|\d+[.)])[ \t]+(.*)$/)
    if(quote||list){
      const value=quote?quote[1]:list![3]
      const start=r.start+s.length-value.length,end=start+value.length
      out.push(part(start,end,quote?'quote':'list',{marker:list?(/^\d/.test(list[2])?list[2]:'•'):undefined,level:list?Math.min(4,Math.floor(list[1].length/2)):undefined,children:inline(text,start,end),rawStart:r.start,rawEnd:r.end}));i++;continue
    }
    if(/^(?: {4}|\t)\S/.test(s)){
      let j=i+1
      while(j<lines.length&&/^(?: {4}|\t)/.test(clean(lines[j])))j++
      out.push(part(r.start,lines[j-1].end,'block'));i=j;continue
    }
    if(codeLike(s.trim())||strongCode(s.trim())){
      let j=i+1
      while(j<lines.length&&codeLike(clean(lines[j]).trim()))j++
      if(j-i>=2||strongCode(s.trim())){
        out.push(part(r.start,lines[j-1].end,'block'));i=j;continue
      }
    }
    // Merge consecutive plain ranges so legacy offset behavior is unchanged.
    const tokens=inline(text,r.start,r.end)
    for(const p of tokens){
      const prev=out.at(-1)
      if(prev?.kind==='text'&&p.kind==='text'&&prev.end===p.start)prev.end=p.end
      else out.push(p)
    }
    i++
  }
  return out
}

export type CodeToken={start:number;end:number;kind:'comment'|'string'|'keyword'|'number'|'plain'}
/** Cheap lexical coloring, not a language interpreter; text is never executed. */
export function codeTokens(text:string,start=0,end=text.length):CodeToken[]{
  const raw=text.slice(start,end), out:CodeToken[]=[]
  if(raw.length>30000)return [{start,end,kind:'plain'}]
  const re=/(\/\*[^]*?\*\/|\/\/[^\n]*|#[^\n]*|--[^\n]*)|("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')|\b(?:abstract|bool|boolean|break|case|catch|char|class|const|continue|def|double|else|enum|except|export|false|float|for|from|function|if|import|int|interface|let|long|new|null|None|package|private|protected|public|return|select|static|string|String|struct|switch|throw|true|try|type|var|void|while|with|yield|SELECT|FROM|WHERE|JOIN|INSERT|UPDATE|DELETE)\b|\b(?:0[xX][\da-fA-F]+|\d+(?:\.\d+)?)\b/g
  let pos=0
  for(const m of raw.matchAll(re)){
    const i=m.index!
    if(i>pos)out.push({start:start+pos,end:start+i,kind:'plain'})
    out.push({start:start+i,end:start+i+m[0].length,kind:m[1]?'comment':m[2]?'string':/^\d/.test(m[0])?'number':'keyword'})
    pos=i+m[0].length
  }
  if(pos<raw.length)out.push({start:start+pos,end,kind:'plain'})
  return out
}
