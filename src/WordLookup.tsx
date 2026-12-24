import {useState} from 'react'
import {lookupWord} from './ai.ts'
import {MarkdownText} from './MarkdownText.tsx'
import {message} from './Panels.tsx'

const CACHE='exampass_word_cache_v1'
function readCache():Record<string,string>{
  try {const x=JSON.parse(localStorage.getItem(CACHE)||'{}');return x&&typeof x==='object'&&!Array.isArray(x)?x:{}}catch{return {}}
}
export function WordLookup({ready,bankId,initial=''}:{ready:boolean;bankId?:string;initial?:string}){
  const [input,setInput]=useState(initial)
  const [result,setResult]=useState('')
  const [cached,setCached]=useState(false)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  async function search(){
    const word=input.trim(),key=word.toLowerCase().replace(/\s+/g,' ')
    if(!word||busy)return
    setError('');setResult('');setCached(false)
    const cache=readCache()
    if(Object.hasOwn(cache,key)&&typeof cache[key]==='string'){setResult(cache[key]);setCached(true);return}
    if(!ready){setError('新词需要配置 AI 接口，已查过的词仍可离线使用。');return}
    setBusy(true)
    try {
      const value=await lookupWord(word,bankId);setResult(value)
      try {localStorage.setItem(CACHE,JSON.stringify(Object.fromEntries([...Object.entries(cache).filter(([k])=>k!==key),[key,value]].slice(-100))))}catch{}
    }catch(e){setError(message(e))}finally{setBusy(false)}
  }
  return <div className="stack">
    <small>AI 单词查询：首次查词调用已配置的模型，结果仅保存在本机，已查询词可离线查看。</small>
    <form className="row" onSubmit={e=>{e.preventDefault();search()}}>
      <input autoFocus aria-label="待查询单词" placeholder="输入单词或短语" maxLength={80} value={input} onChange={e=>setInput(e.target.value)}/>
      <button className="solid" disabled={!input.trim()||busy}>{busy?'查询中…':'查询'}</button>
    </form>
    {error&&<p role="alert">{error}</p>}
    {result&&<div className="stack"><small>{cached?'本地缓存':'AI 释义（供参考）'}</small><MarkdownText text={result}/></div>}
  </div>
}
