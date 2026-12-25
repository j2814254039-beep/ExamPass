import { useState } from 'react'
import { lookupWord } from '../ai/ai.ts'
import { offlineLookup } from './dictionary.ts'
import { MarkdownText } from '../../shared/MarkdownText.tsx'
import { message } from '../../shared/Panels.tsx'

const CACHE = 'exampass_word_cache_v1'
function readCache(): Record<string, string> {
  try {
    const value = JSON.parse(localStorage.getItem(CACHE) || '{}')
    return value && typeof value === 'object' && !Array.isArray(value) ? value : {}
  } catch {
    return {}
  }
}

export function WordLookup({
  ready,
  bankId,
  initial = '',
}: {
  ready: boolean
  bankId?: string
  initial?: string
}) {
  const [input, setInput] = useState(initial)
  const [cache, setCache] = useState(readCache)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const key = input.trim().toLowerCase().replace(/\s+/g, ' ')
  const local = key ? offlineLookup(key) : undefined
  const entry = local?.entry
  const root = local?.root
  const ai = Object.hasOwn(cache, key) && typeof cache[key] === 'string' ? cache[key] : ''

  function change(value: string) {
    setInput(value)
    setError('')
  }

  async function askAI() {
    if (!key || busy || !ready || ai) return
    setError('')
    setBusy(true)
    try {
      const value = await lookupWord(input.trim(), bankId)
      const updated = Object.fromEntries([...Object.entries(readCache()), [key, value]].slice(-100))
      setCache(updated)
      try {
        localStorage.setItem(CACHE, JSON.stringify(updated))
      } catch {
        // Still show this answer when local storage is full.
      }
    } catch (e) {
      setError(message(e))
    } finally {
      setBusy(false)
    }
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
      <small>英汉词典 · 离线查词免费，无需 API Key</small>
      {!key && <p>也可以在题目或资料中选中英文，点「查词」。</p>}
      <div aria-live="polite">
        {entry ? (
          <div className="dictionary-entry">
            <div className="row">
              <strong lang="en">{entry.word}</strong>
              {entry.phonetic && <span>/{entry.phonetic}/</span>}
              {root &&
                (root === entry.word ? (
                  <small>{key} 的原形</small>
                ) : (
                  <button className="link" disabled={busy} onClick={() => change(root)}>
                    原形 {root}
                  </button>
                ))}
            </div>
            <p>{entry.meaning}</p>
          </div>
        ) : (
          key && (
            <div>
              <p>离线词典暂未收录这个词，可以检查拼写或试试原形。</p>
              <div className="row">
                {local?.suggestions.map((word) => (
                  <button
                    key={word}
                    className="outline"
                    lang="en"
                    disabled={busy}
                    onClick={() => change(word)}
                  >
                    {word}
                  </button>
                ))}
              </div>
            </div>
          )
        )}
      </div>
      {error && <p role="alert">{error}</p>}
      {ai ? (
        <div className="stack">
          <small>AI 释义 · 本机记录</small>
          <MarkdownText text={ai} />
        </div>
      ) : key && ready ? (
        <div className="row">
          <button type="button" className="outline" disabled={busy} onClick={askAI}>
            {busy ? '查询中…' : entry ? '用 AI 补充释义' : '用 AI 查询'}
          </button>
          <small>点击才会联网，按用量计费</small>
        </div>
      ) : (
        key && !entry && <small>配置 API Key 后，还可以用 AI 查询生词和短语。</small>
      )}
    </div>
  )
}
