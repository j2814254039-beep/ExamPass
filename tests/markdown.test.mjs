import { layoutMarkdownParts, needsProseLayout } from '../src/shared/proseLayout.ts'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {markdownParts} from '../src/shared/markdown.ts'
test('markdown code and emphasis render from exact source ranges without parsing HTML',()=>{
 const raw='# Title\nUse `const` **now**\n```js\nconst a = "<script>";\n```\nDone'
 const parts=markdownParts(raw)
 const content=parts.map(p=>[p.kind,raw.slice(p.start,p.end)])
 assert.deepEqual(content.filter(x=>x[0]!=='text'),[['heading','Title'],['code','const'],['bold','now'],['block','const a = "<script>";\n']])
 assert.ok(parts.every((p,i)=>i===0||p.start>=parts[i-1].end))
 const html='<img src="https://example.com">'
 assert.deepEqual(markdownParts(html),[{start:0,end:html.length,kind:'text'}])
})
test('bare consecutive code lines preserve exact source including indentation',()=>{
 const raw='Consider this:\nint a = 1;\n  return a;\nThen explain.'
 const code=markdownParts(raw).find(p=>p.kind==='block')
 assert.equal(raw.slice(code.start,code.end),'int a = 1;\n  return a;\n')
})

test('markdown formatting and tables keep exact original offsets and unsafe HTML literal',()=>{
 const raw='# **Title**\n> Important `x`\n- *italic*\n2. ~~removed~~\n| Name | Value |\n|---|---|\n| A | `int` |\n~~~java\nint n = 7;\n~~~\n<img src=x onerror=alert(1)>'
 const parts=markdownParts(raw)
 assert.deepEqual(parts.map(x=>x.kind),['heading','quote','list','list','table','block','text'])
 assert.equal(parts[0].children[0].kind,'bold')
 assert.equal(parts[1].children[1].kind,'code')
 assert.equal(parts[2].children[0].kind,'italic')
 assert.equal(parts[3].children[0].kind,'strike')
 const table=parts[4]
 assert.equal(table.rows.length,2)
 const cell=table.rows[1][1].children[0]
 assert.equal(raw.slice(cell.start,cell.end),'int')
 assert.equal(parts[5].language,'java')
 assert.equal(raw.slice(parts[5].start,parts[5].end),'int n = 7;\n')
 assert.equal(raw.slice(parts[6].start,parts[6].end),'<img src=x onerror=alert(1)>')
})
test('single bare code, unclosed fences, forced code and syntax coloring preserve exact text',async()=>{
 const {codeTokens}=await import('../src/shared/markdown.ts')
 const text='int count = 42; // hello'
 assert.equal(markdownParts(text)[0].kind,'block')
 const range=markdownParts('~~~python\nprint(1)')[0]
 assert.equal(range.language,'python')
 assert.equal(range.kind,'block')
 assert.equal(markdownParts('x & y',true)[0].kind,'block')
 const tokens=codeTokens(text)
 assert.equal(tokens.map(t=>text.slice(t.start,t.end)).join(''),text)
 assert.ok(tokens.some(t=>t.kind==='keyword'))
 assert.ok(tokens.some(t=>t.kind==='number'))
 assert.ok(tokens.some(t=>t.kind==='comment'))
})

test('bold recognizes Dart async* and literal underscores without leaking formatting markers',()=>{
 const text='**2. Stream + async* + yield：随时间到达的事件序列**\n**关键字 `async*` 与 `yield`**\n__Python __init_ 与变量名__'
 const parts=markdownParts(text)
 const bold=parts.filter(p=>p.kind==='bold')
 assert.equal(text.slice(bold[0].start,bold[0].end),'2. Stream + async* + yield：随时间到达的事件序列')
 assert.equal(text.slice(bold[1].start,bold[1].end),'关键字 `async*` 与 `yield`')
 assert.deepEqual(bold[1].children.filter(p=>p.kind==='code').map(p=>text.slice(p.start,p.end)),['async*','yield'])
 assert.equal(bold[0].rawStart,0)
 assert.equal(text.slice(bold[0].rawStart,bold[0].rawEnd),'**2. Stream + async* + yield：随时间到达的事件序列**')
})
test('numbered list can combine bold and inline code delimiters independently',()=>{
 const raw='1. **`return`**\n2. **`yield`（在生成器中）**'
 const items=markdownParts(raw)
 for(const [i,word] of ['return','yield'].entries()){
  const list=items[i], strong=list.children[0], code=strong.children[0]
  assert.equal(list.kind,'list');assert.equal(strong.kind,'bold');assert.equal(code.kind,'code')
  assert.equal(raw.slice(code.start,code.end),word)
 }
})

