import {chromium} from 'playwright-core'
import { newOfflinePage } from './browser-helper.mjs'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'

const b=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/google-chrome',headless:true,chromiumSandbox:true})
const url=pathToFileURL('dist/ExamPass.html').href
try{
  async function openSettings(page){
    page.setDefaultTimeout(Number(process.env.UI_TIMEOUT_MS||8000))
    await page.goto(url)
    await page.getByRole('button',{name:'跳过引导',exact:true}).click()
    await page.getByRole('button',{name:'打开设置',exact:true}).click()
  }
  const web=await newOfflinePage(b,{viewport:{width:390,height:850},acceptDownloads:true})
  await openSettings(web)
  const [download]=await Promise.all([web.waitForEvent('download'),web.getByRole('button',{name:'导出全部数据备份'}).click()])
  assert.match(download.suggestedFilename(),/^ExamPass-backup-\d{8}-\d{6}\.json$/)
  const json=JSON.parse(await readFile(await download.path(),'utf8'))
  assert.equal(json.app,'ExamPass')
  assert.ok(json.data.banks.length)
  await web.getByText(/已发起下载/).waitFor()
  await web.close()

  const page=await newOfflinePage(b,{viewport:{width:390,height:850}})
  await page.addInitScript(()=>{
    window.backupCalls=[]
    window.backupStatus=200
    window.ExamPass={send(raw){
      const m=JSON.parse(raw)
      if(m.action==='export_backup'){
        window.backupCalls.push(m)
        setTimeout(()=>window.examReply(m.id,window.backupStatus,window.backupStatus===200?m.fileName:window.backupStatus===499?'':'保存失败'),150)
      } else queueMicrotask(()=>window.examReply(m.id,200,m.action==='has'?'false':''))
    }}
  })
  await openSettings(page)
  await page.getByRole('button',{name:'导出全部数据备份'}).click()
  await page.getByText(/已保存 ExamPass-backup-/).waitFor()
  const calls=await page.evaluate(()=>window.backupCalls)
  assert.equal(calls.length,1)
  assert.equal(JSON.parse(calls[0].value).app,'ExamPass')
  assert.ok(JSON.parse(calls[0].value).data.banks.length)
  await page.evaluate(()=>window.backupStatus=499)
  await page.getByRole('button',{name:'导出全部数据备份'}).click()
  await page.getByText('已取消导出，数据未修改。').waitFor()
  await page.evaluate(()=>window.backupStatus=500)
  await page.getByRole('button',{name:'导出全部数据备份'}).click()
  await page.getByRole('alert').filter({hasText:'保存失败'}).waitFor()

  const input=page.getByLabel('导入数据备份')
  const dialog=page.getByRole('dialog',{name:'确认恢复备份'})
  await input.setInputFiles({name:'empty.json',mimeType:'application/json',buffer:Buffer.from('{"banks":[]}')})
  await page.getByRole('alert').filter({hasText:'这不是本应用导出的备份文件'}).waitFor()
  assert.equal(await dialog.count(),0)

  const backup=structuredClone(json)
  const source=backup.data.banks[0]
  backup.data.banks=[{...source,name:'迁移校验题库',questions:source.questions.slice(0,2)}]
  backup.data.active=backup.data.banks[0].id
  const file={name:'ExamPass-backup-test.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(backup))}
  await input.setInputFiles(file)
  await dialog.waitFor()
  const impact=await dialog.innerText()
  assert.match(impact,/恢复会覆盖当前本机的学习数据/)
  assert.match(impact,/1 个题库（2 道题）/)
  assert.match(impact,/自定义字体文件不在备份范围/)
  await dialog.getByRole('button',{name:'取消',exact:true}).click()
  await page.getByText('已取消恢复，当前数据未修改。').waitFor()
  assert.equal(await dialog.count(),0)
  const unchanged=await page.evaluate(async()=>{
    const db=await new Promise(resolve=>{const r=indexedDB.open('exampass');r.onsuccess=()=>resolve(r.result)})
    const state=await new Promise(resolve=>{const r=db.transaction('study').objectStore('study').get('state');r.onsuccess=()=>resolve(r.result)})
    db.close();return state?.banks?.[0]?.name||''
  })
  assert.notEqual(unchanged,'迁移校验题库')

  await input.setInputFiles(file)
  await dialog.waitFor()
  await dialog.getByRole('button',{name:'确认恢复',exact:true}).click()
  await page.getByText('迁移成功：已恢复 1 个题库（2 道题）').waitFor()
  await page.waitForFunction(async()=>{
    const db=await new Promise(resolve=>{const r=indexedDB.open('exampass');r.onsuccess=()=>resolve(r.result)})
    const state=await new Promise(resolve=>{const r=db.transaction('study').objectStore('study').get('state');r.onsuccess=()=>resolve(r.result)})
    db.close();return state?.banks?.[0]?.name==='迁移校验题库'&&state.banks[0].questions.length===2
  })
  console.log('PASS: browser actual JSON download; native local save acknowledgement, cancellation, failure; backup restore preview, cancel, rejection and confirm')
}finally{await b.close()}
