import type { AppProps } from '../type/app.ts'
import { useStudySelection } from '../hooks/useStudySelection.ts'
import { useAppData } from '../hooks/useAppData.ts'
import { useAssistantRequests } from '../hooks/useAssistantRequests.ts'
import { useUpdates } from '../hooks/useUpdates.ts'
import { useState, useEffect } from 'react'
import { useNavigation } from '../hooks/useNavigation.ts'
import type { MaterialDoc } from '../type/materials.ts'
import { organizeMaterial } from '../features/materials/standalone.ts'
import type { Page } from '../type/quiz.ts'
import { planMaterialImport, sourceId } from '../features/materials/catalog.ts'
import { useStudy } from '../hooks/useStudy.ts'
import { useTour } from '../hooks/useTour.ts'
import { useImportTasks } from '../hooks/useImportTasks.ts'
import { AnswerSheet } from '../components/practice/AnswerSheet.tsx'
import { ImportReadToast } from '../components/import/ImportReadToast.tsx'
import { TaskDock } from '../components/import/TaskDock.tsx'
import { accountOf } from '../features/usage/usage.ts'
import { originalPages } from '../features/import/batch.ts'
import { AppDialogs } from './AppDialogs.tsx'
import { AnnouncementDialog, UpdateNotice } from '../components/updates/UpdateNotice.tsx'
import { AppShell } from './AppShell.tsx'
import { QuickStart } from '../components/home/QuickStart.tsx'
import { StudyPages } from './StudyPages.tsx'
import { ImportView } from '../pages/ImportView.tsx'
import { ReviewView } from '../pages/ReviewView.tsx'
import { SettingsView } from '../pages/SettingsView.tsx'
import { MaterialsView } from '../pages/MaterialsView.tsx'
import { recordStudyAggregate } from '../api/memory.ts'
import { AssistantView } from '../pages/AssistantView.tsx'
import { createRoot } from 'react-dom/client'
import { restore } from '../core/storage.ts'
import { initialData } from '../features/banks/example.ts'

