import { device, native } from './device.ts'

export type BackupSaveResult = { status:'saved'|'requested'|'cancelled'; fileName:string }

export function backupFileName(now=new Date()) {
  const date=[now.getFullYear(),now.getMonth()+1,now.getDate()].map((n,i)=>String(n).padStart(i===0?4:2,'0')).join('')
  const time=[now.getHours(),now.getMinutes(),now.getSeconds()].map(n=>String(n).padStart(2,'0')).join('')
  return 'ExamPass-backup-'+date+'-'+time+'.json'
}

/** Installed WebViews block blob downloads deliberately. Use the native
 * file chooser, and wait for a successful write, rather than claiming success
 * merely because an anchor was clicked. Browser previews still use downloads. */
export async function saveBackupFile(json:string,fileName=backupFileName()):Promise<BackupSaveResult> {
  if(native) {
    if(new TextEncoder().encode(json).byteLength>32*1024*1024) throw Error('备份超过 32 MB 安装版单次导出上限，请使用较小的题库备份或联系开发者。')
    const result=await device('export_backup',json,'','',fileName)
    if(result.status===499) return {status:'cancelled',fileName}
    if(result.status!==200) throw Error(result.body||'系统未能保存数据备份，请检查保存位置后重试。')
    return {status:'saved',fileName:result.body||fileName}
  }
  const blob=new Blob([json],{type:'application/json;charset=utf-8'})
  const url=URL.createObjectURL(blob)
  const a=document.createElement('a')
  a.href=url
  a.download=fileName
  document.body.appendChild(a)
  try {a.click()} finally {a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000)}
  return {status:'requested',fileName}
}
