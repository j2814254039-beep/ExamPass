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
