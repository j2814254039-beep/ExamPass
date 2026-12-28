import { useAiRequest } from '../../hooks/useAiRequest.ts'
import type { ImportReadResult } from '../../type/import.ts'
import { useState, useEffect } from 'react'
import { CheckCircle2 } from 'lucide-react'

export function ImportReadToast() {
  const { state } = useAiRequest<ImportReadResult>('import-read')
  const toast = state.value?.toast
  const [expired, setExpired] = useState(0)
  useEffect(() => {
    if (!toast || state.busy || state.error) return
    const delay = toast.expiresAt - Date.now()
    if (delay <= 0) return
    const timeout = setTimeout(() => setExpired(toast.expiresAt), delay)
    return () => clearTimeout(timeout)
  }, [toast, state.busy, state.error])
  if (!toast || state.busy || state.error || toast.expiresAt <= Date.now() || toast.expiresAt === expired)
    return null
  return (
    <div className="import-read-toast" role="status" aria-live="polite">
      <CheckCircle2 size={24} aria-hidden="true" />
      <div>
        <strong>{toast.title}</strong>
        <small>{toast.detail}</small>
      </div>
    </div>
  )
}
