import { initialData } from '../features/banks/example.ts'
import { DEFAULT_SESSION_CONFIG } from '../features/practice/session.ts'
import type { AppProps } from '../type/app.ts'
import { useState, useLayoutEffect, useEffect } from 'react'
import { bindMemoryRuntime } from '../features/ai/memoryRuntime.ts'
import { storeOf, organizationDue } from '../features/ai/globalMemory.ts'
import { runAiRequest } from '../features/ai/requestState.ts'
import { organizeGlobalMemory } from '../api/memory.ts'
import { onUsage, updateUsage } from '../features/usage/usage.ts'
import { loadAllFontBinaries } from '../core/storage.ts'
import { registerCustomFont } from '../features/reading/appearance.ts'
import { setActiveKeySlot, setAiConfig, hasKey } from '../api/config.ts'
import type { Data } from '../type/data.ts'
import type { Bank } from '../type/quiz.ts'

function sample() {
  const demo = initialData()
  demo.banks[0].questions = demo.banks[0].questions.slice(0, 1)
  demo.banks[0].practice = { ...DEFAULT_SESSION_CONFIG, count: 1 }
  return demo
}

// Keep the guided example separate from the durable study data.
export function useAppData({ data: initial, save }: AppProps) {
  const [stored, setStored] = useState(initial)
  const guiding = !stored.introDismissed
  const [demo, setDemo] = useState(sample)
  const data = guiding ? { ...demo, theme: stored.theme, decorations: stored.decorations } : stored
  const setData = guiding ? setDemo : setStored
  const [storageError, setStorageError] = useState(!save)
  const [ready, setReady] = useState(false)
  useLayoutEffect(() => {
    bindMemoryRuntime(stored, (fn) => setStored((d) => ({ ...d, assistant: fn(d.assistant || {}) })))
  }, [stored])
  const globalMemory = storeOf(stored.assistant, stored.ai?.apiUrl)
  useEffect(() => {
    const check = () => {
      if (!guiding && ready && document.visibilityState === 'visible' && organizationDue(globalMemory))
        void runAiRequest('global-memory',async()=>{await organizeGlobalMemory();return '全局记忆自动整理完成。'})
    }
    check()
    const timer = setInterval(check, 60000)
    return () => clearInterval(timer)
  }, [globalMemory, guiding, ready])

  useEffect(
    () =>
      onUsage((item) => {
        setStored((d) => ({ ...d, usage: updateUsage(d.usage ?? [], item) }))
      }),
    [],
  )
  useEffect(() => {
    loadAllFontBinaries()
      .then((fonts) => Promise.all(fonts.map((f) => registerCustomFont(f.id, f.data).catch(() => {}))))
      .catch(() => {})
  }, [])
  const activeSlot = data.assistant?.activeProfileId || 'default'
  useLayoutEffect(() => {
    setActiveKeySlot(activeSlot)
    setAiConfig(data.ai)
  }, [data.ai, activeSlot])
  useEffect(() => {
    let current = true
    setReady(false)
    hasKey(activeSlot)
      .then((ok) => {
        if (current) setReady(ok)
      })
      .catch(() => {})
    return () => {
      current = false
    }
  }, [activeSlot])
  useLayoutEffect(() => {
    if (stored !== initial) save?.(stored).catch(() => setStorageError(true))
  }, [stored])
  const keys = { ready, onKey: setReady, apiUrl: data.ai?.apiUrl }
  const bank = data.banks.find((b) => b.id === data.active) || data.banks.at(0)
  function update(patch: Partial<Data>) {
    setData((d) => ({ ...d, ...patch }))
  }
  function edit(fn: (b: Bank) => Partial<Bank>, id = bank?.id) {
    setData((d) => ({ ...d, banks: d.banks.map((b) => (b.id === id ? { ...b, ...fn(b) } : b)) }))
  }

  function resetDemo(dismissed: boolean) {
    setDemo(sample())
    setStored((d) => ({ ...d, introDismissed: dismissed, introPage: undefined }))
  }
  return {
    data,
    setData,
    bank,
    edit,
    update,
    keys,
    activeSlot,
    storageError,
    guiding,
    resetDemo,
    demo,
    setDemo,
    stored,
    setStored,
  }
}
