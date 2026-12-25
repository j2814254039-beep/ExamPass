import { useLayoutEffect, useRef } from 'react'

// Keep elapsed time per question across detours into materials and the usage ledger.
export function useQuestionTimer(runId: string | undefined, index: number, running: boolean) {
  const timer = useRef({ key: '', ms: 0, start: 0 })
  const elapsed = useRef(new Map<number, number>())
  useLayoutEffect(() => {
    elapsed.current.clear()
  }, [runId])
  useLayoutEffect(() => {
    const key = runId + '-' + index
    if (timer.current.key !== key) timer.current = { key, ms: elapsed.current.get(index) ?? 0, start: 0 }
    if (!running || !runId) return
    const t = timer.current
    const stop = () => {
      if (t.start) t.ms += performance.now() - t.start
      t.start = 0
    }
    const tick = () => {
      stop()
      if (!document.hidden) t.start = performance.now()
    }
    tick()
    document.addEventListener('visibilitychange', tick)
    return () => {
      stop()
      elapsed.current.set(index, t.ms)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [index, runId, running])

  return {
    read() {
      const t = timer.current
      return Math.round(t.ms + (t.start ? performance.now() - t.start : 0))
    },
    reset() {
      timer.current.ms = 0
      elapsed.current.delete(index)
    },
  }
}
