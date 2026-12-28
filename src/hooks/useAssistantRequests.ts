import type { AssistantState } from '../type/assistant.ts'
import { useRef, useLayoutEffect, useState } from 'react'

// Keep requests alive across page changes, without saving transient state in backups.
export function useAssistantRequests(assistant?: AssistantState) {
  const latest = useRef(assistant)
  useLayoutEffect(() => { latest.current = assistant }, [assistant])
  const [pending, setPending] = useState<Record<string, 'busy' | { error: string }>>({})
  const claimed=useRef(new Set<string>())
  function finish(id: string, error?: string) {
    claimed.current.delete(id)
    setPending((previous) => {
      const next = { ...previous }
      if (error) next[id] = { error }
      else delete next[id]
      return next
    })
  }
  return {
    latest,
    pending,
    start: (id: string) => {
      if(claimed.current.has(id))return false
      claimed.current.add(id)
      setPending(previous=>({...previous,[id]:'busy'}))
      return true
    },
    finish,
  }
}
