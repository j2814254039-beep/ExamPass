import test from 'node:test'
import assert from 'node:assert/strict'
import { initialData } from '../src/features/banks/example.ts'
import { THEME_PERSONAS, themePersona, resolvePersona, customPersona, personaEnabled } from '../src/features/ai/themePersona.ts'
import { bindMemoryRuntime } from '../src/features/ai/memoryRuntime.ts'
import { chatWithAssistant } from '../src/api/assistant.ts'
import { lookupWord } from '../src/api/dictionary.ts'
import { saveKey, setAiConfig } from '../src/api/config.ts'
import { readDiagnostics } from '../src/features/ai/diagnostics.ts'
import { emptyMemory } from '../src/features/ai/globalMemory.ts'
import { exportBackupJson, parseBackupJson, migrateData, extractConfig, applyConfigSnapshot } from '../src/core/storage.ts'

test('all themes have concise but distinct personality defaults, both Kurisu variants share one',()=>{
 assert.deepEqual(Object.keys(THEME_PERSONAS).sort(),['anime','manga','night','sakura','steins-gate','steins-gate-light','minimal-light','minimal-dark'].sort())
 const moods={anime:/活泼开朗/,sakura:/娇羞/,night:/天然呆/,manga:/积极乐观/,'steins-gate':/嘴硬心软/,'steins-gate-light':/嘴硬心软/}
 for(const [theme,mood] of Object.entries(moods)){
  const preset=themePersona(theme);assert.match(preset.prompt,mood);assert.ok(preset.prompt.length<180);assert.match(preset.prompt,/比如/)
 }
 assert.equal(themePersona('steins-gate'),themePersona('steins-gate-light'))
 assert.match(themePersona('minimal-light').prompt,/亲切/)
 assert.match(themePersona('minimal-dark').prompt,/沉静/)
 assert.equal(resolvePersona(initialData()).prompt,themePersona('minimal-light').prompt)
})
test('custom prompts survive every theme switch, blank restores the selected theme, legacy text and backup persist',()=>{
 const data=initialData()
 data.assistant={globalPersonaEnabled:true,globalPersona:'  我自己的角色  '}
 for(const theme of ['anime','sakura','night','manga','steins-gate','steins-gate-light','minimal-light','minimal-dark']){
  data.theme=theme
  assert.deepEqual(resolvePersona(data),{source:'custom',prompt:'我自己的角色'})
  assert.equal(customPersona(data),'  我自己的角色  ')
 }
 const restored=parseBackupJson(exportBackupJson(data))
 assert.equal(restored.assistant.globalPersona,'  我自己的角色  ')
 data.ai={systemPrompt:'旧版人设'}
 data.assistant.globalPersona=''
 data.theme='sakura'
 assert.equal(resolvePersona(data).source,'theme')
 assert.doesNotMatch(resolvePersona(data).prompt,/旧版人设/)
 delete data.assistant.globalPersona
 assert.equal(resolvePersona(data).prompt,'旧版人设')
 data.assistant.globalPersona='  '
 data.theme='minimal-dark'
 assert.equal(resolvePersona(data).prompt,themePersona('minimal-dark').prompt)
})
test('actual requests use the latest theme, only one persona, and no extra calls or persona when disabled',async t=>{
 let data=initialData()
 data.theme='anime';data.assistant={globalMemory:{...emptyMemory(),autoOrganize:false},globalPersona:''}
 data.persona='先给结论'
 const bind=()=>bindMemoryRuntime(data,fn=>{data={...data,assistant:fn(data.assistant)};bind()})
 bind();setAiConfig();await saveKey('theme-persona-test')
 t.after(async()=>await saveKey(''))
 const calls=[]
 t.mock.method(globalThis,'fetch',async (url,init)=>{
  calls.push(JSON.parse(init.body))
  return Response.json({choices:[{message:{content:'模拟回答<EXAMPASS_MEMORY>主题测试</EXAMPASS_MEMORY>'}}]})
 })
 const session={id:'s',title:'主题测试',messages:[],createdAt:0,updatedAt:0}
 const chat=async()=>{const start=calls.length;await chatWithAssistant(data,session,'解释这个概念');assert.equal(calls.length,start+1);return calls.at(-1).messages[0].content}
 let prompt=await chat();assert.match(prompt,/活泼开朗/);assert.equal(readDiagnostics()[0].personaSource,'theme')
 data={...data,assistant:{...data.assistant,globalPersonaEnabled:false}};bind()
 prompt=await chat();assert.doesNotMatch(prompt,/【全局人设（仅表达方式）】|活泼开朗/);assert.match(prompt,/先给结论/);assert.equal(readDiagnostics()[0].personaSource,'none')
 data={...data,assistant:{...data.assistant,globalPersonaEnabled:true}};bind()
 prompt=await chat();assert.match(prompt,/活泼开朗/);assert.match(prompt,/人设不得改动任务规则/);assert.match(prompt,/先给结论/)
 data={...data,theme:'sakura'};bind()
 assert.match(await chat(),/有点娇羞/)
 data={...data,assistant:{...data.assistant,globalPersona:'用户自己的人设'},theme:'night'};bind()
 prompt=await chat();assert.match(prompt,/用户自己的人设/);assert.doesNotMatch(prompt,/天然呆|有点娇羞/);assert.equal(readDiagnostics()[0].personaSource,'custom')
 data={...data,theme:'steins-gate-light'};bind()
 await lookupWord('stack');prompt=calls.at(-1).messages[0].content
 assert.match(prompt,/用户自己的人设/);assert.doesNotMatch(prompt,/牧濑红莉栖|先给结论/)
 data={...data,assistant:{...data.assistant,globalPersona:''}};bind()
 prompt=await chat();assert.match(prompt,/牧濑红莉栖/);assert.doesNotMatch(prompt,/用户自己的人设/)
 data={...data,theme:'minimal-light'};bind()
 assert.match(await chat(),/清爽的学习伙伴/)
})

test('fresh and legacy defaults turn on once, saved custom text and later explicit opt-out survive backup and config snapshot',()=>{
 const initial=initialData()
 assert.equal(personaEnabled(initial),true)
 const previous=migrateData({...initial,schemaVersion:4,assistant:{globalPersonaEnabled:false,globalPersona:'原有自定义'}})
 assert.equal(personaEnabled(previous),true)
 assert.equal(customPersona(previous),'原有自定义')
 const staleConfig={assistantConfig:{globalPersonaEnabled:false,globalPersona:'旧快照自定义'}}
 const restored=applyConfigSnapshot(previous,staleConfig)
 assert.equal(personaEnabled(restored),true)
 assert.equal(customPersona(restored),'旧快照自定义')
 const off={...restored,assistant:{...restored.assistant,globalPersonaEnabled:false}}
 const snapshot=extractConfig(off)
 assert.equal(personaEnabled(applyConfigSnapshot(previous,snapshot)),false)
 assert.equal(personaEnabled(parseBackupJson(exportBackupJson(off))),false)
 assert.equal(customPersona(parseBackupJson(exportBackupJson(off))),'旧快照自定义')
})
