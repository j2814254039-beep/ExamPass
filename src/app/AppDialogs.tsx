import { WordLookup } from '../features/dictionary/WordLookup.tsx'
import { Panel, KeyForm } from '../shared/Panels.tsx'
import type { ReactNode } from 'react'
import type { AppData } from './useAppData.ts'
import type { Navigation } from './useNavigation.ts'
import type { Study } from './useStudy.ts'
import { sessionProgress } from '../features/practice/progress.ts'

export function AppDialogs({
  app,
  nav,
  study,
  sheet,
}: {
  app: AppData
  nav: Navigation
  study: Study
  sheet: ReactNode
}) {
  const { modal, closeModal } = nav
  const {
    lookup,
    resetTarget,
    removing,
    removeBank,
    resetProgress,
    pendingSession,
    confirmPendingSession,
    cancelPendingSession,
  } = study
  const { data, bank, stored, setStored, keys } = app
  const { ready } = keys
  const resetBankObj = data.banks.find((b) => b.id === (resetTarget || bank?.id)) || bank
  const pendingBank = data.banks.find((b) => b.id === pendingSession?.bankId)
  const pendingProgress = pendingBank?.run ? sessionProgress(pendingBank, pendingBank.run) : undefined

  if (!modal) return null
  if (modal === '场次确认' && (!pendingSession || !pendingBank)) return null
  return (
    <Panel
      key={modal}
      title={modal === '场次确认' ? '重刷当前场次' : modal}
      close={() => {
        if (modal === '场次确认') cancelPendingSession()
        closeModal()
      }}
    >
      {modal === '单词查询' && (
        <WordLookup
          ready={ready}
          {...lookup}
          additions={stored.dictionaryAdditions ?? {}}
          usage={stored.usage??[]} usageIds={stored.dictionaryUsageIds??{}}
          onAdd={(word, explanation, usageId) =>
            setStored((d) => ({
              ...d,
              dictionaryAdditions: { ...d.dictionaryAdditions, [word]: explanation },
              ...(usageId?{dictionaryUsageIds:{...d.dictionaryUsageIds,[word]:usageId}}:{}),
            }))
          }
        />
      )}
      {modal === '答题卡' && <div className="sheet">{sheet}</div>}
      {modal === '评分设置' && (
        <>
          <p>
            AI
            判题需要提交本题、作答、参考答案和评分标准。也可以关闭此窗口，有参考答案时自行核对，无参考答案时暂存待判定。
          </p>
          <KeyForm keys={keys} />
          {ready && (
            <button className="solid" onClick={closeModal}>
              返回答题
            </button>
          )}
        </>
      )}
      {modal === '场次确认' && pendingSession && pendingBank && (
        <div className="stack">
          <p>重刷当前场次「{pendingSession.label}」？</p>
          <p>
            将按原顺序重刷仍可用的 {pendingSession.ids.length} 道题。
            {pendingBank.run && pendingProgress && pendingProgress.done < pendingProgress.total
              ? ` 当前未完成场次「${pendingBank.run.label || '未完成练习'}」已答 ${pendingProgress.done}/${pendingProgress.total} 题，确认后会结束并替换它。`
              : ''}
          </p>
          <small>这组题当前的作答结果和未提交草稿会清空。已提交历史、错题、收藏、笔记和问答都会保留。</small>
          <div className="row">
            <button
              type="button"
              className="outline"
              onClick={() => {
                cancelPendingSession()
                closeModal()
              }}
            >
              取消
            </button>
            <button type="button" className="solid" onClick={confirmPendingSession}>
              确认重刷
            </button>
          </div>
        </div>
      )}
      {modal === '删除题库' && (
        <>
          <p>
            从本机删除「{data.banks.find((b) => b.id === removing)?.name}
            」及其资料片段、作答、对话、错题、收藏和个人笔记？
          </p>
          {removing === 'sample' && <small>以后可以恢复示例题目，已删除的练习记录无法恢复。</small>}
          <small>本机累计仍保留匿名消费记录。</small>
          <button className="danger" onClick={removeBank}>
            确认删除
          </button>
        </>
      )}
      {modal === '重置进度' && resetBankObj && (
        <>
          <p>清除「{resetBankObj.name}」本轮作答，保留历史、错题、对话、收藏和个人笔记。</p>
          <button
            className="solid"

            onClick={() => resetProgress(resetBankObj)}
          >
            重新开始
          </button>
        </>
      )}
    </Panel>
  )
}