function App(props: AppProps) {
  useStudySelection()

  const app = useAppData(props)
  const { data, setData, bank, edit, update, keys, guiding, storageError } = app
  const { ready } = keys
  const assistantRequests = useAssistantRequests(data.assistant)
  const updates = useUpdates()
  const usage = data.usage ?? []
  const [busy, setBusy] = useState(false)

  const nav = useNavigation(bank, busy, update)
  const {
    view,
    setView,
    ledger,
    openLedger,
    closeLedger,
    modal,
    setModal,
    matFocus,
    setMatFocus,
    fromSource,
    returnFromSource,
    openBankSetup,
    backLabel,
    returnToStudy,
    navigate,
  } = nav
  const [openedMaterial, setOpenedMaterial] = useState<{id: string; fileKey?: string}>()
  function organize(doc: MaterialDoc) {
    void organizeMaterial(doc, notes => setData(d => ({
      ...d, materials: d.materials?.map(m => m.id === doc.id ? { ...m, notes } : m),
    })))
  }
  function importMaterial(name: string, pages: Page[], generate: boolean) {
    const plan = planMaterialImport(data.banks, data.materials || [], pages, generate)
    const doc = plan.existing ?? (plan.pages.length ? {
      id: crypto.randomUUID(), name, pages: plan.pages, addedAt: Date.now(), batchId: crypto.randomUUID(),
    } : undefined)
    if (doc && !plan.existing) setData(d => ({ ...d, materials: [doc, ...(d.materials || [])] }))
    if (doc) setOpenedMaterial({id: doc.id})
    else if (plan.duplicate) setOpenedMaterial({id: sourceId(plan.duplicate), fileKey: plan.duplicate.key})
    setMatFocus(null)
    navigate('资料库')
    if (generate && doc && !doc.notes?.length) organize(doc)
  }
  const study = useStudy(app, nav, busy, setBusy)
  const { practice, select, lookupSelection } = study
  const openUpdateLog = () => {
    navigate('设置')
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const log = document.querySelector<HTMLDetailsElement>('#update-log')
      if (!log) return
      log.open = true
      log.querySelector('summary')?.focus({ preventScroll: true })
      log.scrollIntoView({ block: 'start' })
    }))
  }
  const { step, tourMove, resetTour, replayIntro } = useTour(app, nav, study.resetStudy)
  const { tasks, reviewData, manager, saveBank, openTaskReview, saveTaskDirect } = useImportTasks(
    setData,
    () => {
      setView('首页')
      window.scrollTo(0, 0)
    },
    () => {
      setModal(null)
      setView('核对题目')
      window.scrollTo(0, 0)
    },
    practice.setError,
  )

  useEffect(() => {
    const win = window as Window & { examBack?: () => boolean }
    win.examBack = () => {
      if (guiding) {
        if (step) tourMove(-1)
        else resetTour(true)
        return true
      }
      if (updates.announcementVisible) {updates.dismissAnnouncement(false);return true}
      if (ledger !== null) {
        closeLedger()
        return true
      }
      if (modal) {
        if (!busy) {
          if (modal === '场次确认') study.cancelPendingSession()
          setModal(null)
        }
        return true
      }
      if (view === '资料库' && matFocus) {
        returnFromSource()
        return true
      }
      if (view === '练习' && bank) {
        openBankSetup(bank, bank.run?.section)
        return true
      }
      if (view === '题库管理' || view === '刷题设置') {
        if (!busy) setView('题库')
        return true
      }
      if (view !== '首页') {
        if (!busy) setView('首页')
        return true
      }
      return false
    }
    return () => {
      delete win.examBack
    }
  }, [view, modal, busy, ledger, matFocus, bank, guiding, step, updates.announcementVisible, updates.dismissAnnouncement])

  const sheet = bank && (
    <AnswerSheet bank={bank} practice={practice} onSetup={() => openBankSetup(bank, bank.run?.section)} />
  )
  const overlays = (
    <>
      <ImportReadToast />
      <TaskDock
        accounts={data.banks.map(accountOf)}
        usage={usage}
        tasks={
          ledger !== null
            ? []
            : view === '核对题目'
              ? tasks.filter((t) => t.id !== reviewData?.taskId)
              : tasks
        }
        onStop={(id) => manager.stop(id)}
        onRetry={(id) => manager.retry(id)}
        onRetryAnswers={id => manager.retryAnswers(id)}
        onRemove={(id) => manager.remove(id)}
        onReview={openTaskReview}
        onMaterial={task => {
          importMaterial(task.plan.merge ? task.file : task.name, originalPages(task.jobs), false)
          manager.remove(task.id)
        }}
        onSave={saveTaskDirect}
      />

      <AppDialogs app={app} nav={nav} study={study} sheet={sheet} />
      {!guiding&&updates.announcementVisible&&<AnnouncementDialog updates={updates} openLog={openUpdateLog}/>}
    </>
  )
  const focused = ledger === null && !!bank && practice.focus && view === '练习'
  return (
    <AppShell data={data} setData={setData} nav={nav} tasks={tasks} focused={focused} overlays={overlays}>
      {storageError && <p role="alert">设备存储不可用，当前更改可能无法保留。请检查可用空间与权限。</p>}

      {view === '首页' && <UpdateNotice updates={updates} openLog={openUpdateLog}/>}
      {guiding && <QuickStart step={step} move={tourMove} exit={() => resetTour(true)} />}

      <StudyPages app={app} nav={nav} study={study} replayIntro={replayIntro} sheet={sheet} />
      {view === '导入资料' && (
        <ImportView
          banks={data.banks}
          usage={usage}
          keys={keys}
          backLabel={backLabel}
          close={returnToStudy}
          add={(b, destination) => saveBank(b, undefined, destination)}
          tasks={tasks}
          onMaterial={importMaterial}
          onEnqueue={(task) => manager.enqueue(task)}
        />
      )}

      {view === '核对题目' && reviewData && (
        <ReviewView
          key={reviewData.taskId}
          initial={reviewData.bank}
          banks={data.banks}
          usage={usage}
          initialTarget={reviewData.destination}
          chooseTarget={reviewData.chooseTarget}
          notice={
            reviewData.destination && !data.banks.some((b) => accountOf(b) === reviewData.destination)
              ? '原题库已删除，保存时将新建题库。' + reviewData.notice
              : reviewData.notice
          }
          missedFiles={reviewData.missedFiles}
          retriedFiles={reviewData.retriedFiles}
          backLabel={backLabel}
          onBack={returnToStudy}
          onSave={(b, destination) => saveBank(b, reviewData.taskId, destination)}
        />
      )}

      {view === '设置' && (
        <SettingsView
          guiding={guiding}
          backLabel={backLabel}
          returnToStudy={returnToStudy}
          keys={keys}
          data={data}
          update={update}
          openLedger={openLedger}
          replayIntro={replayIntro}
          updates={updates}
          onUpdateAssistant={(patch) => setData((d) => ({ ...d, assistant: { ...d.assistant, ...patch } }))}
          continueGuide={guiding ? () => navigate('导入资料') : undefined}
        />
      )}
      {view === '资料库' && (
        <MaterialsView
          replyLimit={{
            value: data.ai?.materialReplyTokens,
            onChange: materialReplyTokens => setData(d => ({ ...d, ai: { ...d.ai, materialReplyTokens } })),
          }}
          banks={data.banks}
          usage={data.usage??[]}
          materials={data.materials || []}
          openedMaterial={openedMaterial}
          onOrganize={organize}
          focus={matFocus}
          backLabel={
            matFocus ? (fromSource.current.view === '练习' ? '返回当前题' : '返回上一页') : backLabel
          }
          keyReady={ready}
          onClearFocus={() => setMatFocus(null)}
          onReturnToQuestion={matFocus ? returnFromSource : returnToStudy}
          onAddMaterials={(docs) => {
            setData(d=>({...d,materials:[...docs,...(d.materials||[])]}))
            if(docs.length)void recordStudyAggregate('资料导入',`读入 ${docs.length} 份资料：${docs.slice(0,2).map(doc=>doc.name.split('/').pop()?.slice(0,48)).join('、')}${docs.length>2?' 等':''}。`,undefined,docs[0].id)
          }}
          onDeleteMaterial={(id) => update({ materials: (data.materials || []).filter((m) => m.id !== id) })}
          onSaveNotes={(bankId, updateNotes) =>
            edit((b) => ({ notes: updateNotes(b.notes) }), bankId)
          }
          onAnnotate={(owner, slot, items) => {
            if (owner.bankId)
              edit((b) => ({ annotations: { ...b.annotations, [slot]: items } }), owner.bankId)
            else
              setData((d) => ({
                ...d,
                materials: d.materials?.map((m) =>
                  m.id === owner.materialId ? { ...m, annotations: { ...m.annotations, [slot]: items } } : m,
                ),
              }))
          }}
          onOpenQuestion={(b, qi) => select(b, qi)}
          onOpenSettings={() => navigate('设置')}
          onLookup={lookupSelection}
        />
      )}
      {view === '助手' && (
        <AssistantView
          data={data}
          keys={keys}
          requests={assistantRequests}
          updateAssistant={(patch) =>
            setData((d) => {
              const current = d.assistant || {}
              const changes = typeof patch === 'function' ? patch(current) : patch
              return changes ? { ...d, assistant: { ...current, ...changes } } : d
            })
          }
          onOpenSettings={() => navigate('设置')}
        />
      )}
    </AppShell>
  )
}

const root = createRoot(document.getElementById('root')!)

restore()
  .then((state) => root.render(<App {...state} />))
  .catch(() => root.render(<App data={initialData()} />))
