import {test} from 'node:test'
import assert from 'node:assert/strict'
const calls=[]
let response={status:200,body:'我的备份.json'}
globalThis.ExamPass={send(message){
  const request=JSON.parse(message)
  calls.push(request)
  queueMicrotask(()=>globalThis.examReply(request.id,response.status,response.body))
}}
const {backupFileName,saveBackupFile}=await import('../src/core/backup.ts')
test('native backup passes exact JSON to the local save dialog and waits for its acknowledgement',async()=>{
  const json=JSON.stringify({app:'ExamPass',data:{banks:[{name:'课程'}]}})
  const filename=backupFileName(new Date(2026,11,24,19,5,2))
  assert.equal(filename,'ExamPass-backup-20261224-190502.json')
  const result=await saveBackupFile(json,filename)
  assert.deepEqual(result,{status:'saved',fileName:'我的备份.json'})
  assert.deepEqual({...calls.at(-1),id:0},{id:0,action:'export_backup',fileName:filename,value:json})
  assert.ok(!calls.at(-1).url)
})
test('native cancel and failed writes never show as successful export',async()=>{
  response={status:499,body:''}
  assert.equal((await saveBackupFile('{}')).status,'cancelled')
  response={status:500,body:'无法保存'}
  await assert.rejects(()=>saveBackupFile('{}'),/无法保存/)
})
