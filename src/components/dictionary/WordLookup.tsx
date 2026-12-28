import type { DictionaryAdditions } from '../../type/reading.ts'
import type { Usage } from '../../type/usage.ts'
import { useState } from 'react'
import { normalizeWord, lookupWithAdditions } from '../../features/dictionary/dictionary.ts'
import { useAiRequest } from '../../hooks/useAiRequest.ts'
import { aiScope } from '../../features/ai/requestState.ts'
import { lookupWord, lookupMissingWord } from '../../api/dictionary.ts'
import { message } from '../../shared/message.ts'
import { CopyContextButton } from '../ai/CopyContextButton.tsx'
import { MarkdownText } from '../common/MarkdownText.tsx'
import { ReplyCost } from '../usage/RequestCost.tsx'

function lookupContext(word: string) {
  return word ? `请查询并简要解释这个英语单词或短语：${word}` : ''
}

export function WordLookup({
  ready,
  bankId,
  initial = '',
  additions,
  usage=[],usageIds={},
  onAdd,
}: {
  ready: boolean
  bankId?: string
  initial?: string
  additions: DictionaryAdditions
  usage?:Usage[]
  usageIds?:Record<string,string>
  onAdd: (word: string, explanation: string, usageId?:string) => void
}) {
  const [input, setInput] = useState(initial.slice(0,80))
  const key = normalizeWord(input.slice(0,80))
  const task=useAiRequest<void>(aiScope('dictionary',key))
  const {busy,error}=task.state
  const local = key ? lookupWithAdditions(key, additions) : undefined
  const entry = local?.entry
  const root = local?.root
  const ai = local?.addition

  function change(value: string) {
    setInput(value)
  }

  async function askAI() {
    if (!key || busy || !ready || ai) return
    await task.run(async()=>{
      let usageId:string|undefined
      const value = entry ? await lookupWord(key, bankId,r=>usageId=r.id) : await lookupMissingWord(key, bankId,r=>usageId=r.id)
      if (!value) throw Error('AI 暂不能确认词义，未收录。请检查拼写或缩短短语。')
      onAdd(key,value,usageId)
    },message)
  }

  return (
    <div className="stack dictionary">
      <input
        autoFocus={!initial}
        type="search"
        autoCapitalize="none"
        autoComplete="off"
        spellCheck={false}
        aria-label="待查询单词"
        placeholder="输入英文单词或短语"
        maxLength={80}
        disabled={busy}
        value={input}
        onChange={(e) => change(e.target.value)}
      />
      <CopyContextButton
        build={() => lookupContext(key)}
        disabled={!key}
      />
      <small>英汉词典 · 离线查词免费，无需 API Key</small>
      {!key && <p>也可以在题目或资料中选中英文，点「查词」。</p>}
      <div aria-live="polite">
        {entry ? (
          <div className="dictionary-entry">
            <div className="row">
              <strong lang="en">{entry.word}</strong>
              {entry.phonetic && <span>/{entry.phonetic}/</span>}
              {root && (root === entry.word ? (
                <small>{key} 的原形</small>
              ) : (
                <button className="link" disabled={busy} onClick={() => change(root)}>原形 {root}</button>
              ))}
            </div>
            <p><MarkdownText text={entry.meaning}/></p>
          </div>
        ) : key && ai ? (
          <div className="dictionary-entry stack">
            <div className="row"><strong lang="en">{key}</strong><small>AI 补充词条 · 已收录</small></div>
            <MarkdownText text={ai} />
            <ReplyCost label="词条收录" row={usage.find(r=>r.id===usageIds[key])}/>
          </div>
        ) : key && (
          <div>
            <p>离线词典暂未收录这个词，可以检查拼写或试试原形。</p>
            <div className="row">
              {local?.suggestions.map(word => (
                <button key={word} className="outline" lang="en" disabled={busy} onClick={() => change(word)}>{word}</button>
              ))}
            </div>
          </div>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
      {entry && ai ? (
        <div className="stack">
          <small>AI 补充释义 · 已收录</small>
          <MarkdownText text={ai} />
            <ReplyCost label="词条收录" row={usage.find(r=>r.id===usageIds[key])}/>
        </div>
      ) : key && !ai && ready ? (
        <div className="row">
          <button type="button" className="outline" disabled={busy} onClick={askAI}>
            {busy ? '查询中…' : entry ? '用 AI 补充释义' : '用 AI 查询并收录'}
          </button>
          <small>点击才会联网，按用量计费；成功后可离线复用</small>
        </div>
      ) : key && !entry && !ai && <small>配置 API Key 后，还可以用 AI 查询并收录生词和短语。</small>}
    </div>
  )
}
