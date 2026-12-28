import test from 'node:test'
import assert from 'node:assert/strict'
import {messagePayload,validChatImages} from '../src/features/ai/chatImages.ts'
import { chatWithAssistant } from '../src/api/assistant.ts'
import { ask, studyContextAsk } from '../src/api/study.ts'
import { saveKey, setAiConfig } from '../src/api/config.ts'
import {initialData} from '../src/features/banks/example.ts'
const pic=n=>({name:n+'.jpg',dataUrl:'data:image/jpeg;base64,'+n,width:20,height:20})
test('only recent raster attachments enter the model payload; legacy text messages remain unchanged',()=>{
 const messages=[{role:'user',content:'old',images:[pic('AAAA'),pic('BBBB')]},{role:'assistant',content:'reply'},{role:'user',content:'new',images:[pic('CCCC'),pic('DDDD'),pic('EEEE')]}]
 const converted=messagePayload(messages)
 assert.match(converted[0].content,/较早的图片未随本次请求发送/)
 assert.equal(converted[1].content,'reply')
 assert.equal(converted[2].content.filter(c=>c.type==='image_url').length,3)
 assert.equal(validChatImages([{...pic('AAAA'),dataUrl:'https://untrusted.invalid/a.jpg'},{...pic('AAAA'),dataUrl:'data:image/svg+xml;base64,AAAA'}]).length,0)
 assert.deepEqual(messagePayload([{role:'user',content:'text'}]),[{role:'user',content:'text'}])
})
test('tutor, assistant and materials send image blocks and keep text-only DeepSeek Pro from making paid vision calls',async t=>{
 setAiConfig({model:'deepseek-flash'})
 await saveKey('mock-key')
 t.after(async()=>{await saveKey('');setAiConfig()})
 const calls=[]
 t.mock.method(globalThis,'fetch',async(_,init)=>{calls.push(JSON.parse(init.body));return Response.json({choices:[{finish_reason:'stop',message:{content:'解析'} }],usage:{prompt_tokens:10,completion_tokens:3}})})
 const data=initialData(),bank=data.banks[0],image=pic('AAAA')
 const question='核对图片过程'
 const session={id:'test',title:'test',messages:[],updatedAt:0}
 await ask(data,bank.questions[0],bank.pages,[{role:'user',content:question,images:[image]}],false,[])
 await chatWithAssistant(data,session,question,undefined,undefined,[image])
 await studyContextAsk('背景',question,'资料问答',undefined,undefined,{images:[image]})
 assert.equal(calls.length,3)
 for(const body of calls){const parts=body.messages.at(-1).content;assert.equal(parts[0].type,'text');assert.equal(parts[1].image_url.url,image.dataUrl)}
 setAiConfig({model:'deepseek-v4-pro'})
 await assert.rejects(chatWithAssistant(data,session,question,undefined,undefined,[image]),/不支持图片/)
 assert.equal(calls.length,3)
})
