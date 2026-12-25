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
