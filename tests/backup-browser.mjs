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
  console.log('PASS: browser actual JSON download; native local save acknowledgement, cancellation, failure')
}finally{await b.close()}
