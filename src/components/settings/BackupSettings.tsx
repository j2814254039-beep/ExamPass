import type { Data } from '../../type/data.ts'
import { useState } from 'react'
import { native } from '../../api/device.ts'
import { saveBackupFile } from '../../core/backup.ts'
import { exportBackupJson, parseBackupJson } from '../../core/storage.ts'
import { message } from '../../shared/message.ts'
import { ShieldCheck, Download, Upload } from 'lucide-react'
import { Panel } from '../common/Panel.tsx'

export function BackupSettings({ data, update }: { data: Data; update: (patch: Partial<Data>) => void }) {
  const [backupMsg, setBackupMsg] = useState('')
  const [backupErr, setBackupErr] = useState('')
  const [backupBusy, setBackupBusy] = useState(false)
  const [pendingBackup, setPendingBackup] = useState<{ fileName: string; data: Data } | null>(null)
  async function downloadBackup() {
    if (backupBusy) return
    setBackupErr('')
    setBackupMsg(native ? '请选择系统保存位置…' : '正在准备数据备份…')
    setBackupBusy(true)
    try {
      const result = await saveBackupFile(exportBackupJson(data))
      if (result.status === 'cancelled') setBackupMsg('已取消导出，数据未修改。')
      else if (result.status === 'saved')
        setBackupMsg(`已保存 ${result.fileName}（${data.banks.length} 个题库，不含 API Key）`)
      else setBackupMsg(`已发起下载 ${result.fileName}，请到浏览器下载列表查看（不含 API Key）。`)
    } catch (e) {
      setBackupMsg('')
      setBackupErr(message(e))
    } finally {
      setBackupBusy(false)
    }
  }

  async function importBackup(file?: File) {
    if (!file) return
    setBackupMsg('')
    setBackupErr('')
    setPendingBackup(null)
    try {
      const migrated = parseBackupJson(await file.text())
      setPendingBackup({ fileName: file.name, data: migrated })
    } catch (e) {
      setBackupErr(message(e))
    }
  }
  function confirmBackup() {
    if (!pendingBackup) return
    const migrated = pendingBackup.data
    const questionCount = migrated.banks.reduce((sum, bank) => sum + bank.questions.length, 0)
    update(migrated)
    setPendingBackup(null)
    setBackupMsg(
      `迁移成功：已恢复 ${migrated.banks.length} 个题库（${questionCount} 道题）、${migrated.materials?.length || 0} 份资料及相应设置`,
    )
  }
  function cancelBackup() {
    setPendingBackup(null)
    setBackupMsg('已取消恢复，当前数据未修改。')
  }
  return (
    <>
      <section className="card stack">
        <h3>
          <ShieldCheck />
          数据备份与版本迁移
        </h3>
        <small>
          同路径覆盖更新会自动升级数据结构并保留全部题库与笔记；若更换安装包路径、换设备或重装应用，可先导出备份再导入迁移。备份包含题库、学习进度、笔记、资料与设置，不含
          API Key 和自定义字体文件；换设备后自定义字体需要重新导入。安装版使用系统文件保存位置选择。
        </small>
        <div className="row">
          <button type="button" className="outline" disabled={backupBusy} onClick={downloadBackup}>
            <Download size={15} />
            {backupBusy ? '等待保存…' : '导出全部数据备份'}
          </button>
          <label className="outline picker-btn">
            <Upload size={15} />
            导入备份并迁移
            <input
              type="file"
              aria-label="导入数据备份"
              accept=".json,application/json"
              onChange={(e) => {
                importBackup(e.target.files?.[0])
                e.target.value = ''
              }}
            />
          </label>
        </div>
        {backupMsg && (
          <p className="good" role="status">
            {backupMsg}
          </p>
        )}
        {backupErr && <p role="alert">{backupErr}</p>}
      </section>
      {pendingBackup && (
        <Panel title="确认恢复备份" close={cancelBackup}>
          <div className="stack">
            <p>即将从「{pendingBackup.fileName}」恢复备份。</p>
            <p>
              <strong>恢复会覆盖当前本机的学习数据与相关设置，当前内容不会与备份合并。</strong>
            </p>
            <div className="soft-note stack">
              <span>
                备份内容：{pendingBackup.data.banks.length} 个题库（
                {pendingBackup.data.banks.reduce((sum, bank) => sum + bank.questions.length, 0)} 道题）、
                {pendingBackup.data.materials?.length || 0} 份资料
              </span>
              <span>
                当前本机：{data.banks.length} 个题库（
                {data.banks.reduce((sum, bank) => sum + bank.questions.length, 0)} 道题）、
                {data.materials?.length || 0} 份资料
              </span>
            </div>
            <small>
              恢复会替换题库、作答记录、错题与收藏、笔记、资料库、用量记录、AI 对话与记忆及相关设置。API Key
              不包含在备份中；自定义字体文件不在备份范围，换设备后需要重新导入。
            </small>
            <div className="row">
              <button type="button" className="outline" onClick={cancelBackup}>
                取消
              </button>
              <button type="button" className="solid" onClick={confirmBackup}>
                确认恢复
              </button>
            </div>
          </div>
        </Panel>
      )}
    </>
  )
}
