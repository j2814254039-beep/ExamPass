import { useState, useRef } from 'react'
import { type MaterialFocus } from '../features/materials/MaterialsView.tsx'
import { DEFAULT_SESSION_CONFIG } from '../features/practice/session.ts'
import type { Data } from '../core/quiz.ts'
import type { AppData } from './useAppData.ts'
import type { Navigation, PageView } from './useNavigation.ts'

export function useTour(
  { demo, setDemo, resetDemo }: Pick<AppData, 'demo' | 'setDemo' | 'resetDemo'>,
  { view, matFocus, setView, setMatFocus, navigate, setSessionConfig }: Navigation,
  onReset: () => void,
) {
  const [step, setStep] = useState(0)
  const snapshots = useRef<Array<{ data: Data; view: PageView; focus: MaterialFocus | null }>>([])
  function resetTour(dismissed: boolean) {
    onReset()
    setStep(0)
    resetDemo(dismissed)
    snapshots.current = []
    setSessionConfig(DEFAULT_SESSION_CONFIG)
    navigate('首页')
  }
  function replayIntro() {
    resetTour(false)
  }
  function tourMove(delta: number) {
    if (delta < 0) {
      const prev = snapshots.current.pop()
      if (!prev) return
      setDemo(prev.data)
      setView(prev.view)
      setMatFocus(prev.focus)
    } else {
      snapshots.current.push({ data: demo, view, focus: matFocus })
      if (step === 10) navigate('资料库')
      if (step === 11) navigate('设置')
      if (step === 13) navigate('导入资料')
    }
    setStep(step + delta)
  }

  return { step, resetTour, tourMove, replayIntro }
}
