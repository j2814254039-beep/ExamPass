import type { Diagnostic } from '../../type/api.ts'
import { useState, useEffect } from 'react'
import { readDiagnostics, clearDiagnostics } from '../../features/ai/diagnostics.ts'
import { copyText } from '../common/CopyText.tsx'
import { saveBackupFile, backupFileName } from '../../core/backup.ts'
import { ShieldCheck, RefreshCw, Copy, Download, Trash2 } from 'lucide-react'
import { limitLabel } from '../../features/ai/replyLimit.ts'

const outcomeLabel: Record<Diagnostic['outcome'], string> = {
  success: '成功',
  partial: '部分成功',
  error: '失败',
}

function formatTime(at: number) {
  const date = new Date(at)
  return Number.isNaN(date.getTime()) ? '时间未知' : date.toLocaleString('zh-CN', { hour12: false })
}

function dateTimeValue(at: number) {
  const date = new Date(at)
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString()
}

function formatAll(items: Diagnostic[]) {
  return JSON.stringify(items, null, 2)
}

export function DiagnosticsPanel() {
  const [items, setItems] = useState<Diagnostic[]>(() => readDiagnostics())
  const [notice, setNotice] = useState('')
  const [confirmClear, setConfirmClear] = useState(false)

  function refresh() {
    setItems(readDiagnostics())
  }

  useEffect(() => {
    const onFocus = () => refresh()
    const onStorage = () => refresh()
    const onVisible = () => {
      if (!document.hidden) refresh()
    }
    window.addEventListener('focus', onFocus)
    window.addEventListener('storage', onStorage)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.removeEventListener('focus', onFocus)
      window.removeEventListener('storage', onStorage)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [])

  async function copyAll() {
    const current = readDiagnostics()
    setItems(current)
    if (!current.length) {
      setNotice('暂无可复制的诊断记录')
      return
    }
    const ok = await copyText(formatAll(current))
    setNotice(ok ? `已复制全部 ${current.length} 条诊断记录` : '复制失败，请检查剪贴板权限')
  }

  async function copyOne(item: Diagnostic) {
    const ok = await copyText(JSON.stringify(item, null, 2))
    setNotice(ok ? `已复制诊断记录 ${item.id}` : '复制失败，请检查剪贴板权限')
  }

  async function exportAll() {
    const current = readDiagnostics()
    setItems(current)
    if (!current.length) {
      setNotice('暂无可导出的诊断记录')
      return
    }
    try {
      // 安装版复用已有原生保存通道，Android 会打开系统文件保存界面。
      const result = await saveBackupFile(formatAll(current),backupFileName().replace('-backup-', '-diagnostics-'))
      setNotice(
        result.status === 'saved'
          ? `已导出 ${current.length} 条诊断记录`
          : result.status === 'requested'
            ? `已开始下载 ${current.length} 条诊断记录`
            : '已取消导出',
      )
    } catch {
      setNotice('导出失败，请改用“复制全部”')
    }
  }

  function clearAll() {
    clearDiagnostics()
    setItems([])
    setConfirmClear(false)
    setNotice('本机诊断日志已清空')
  }

  return (
    <section className="card stack diagnostics-panel" aria-labelledby="ai-diagnostics-title">
      <div className="between diagnostics-heading">
        <div className="diagnostics-heading-copy">
          <h3 id="ai-diagnostics-title"><ShieldCheck size={17} aria-hidden="true" />本机 AI 诊断日志</h3>
          <small>最多保留最近 100 条。记录用途、模型、耗时、结果、字符数和 token 统计，不保存提示词、正文、密钥、URL、原始错误或请求体。</small>
        </div>
        <button type="button" className="link" onClick={() => { refresh(); setNotice('已刷新诊断记录') }}>
          <RefreshCw size={15} aria-hidden="true" />刷新
        </button>
      </div>

      <div className="row diagnostics-actions">
        <button type="button" className="outline" disabled={!items.length} onClick={() => void copyAll()}>
          <Copy size={16} aria-hidden="true" />复制全部
        </button>
        <button type="button" className="outline" disabled={!items.length} onClick={() => void exportAll()}>
          <Download size={16} aria-hidden="true" />导出 JSON
        </button>
        {confirmClear ? (
          <>
            <button type="button" className="outline" onClick={() => setConfirmClear(false)}>取消</button>
            <button type="button" className="danger" onClick={clearAll}><Trash2 size={16} aria-hidden="true" />确认清空</button>
          </>
        ) : (
          <button type="button" className="outline diagnostics-clear" disabled={!items.length} onClick={() => setConfirmClear(true)}>
            <Trash2 size={16} aria-hidden="true" />清空日志
          </button>
        )}
      </div>

      <p className="diagnostics-status" role="status" aria-live="polite">{notice || `当前共 ${items.length} 条本机记录`}</p>

      {items.length ? (
        <ol className="diagnostics-list" aria-label="AI 诊断记录">
          {items.map(item => (
            <li key={item.id} className="diagnostics-item">
              <div className="diagnostics-item-head">
                <span className="diagnostics-outcome" data-outcome={item.outcome}>{outcomeLabel[item.outcome]}</span>
                <strong className="diagnostics-purpose">{item.purpose || '未命名任务'} · {item.id}</strong>
                <time dateTime={dateTimeValue(item.at)}>{formatTime(item.at)}</time>
                <button type="button" className="link diagnostics-copy" onClick={() => void copyOne(item)}>
                  <Copy size={14} aria-hidden="true" />复制此条
                </button>
              </div>
              <p className="diagnostics-reason">{item.reason || '未提供原因'}</p>
              <div className="diagnostics-facts">
                <span>{item.model || '未知模型'}</span>
                <span>{item.durationMs} ms</span>
                <span>输入 {item.inputChars} 字</span>
                <span>输出 {item.outputChars} 字</span>
                {item.status !== undefined && <span>HTTP {item.status}</span>}
              </div>
              <details className="diagnostics-more">
                <summary>查看完整指标</summary>
                <dl className="diagnostics-detail">
                  <div><dt>记录 ID</dt><dd>{item.id}</dd></div>
                  {item.personaSource && <div><dt>实际发送的人设</dt><dd>{item.personaSource === 'theme' ? '主题预设' : item.personaSource === 'custom' ? '用户自定义' : '未附带'}</dd></div>}
                  <div><dt>回复上限</dt><dd>{limitLabel(item.maxTokens)}</dd></div>
                  {item.finishReason && <div><dt>结束原因</dt><dd>{item.finishReason}</dd></div>}
                  {item.promptTokens !== undefined && <div><dt>输入 token</dt><dd>{item.promptTokens}</dd></div>}
                  {item.completionTokens !== undefined && <div><dt>输出 token</dt><dd>{item.completionTokens}</dd></div>}
                  {item.contextChars !== undefined && <div><dt>上下文字符</dt><dd>{item.contextChars}</dd></div>}
                  {item.sentContextChars !== undefined && <div><dt>已发送上下文字符</dt><dd>{item.sentContextChars}</dd></div>}
                </dl>
              </details>
            </li>
          ))}
        </ol>
      ) : (
        <p className="diagnostics-empty">暂无本机 AI 诊断记录。发生 AI 请求后会在这里显示脱敏摘要。</p>
      )}
    </section>
  )
}
