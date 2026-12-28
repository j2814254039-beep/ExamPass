import type { KeyProps } from '../type/settings.ts'
import type { Data } from '../type/data.ts'
import type { AssistantState } from '../type/assistant.ts'
import type { useUpdates } from '../hooks/useUpdates.ts'
import { useRef } from 'react'
import { ArrowLeft, Wallet } from 'lucide-react'
import { ApiGuide } from '../components/settings/ApiGuide.tsx'
import { money } from '../features/usage/usage.ts'
import { UpdateSettings } from '../components/updates/UpdateNotice.tsx'
import { Settings } from '../components/settings/Settings.tsx'
import { DiagnosticsPanel } from '../components/settings/DiagnosticsPanel.tsx'

export function SettingsView({
  guiding,
  backLabel,
  returnToStudy,
  keys,
  data,
  update,
  onUpdateAssistant,
  openLedger,
  replayIntro,
  updates,
  continueGuide,
}: {
  guiding: boolean
  backLabel: string
  returnToStudy: () => void
  keys: KeyProps
  data: Data
  update: (patch: Partial<Data>) => void
  onUpdateAssistant: (patch: Partial<AssistantState>) => void
  openLedger: (filter?: string) => void
  replayIntro: () => void
  updates: ReturnType<typeof useUpdates>
  continueGuide?: () => void
}) {
  const activeSlot = data.assistant?.activeProfileId || 'default'
  const usage = data.usage ?? []
  const showGuide = useRef<() => void>(null)

  function fillApiKey() {
    const el = document.getElementById('secret')
    el?.focus({ preventScroll: true })
    el?.scrollIntoView({ block: 'center' })
  }

  return (
    <div className={guiding ? 'page-view guided-settings' : 'page-view'}>
      <div className="page-head between">
        <div className="row">
          <button className="outline" onClick={returnToStudy}>
            <ArrowLeft />
            {backLabel}
          </button>
          <div>
            <h1 data-pose="hint">设置与偏好</h1>
            <p className="muted">管理 DeepSeek API Key、AI 讲解风格与本地学习备忘</p>
          </div>
        </div>
      </div>
      <ApiGuide
        key={(guiding ? 'guided' : 'normal') + activeSlot}
        apiUrl={keys.apiUrl}
        startOpen={false}
        showGuide={showGuide}
      >
        <button className="outline billing-shortcut" onClick={() => openLedger()}>
          <Wallet />
          AI 消费明细 · {money(usage)}
        </button>
        {!guiding && (
          <button className="link" onClick={fillApiKey}>
            填写 API Key
          </button>
        )}
        {!guiding && (
          <button className="link" onClick={replayIntro}>
            重看新手引导
          </button>
        )}
      </ApiGuide>
      <UpdateSettings updates={updates} />
      <Settings
        keys={keys}
        data={data}
        update={update}
        onUpdateAssistant={onUpdateAssistant}
        continueGuide={guiding ? continueGuide : undefined}
      />
      <DiagnosticsPanel />
    </div>
  )
}
