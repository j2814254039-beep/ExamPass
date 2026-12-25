import { useState } from 'react'
import { Check, Copy } from 'lucide-react'

export async function copyText(text: string) {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text)
      return true
    } catch {}
  }
  const selection = document.getSelection(),
    ranges: Range[] = []
  if (selection)
    for (let i = 0; i < selection.rangeCount; i++) ranges.push(selection.getRangeAt(i).cloneRange())
  const active = document.activeElement as HTMLElement | null
  const field = document.createElement('textarea')
  field.value = text
  field.readOnly = true
  field.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0'
  document.body.appendChild(field)
  try {
    field.focus({ preventScroll: true })
    field.select()
    return document.execCommand('copy')
  } catch {
    return false
  } finally {
    field.remove()
    active?.focus({ preventScroll: true })
    if (selection) {
      selection.removeAllRanges()
      for (const range of ranges) selection.addRange(range)
    }
  }
}

export function CopyButton({
  text,
  label = '复制',
  className = 'copy-action',
}: {
  text: string
  label?: string
  className?: string
}) {
  const [status, setStatus] = useState<'idle' | 'done' | 'failed'>('idle')
  return (
    <button
      type="button"
      className={'link ' + className}
      aria-label={label}
      onClick={async () => setStatus((await copyText(text)) ? 'done' : 'failed')}
    >
      {status === 'done' ? <Check size={14} /> : <Copy size={14} />}
      <span>{status === 'done' ? '已复制' : status === 'failed' ? '复制失败' : label}</span>
    </button>
  )
}
