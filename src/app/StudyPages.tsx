import { Dashboard, LearningHistory, RoundDetail } from '../features/practice/StudyViews.tsx'
import { Plus, RotateCcw, Wallet } from 'lucide-react'
import { HomeView } from '../features/home/HomeView.tsx'
import { BankManageView } from '../features/banks/BankManageView.tsx'
import { PracticeSetupView } from '../features/practice/PracticeSetupView.tsx'
import { sessionSummary } from '../features/practice/session.ts'
import { sectionOf } from '../core/quiz.ts'
import { accountOf, money } from '../features/usage/usage.ts'
import type { ReactNode } from 'react'
import type { AppData } from './useAppData.ts'
import type { Navigation } from './useNavigation.ts'
import type { Study } from './useStudy.ts'
import { FavoritesView } from '../features/banks/FavoritesView.tsx'
import { PracticeView } from '../features/practice/PracticeView.tsx'

export function StudyPages({
  app,
  nav,
  study,
  replayIntro,
  sheet,
}: {
  app: AppData
  nav: Navigation
  study: Study
  replayIntro: () => void
  sheet: ReactNode
}) {
  const {
    bank,
    data,
    keys: { ready },
    update,
    edit,
    guiding,
  } = app
  const {
    view,
    navigate,
    backLabel,
    returnToStudy,
    openBankSetup,
    openBankManage,
    openSourceInMaterials,
    openChapterMaterials,
    openLedger,
    managingId,
    manageTab,
    sessionConfig,
    setSessionConfig,
    openModal,
  } = nav
  const {
    practice,
    begin,
    resume,
    requestReplayRun,
    requestReplayRound,
    select,
    report,
    showReport,
    restoreExample,
    requestReset,
    requestRemoval,
    lookupSelection,
  } = study
  const { activeScope, done, allowed } = practice.current
  const currentTheme = data.theme || 'minimal-light'
  const usage = data.usage ?? []
  const reporting = data.banks.find((b) => b.id === report?.bankId)
  const managedBank = data.banks.find((b) => b.id === managingId) || bank

  return (
    <>
      {!bank && (view === '首页' || view === '练习' || view === '题库') && (
        <section className="page-view">
          <div className="card empty-state empty-banks stack" data-pose="books">
            <h1>还没有题库</h1>
            <p>导入课件或粘贴题目，创建第一份题库。</p>
            <div className="row">
              <button className="solid" onClick={() => navigate('导入资料')}>
                <Plus />
                导入复习资料
              </button>
              <button className="outline" onClick={restoreExample}>
                <RotateCcw />
                恢复示例题库
              </button>
            </div>
            <small>示例和带标准答案的本地提取都能离线使用。恢复示例只会重新加入题目，不会恢复旧记录。</small>
            <button className="link" onClick={() => navigate('设置')}>
              了解并配置 AI
            </button>
            {!guiding && (
              <button className="link" onClick={replayIntro}>
                新手引导
              </button>
            )}
          </div>
        </section>
      )}
      {view === '首页' && bank && (
        <Dashboard
          banks={data.banks}
          theme={currentTheme}
          open={(b) => {
            update({ active: b.id })
            navigate('题库')
          }}
          resume={resume}
          actions={(b) => (
            <div className="between">
              <button className="bank-cost link" onClick={() => openLedger(accountOf(b))}>
                <Wallet />
                本库消费 · {money(usage.filter((r) => r.bankId === accountOf(b)))}
              </button>
              <button
                className="link"
                onClick={() => {
                  update({ active: b.id })
                  openBankManage(b.id)
                }}
              >
                管理题库
              </button>
            </div>
          )}
          replay={replayIntro}
          restore={restoreExample}
          history={() => navigate('记录')}
        />
      )}
      {view === '记录' && (
        <LearningHistory
          banks={data.banks}
          open={showReport}
          resume={resume}
          replayRun={requestReplayRun}
          replayRound={requestReplayRound}
          ready={ready}
          openSettings={() => navigate('设置')}
        />
      )}
      {view === '完成' && report && reporting && (
        <RoundDetail
          bank={reporting}
          banks={data.banks}
          round={report.round}
          usage={usage}
          retry={(ids) => begin(reporting, ids, '重练错题', report.round.section)}
          ready={ready}
          openSettings={() => navigate('设置')}
          history={() => navigate('记录')}
          next={(sec) => openBankSetup(reporting, sec)}
          continueBatch={(config, ids, used) =>
            begin(reporting, ids, sessionSummary(config, ids.length), config.section, config, used)
          }
          replay={() => requestReplayRound(reporting, report.round)}
          back={() => {
            update({ active: reporting.id })
            navigate('题库')
          }}
        />
      )}
      {view === '题库' && bank && (
        <HomeView
          activeBank={bank}
          theme={currentTheme}
          onContinuePractice={() => navigate('练习')}
          onOpenSetup={(b) => openBankSetup(b)}
          onPracticeSection={(b, sec) => openBankSetup(b, sec)}
          onOpenManage={(id) => openBankManage(id, 'chapters')}
          onOpenWrong={(id) => openBankManage(id, 'wrong')}
          onOpenBanks={() => navigate('首页')}
          onOpenMaterials={() => navigate('资料库')}
        />
      )}

      {view === '刷题设置' && bank && (
        <PracticeSetupView
          key={bank.id}
          bank={bank}
          initialConfig={sessionConfig}
          activeSessionSummary={
            activeScope ? `${activeScope.label}（已答 ${done} / ${allowed.length} 题）` : undefined
          }
          onResume={() => navigate('练习')}
          onOpenManage={() => openBankManage(bank.id, 'chapters')}
          onOpenBanks={() => navigate('题库')}
          ready={ready}
          openSettings={() => navigate('设置')}
          instant={data.instant !== false}
          toggle={(instant) => update({ instant })}
          onRead={(config) => {
            setSessionConfig(config)
            const section = config.section
            openChapterMaterials(bank, section)
          }}
          onStart={(config, ids) => {
            setSessionConfig(config)
            begin(bank, ids, sessionSummary(config, ids.length), config.section, config)
          }}
        />
      )}

      {view === '题库管理' && managedBank && (
        <BankManageView
          usage={usage}
          key={managedBank.id + '-' + manageTab}
          bank={managedBank}
          initialTab={manageTab}
          keyReady={ready}
          onOpenSettings={() => navigate('设置')}
          onOpenSetup={() => openBankSetup(managedBank)}
          onBack={() => navigate('题库')}
          onPractice={(scope, start = managedBank.index) => {
            if (scope?.ids) begin(managedBank, scope.ids, scope.label, scope.section)
            else if (scope?.onlyWrong)
              begin(
                managedBank,
                [start],
                '错题重练',
                sectionOf(managedBank.questions[start], managedBank.pages),
              )
            else openBankSetup(managedBank, scope?.section, scope?.type)
          }}
          onViewSource={(idx) => {
            const targetQ = managedBank.questions[idx]
            if (targetQ) openSourceInMaterials(managedBank, targetQ, true)
          }}
          onUpdateBank={(fn) => edit(fn, managedBank.id)}

          onReset={() => requestReset(managedBank.id)}
          onDelete={() => requestRemoval(managedBank.id)}
        />
      )}

      {view === '收藏' && (
        <FavoritesView
          banks={data.banks}
          backLabel={backLabel}
          returnToStudy={returnToStudy}
          select={select}
          openSourceInMaterials={openSourceInMaterials}
          onUnsave={(b, i) =>
            edit((t) => ({ entries: { ...t.entries, [i]: { ...t.entries[i], saved: false } } }), b.id)
          }
        />
      )}
      {view === '练习' && bank && (
        <PracticeView
          bank={bank}
          data={data}
          keys={app.keys}
          practice={practice}
          sheet={sheet}
          onSetup={() => openBankSetup(bank, activeScope?.section)}
          onManage={() => openBankManage(bank.id)}
          onChapters={() => navigate('题库')}
          onMaterials={(section) => openChapterMaterials(bank, section)}
          onSource={(q, show) => openSourceInMaterials(bank, q, show)}
          onSheet={() => openModal('答题卡')}
          onInstant={(instant) => update({ instant })}
          lookupSelection={lookupSelection}
          onSettings={()=>navigate('设置')}
        />
      )}
    </>
  )
}
