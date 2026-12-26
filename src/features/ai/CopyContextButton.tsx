import { useEffect, useRef, useState } from 'react'
import { Check, ClipboardCopy } from 'lucide-react'
import { copyText } from '../../shared/CopyText.tsx'

// Build only on a deliberate click, including on devices without an AI key.
export function CopyContextButton({ build, disabled = false }: { build: () => string; disabled?: boolean }) {
  const [copied, setCopied] = useState(false)
  const [manual, setManual] = useState('')
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])
  async function copy() {
    const text = build().trim()
    if (!text) return
    const ok = await copyText(text)
    setCopied(ok)
    setManual(ok ? '' : text)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setCopied(false), 2000)
  }
  return (
    <>
      <button
        type="button"
        className="link copy-context"
        aria-label="复制上下文"
        title="复制当前问题与相关内容，可粘贴给其他 AI"
        disabled={disabled}
        onClick={copy}
      >
        {copied ? <Check size={15} /> : <ClipboardCopy size={15} />}
        <span aria-live="polite">{copied ? '已复制' : '复制上下文'}</span>
      </button>
      {manual && (
        <label className="field">
          请长按复制以下内容
          <textarea readOnly value={manual} onFocus={(e) => e.target.select()} />
        </label>
      )}
    </>
  )
}