test('display layout splits explicit paragraphs without changing source ranges',()=>{
 const raw='第一段有 **重点**。\n\n第二段继续。'
 const parts=markdownParts(raw)
 const layout=layoutMarkdownParts(raw,parts)
 assert.deepEqual(layout.map(p=>p.kind),['paragraph','separator','paragraph'])
 const first=layout[0],second=layout[2]
 assert.equal(first.children.map(p=>raw.slice(p.start,p.end)).join(''),'第一段有 重点。')
 assert.equal(raw.slice(layout[1].start,layout[1].end),'\n\n')
 assert.equal(second.children.map(p=>raw.slice(p.start,p.end)).join(''),'第二段继续。')
 assert.equal(first.children.map(p=>p.start).every((n,i,a)=>!i||n>=a[i-1]),true)
 assert.deepEqual(markdownParts(raw),parts)
})

test('long Chinese prose without paragraphs splits only at complete sentences',()=>{
 const sentence='这是一句用于检查长段落自然分段的中文说明。'
 const raw=sentence.repeat(20)
 assert.equal(needsProseLayout(raw),true)
 const layout=layoutMarkdownParts(raw,markdownParts(raw))
 const paragraphs=layout.filter(p=>p.kind==='paragraph')
 assert.ok(paragraphs.length>1)
 const pieces=paragraphs.map(p=>p.children.map(c=>raw.slice(c.start,c.end)).join(''))
 assert.ok(pieces.every(piece=>piece.endsWith('。')))
 assert.equal(pieces.join(''),raw)
 let cursor=0
 for(const p of paragraphs){
  assert.equal(p.start,cursor)
  assert.equal(p.end,p.children.at(-1).end)
  cursor=p.end
 }
 assert.equal(cursor,raw.length)
})

test('sentence layout keeps bold emphasis whole and closes each segment on sentence punctuation',()=>{
 const raw='开头说明。'+'**加粗关键句。**'.repeat(50)
 const layout=layoutMarkdownParts(raw,markdownParts(raw))
 const paragraphs=layout.filter(p=>p.kind==='paragraph')
 assert.ok(paragraphs.length>1)
 const strong=paragraphs.flatMap(p=>p.children).filter(p=>p.kind==='bold')
 assert.equal(strong.length,50)
 assert.ok(strong.every(p=>raw.slice(p.start,p.end)==='加粗关键句。'))
 assert.ok(paragraphs.slice(0,-1).every(p=>raw.slice(p.start,p.end).endsWith('。')))
 assert.equal(paragraphs.map(p=>p.children.map(c=>raw.slice(c.start,c.end)).join('')).join(''),raw.replaceAll('**',''))
})

test('formulas, tables and fenced code stay intact while surrounding prose is laid out',()=>{
 const prose='这是包含公式和表格的长段中文说明。'.repeat(18)
 const code='代码中的中文内容保持原样。\n'.repeat(18)
 const raw=prose+'\n\n公式 $2 * 3 * 4$ 与 \\(x_1 + x_2\\) 保持完整。\n\n| 项目 | 内容 |\n|---|---|\n| 说明 | 表格里的长中文内容保持在一格中。 |\n\n```txt\n'+code+'```'
 const parts=markdownParts(raw)
 const formulas=parts.filter(p=>p.kind==='formula')
 assert.deepEqual(formulas.map(p=>raw.slice(p.start,p.end)),['$2 * 3 * 4$','\\(x_1 + x_2\\)'])
 assert.equal(parts.some(p=>p.kind==='italic'),false)
 const layout=layoutMarkdownParts(raw,parts)
 assert.ok(layout.some(p=>p.kind==='paragraph'))
 for(const formula of formulas){
  assert.ok(layout.some(p=>p.kind==='paragraph'&&p.children.some(c=>c.start<=formula.start&&c.end>=formula.end)))
 }
 assert.ok(layout.some(p=>p.kind==='table'&&raw.slice(p.start,p.end).includes('表格里的长中文内容')))
 assert.ok(layout.some(p=>p.kind==='block'&&raw.slice(p.start,p.end)===code))
})

test('display math stays literal and assessment options are not prose-segmented',()=>{
 const math='$$\n\\frac{1}{2} + x^2\n$$'
 const parts=markdownParts(math)
 assert.equal(parts.length,1)
 assert.equal(parts[0].kind,'formula')
 assert.equal(parts[0].block,true)
 assert.equal(math.slice(parts[0].start,parts[0].end),math)
 const environment='如 \\begin{matrix}a * b * c\\end{matrix} 所示'
 const envParts=markdownParts(environment)
 const env=envParts.find(p=>p.kind==='formula')
 assert.equal(environment.slice(env.start,env.end),'\\begin{matrix}a * b * c\\end{matrix}')
 assert.equal(envParts.some(p=>p.kind==='italic'),false)

 const choices=Array.from({length:4},(_,i)=>`${'ABCD'[i]}. ${'这是一段很长的选项说明，用来确认不会被拆成多个段落。'.repeat(4)}`).join('\n')
 assert.equal(needsProseLayout(choices),false)
 const layout=layoutMarkdownParts(choices,markdownParts(choices))
 assert.equal(layout.length,1)
 assert.equal(layout[0].kind,'text')
 const stem='题干：'+'这是一段很长的题干描述，用于确认不会按句子拆开。'.repeat(8)
 assert.equal(needsProseLayout(stem),false)
})
