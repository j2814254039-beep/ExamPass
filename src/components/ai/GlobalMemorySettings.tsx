import { Pagination } from '../common/Pagination.tsx'
import type { Data } from '../../type/data.ts'
import type { AiProfile, AssistantState, UserProfileField } from '../../type/assistant.ts'
import {
  storeOf,
  embeddingIndexKey,
  allRecords,
  compatibleVectors,
  migrationPlan,
  MEMORY_MODES,
  unreviewed,
  MEMORY_MIGRATION_WARNING,
} from '../../features/ai/globalMemory.ts'
import { useState, useEffect } from 'react'
import { useAiRequest } from '../../hooks/useAiRequest.ts'
import { usePage } from '../../hooks/usePage.ts'
import { hasKey, saveKey } from '../../api/config.ts'
import { message } from '../../shared/message.ts'
import type { MemoryMode } from '../../type/memory.ts'
import {
  switchGlobalMemoryMode,
  updateGlobalUserProfile,
  retryGlobalMemoryPending,
  setGlobalMemoryAutoOrganize,
  organizeGlobalMemory,
  undoGlobalMemoryOrganization,
  addManualGlobalMemory,
  editGlobalMemory,
  deleteGlobalMemory,
} from '../../api/memory.ts'
import { native } from '../../api/device.ts'
import { USER_PROFILE_LABELS } from '../../features/ai/assistant.ts'
import { MarkdownText } from '../common/MarkdownText.tsx'
import { Panel } from '../common/Panel.tsx'

export function GlobalMemorySettings({data,profiles,updateAssistant}:{
  data:Data;profiles:AiProfile[];updateAssistant:(patch:Partial<AssistantState>)=>void
}){
  const st=data.assistant||{},s=storeOf(st,data.ai?.apiUrl),key=embeddingIndexKey(st,data.ai?.apiUrl)
  const [confirm,setConfirm]=useState(false)
  const task=useAiRequest<string>('global-memory')
  const {busy,progress,error}=task.state
  const [localNotice,setNotice]=useState('')
  const notice=localNotice||(!busy?task.state.value:'')
  const [rawKey,setRawKey]=useState(''),[keyReady,setKeyReady]=useState(false)
  const [newText,setNewText]=useState(''),[query,setQuery]=useState(''),[kind,setKind]=useState('all')
  const [editing,setEditing]=useState<{id:string;content:string}>()
  const records=allRecords(s).sort((a,b)=>b.at-a.at).filter(r=>(kind==='all'||r.kind===kind)&&r.content.toLowerCase().includes(query.toLowerCase()))
  const pages=usePage(records,`${s.mode}:${kind}:${query}`,12,0,'记忆目标页码')
  const vectorCount=s.mode==='text'?0:compatibleVectors(s,key).length, plan=migrationPlan(s,key)
  const missing=plan.filter(r=>!r.vector).length
  const kinds={event:'近期摘要',preference:'长期偏好',learning:'学习记忆',manual:'手动记忆'}
  useEffect(()=>{hasKey('embedding').then(setKeyReady).catch(()=>setKeyReady(false))},[])
  async function run(action:(progress:(text:string)=>void)=>Promise<unknown>,success:string){
    if(busy)return
    setNotice('')
    await task.run(async(_,report)=>{await action(report);return success},message)
  }
  function chooseMode(value:MemoryMode){
    if(value==='vector'){setConfirm(true);return}
    void run(()=>switchGlobalMemoryMode(value),'已切换记忆模式。未补做历史向量。')
  }
  function preset(embeddingApiUrl:string,embeddingModel:string,embeddingDimensions?:number){
    if(busy)return
    updateAssistant({embeddingApiUrl,embeddingModel,embeddingDimensions,embeddingProfileId:'embedding'})
    setNotice('已填入推荐配置，未发起请求。请配置对应服务的密钥。')
  }
  const profile=st.userProfile
  function editProfile(key:UserProfileField,value:string){
    updateGlobalUserProfile(key,value)
  }
  return <div className="stack global-memory-settings">
    <div className="soft-note stack">
      <h3>全局 AI 记忆</h3>
      <small>问答等有效交互形成简短摘要及本人实际提问线索；批量出题、章节整理等仅在保存或整项完成时写一条记录，不逐个请求存记忆。明确偏好立即记录，其余定期归纳。</small>
      <label className="field">记忆检索模式
        <select aria-label="记忆检索模式" value={s.mode} disabled={busy} onChange={e=>chooseMode(e.target.value as MemoryMode)}>
          {Object.entries(MEMORY_MODES).map(([value,label])=><option key={value} value={value}>{label}</option>)}
        </select>
      </label>
      <details>
        <summary>什么是向量化？为什么需要它？</summary>
        <p>普通记忆主要按文字查找；向量化能按意思查找。例如曾说「喜欢先看结论」，之后问「能否直接告诉我答案」，即使措辞不同也更容易找到原来的偏好。记忆越多，按意思搜索越有用。它需要额外调用 Embedding 接口，可能付费；记忆不多时用默认普通模式即可。</p>
      </details>
      <small><b>普通文本：</b>只维护文字记忆。<br/><b>双库混合：</b>新记忆同时维护文字和向量，历史文字不补做向量；接口失败回退文字。<br/><b>完全向量：</b>全部迁移，禁用文字回退，依赖向量额度。</small>
      <div className="row">
        <span className="badge">文字库 {s.text.length}</span><span className="badge">当前有效向量 {vectorCount}</span>
        {s.vectors.length!==vectorCount&&<span className="badge">向量库 {s.vectors.length}（含冻结或旧索引）</span>}
        {s.pending.length>0&&<span className="badge">待向量写入 {s.pending.length}</span>}
      </div>
      {s.mode==='vector'&&<div className="row">
        <button type="button" className="outline" disabled={busy} onClick={()=>setConfirm(true)}>重新构建完全向量库</button>
        {!!s.pending.length&&<button type="button" className="outline" disabled={busy} onClick={()=>void run(report=>retryGlobalMemoryPending((n,total)=>report(`${n}/${total}`)),'待处理记忆同步完成。')}>重试待同步向量</button>}
      </div>}
      <details open={s.mode!=='text'?true:undefined}>
        <summary>向量接口与密钥配置</summary>
        <div className="stack">
          <div className="soft-note">
            <strong>推荐：阿里云百炼 · 千问向量 Flash</strong>
            <p>qwen3.7-text-embedding-flash 支持中英文，默认 1024 维，适合学习记忆检索。据百炼官方说明，北京地域符合条件的新用户可享该模型 100 万 Token 免费额度，通常有效 90 天；实际额度以控制台为准。消费明细按公开标价估算，不代表实际扣费。建议在百炼开启「免费额度用完即停」，避免自动扣费。</p>
            <a href="https://help.aliyun.com/zh/model-studio/embedding-interfaces-compatible-with-openai" target={native?undefined:"_blank"} rel="noreferrer">官方接口说明</a> · <a href="https://help.aliyun.com/zh/model-studio/new-free-quota" target={native?undefined:"_blank"} rel="noreferrer">免费额度说明</a>
          </div>
          <div className="preset-pills" aria-label="Embedding 快捷预设">
            <button type="button" className="outline" disabled={busy} onClick={()=>preset('https://dashscope.aliyuncs.com/compatible-mode/v1/embeddings','qwen3.7-text-embedding-flash',1024)}>推荐 · 阿里千问 Flash</button>
            <button type="button" className="outline" disabled={busy} onClick={()=>preset('https://dashscope.aliyuncs.com/compatible-mode/v1/embeddings','text-embedding-v4',1024)}>阿里千问 Embedding V4</button>
            <button type="button" className="outline" disabled={busy} onClick={()=>preset('https://api.siliconflow.cn/v1/embeddings','BAAI/bge-m3')}>硅基流动 BGE-M3</button>
            <button type="button" className="outline" disabled={busy} onClick={()=>preset('https://api.openai.com/v1/embeddings','text-embedding-3-small')}>OpenAI</button>
            <button type="button" className="outline" disabled={busy} onClick={()=>preset('http://127.0.0.1:11434/v1/embeddings','nomic-embed-text')}>本地 Ollama</button>
          </div>
          <label className="field">向量服务地址（Embedding URL）
            <input type="url" disabled={busy} value={st.embeddingApiUrl||''} onChange={e=>updateAssistant({embeddingApiUrl:e.target.value})} placeholder="例如百炼业务空间的 compatible-mode/v1"/>
          </label>
          <small>百炼默认兼容域名仍可使用，也可填写北京地域业务空间专属域名。向量化会将选中的记忆文本发送给该服务，请只配置可信接口；更换模型或维度后，完全向量模式需重新构建索引。</small>
          <label className="field">Embedding 模型名称<input disabled={busy} value={st.embeddingModel||'text-embedding-3-small'} onChange={e=>updateAssistant({embeddingModel:e.target.value})}/></label>
          <label className="field">向量维度（可选）<input type="number" min={64} max={8192} disabled={busy} value={st.embeddingDimensions??''} onChange={e=>updateAssistant({embeddingDimensions:e.target.value?Number(e.target.value):undefined})} placeholder="空则使用模型默认"/></label>
          <label className="field">Embedding 密钥来源<select aria-label="Embedding 密钥来源" disabled={busy} value={st.embeddingProfileId||'embedding'} onChange={e=>updateAssistant({embeddingProfileId:e.target.value})}>
            <option value="embedding">独立 Embedding API Key</option>
            {profiles.map(p=><option key={p.id} value={p.id}>复用配置「{p.name}」的密钥</option>)}
          </select></label>
          {(!st.embeddingProfileId||st.embeddingProfileId==='embedding')&&<div className="row">
            <input type="password" autoComplete="off" aria-label="独立 Embedding API Key" placeholder={keyReady?'已设置，可替换':'输入独立 Embedding API Key'} value={rawKey} onChange={e=>setRawKey(e.target.value)}/>
            <button type="button" className="outline" disabled={busy||!rawKey.trim()} onClick={()=>void run(async()=>{await saveKey(rawKey,'embedding');setRawKey('');setKeyReady(true)},'向量密钥已保存。')}>保存</button>
            {keyReady&&<button type="button" className="link" disabled={busy} onClick={()=>void run(async()=>{await saveKey('','embedding');setKeyReady(false)},'向量密钥已删除。')}>删除向量密钥</button>}
          </div>}
        </div>
      </details>
    </div>

    <div className="soft-note stack">
      <h3>全局记忆整理</h3>
      <small>待整理摘要 {unreviewed(s).length} 条 · 上次整理 {s.lastOrganizedAt?new Date(s.lastOrganizedAt).toLocaleString('zh-CN'):'尚未整理'}</small>
      <label className="row check-row"><input type="checkbox" checked={s.autoOrganize} onChange={e=>setGlobalMemoryAutoOrganize(e.target.checked)}/>定期自动整理（额外 AI 请求，可能扣费）</label>
      <small>有新增摘要时，每 20 条或满 24 小时，在应用前台以当前主模型尝试一次整理。向量模式还可能为新长期记忆调用 Embedding；关闭后可手动整理。</small>
      <div className="row">
        <button type="button" className="outline" disabled={busy||!unreviewed(s).length} onClick={()=>void run(()=>organizeGlobalMemory(true),'已执行记忆整理。')}>立即整理</button>
        <button type="button" className="outline" disabled={!s.undo||s.undo.expectedRevision!==s.revision||busy} onClick={()=>undoGlobalMemoryOrganization()}>撤销最近一次整理</button>
      </div>
      {s.error&&<p role="alert">{s.error}</p>}
      <h4>用户画像（独立于人设和手动讲解偏好）</h4>
      <small>根据真实交流、提问习惯、明确偏好和实际学习反馈定期归纳。不会根据单次问题猜测用户性格。手动填写的字段优先保留，清空恢复自动归纳。</small>
      {(Object.keys(USER_PROFILE_LABELS) as UserProfileField[]).map(field=><label key={field} className="field">
        {USER_PROFILE_LABELS[field]} {profile?.manualFields?.includes(field)&&<small>（已手动设置）</small>}
        <textarea value={profile?.[field]||''} maxLength={350} placeholder="暂无可靠归纳，可手动补充" onChange={e=>editProfile(field,e.target.value)}/>
      </label>)}
    </div>
    <div className="soft-note stack">
      <h3>记忆管理（{allRecords(s).length} 条）</h3>
      {data.memory?.trim()&&!allRecords(s).some(r=>r.id.startsWith('legacy-study-memo')||r.content===data.memory.trim().slice(0,240))&&
        <div className="soft-note"><small>检测到旧版未启用的学习备忘，未自动收录。</small>
          <button type="button" className="link" disabled={busy} onClick={()=>void run(()=>addManualGlobalMemory(data.memory),'旧备忘已加入全局记忆。')}>主动收录旧备忘</button>
        </div>}
      <div className="row"><input aria-label="搜索全局记忆" type="search" placeholder="搜索记忆" value={query} onChange={e=>setQuery(e.target.value)}/>
        <select aria-label="记忆分类" value={kind} onChange={e=>setKind(e.target.value)}><option value="all">全部分类</option>{Object.entries(kinds).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select>
      </div>
      <div className="row"><input aria-label="手动添加学习记忆" maxLength={240} value={newText} onChange={e=>setNewText(e.target.value)} placeholder="手动记录一个长期偏好或学习事实"/>
        <button type="button" className="outline" disabled={busy||!newText.trim()} onClick={()=>void run(async()=>{await addManualGlobalMemory(newText);setNewText('')},'已记录记忆。')}>添加记忆</button>
      </div>
      {pages.items.map(r=><div key={r.id} className="card stack">
        <small>{kinds[r.kind]} · {r.purpose} · {r.bankId?(data.banks.find(b=>b.id===r.bankId||b.usageId===r.bankId)?.name||'题库范围'):'全局'}{r.section?' / '+r.section:''}{r.sessionId?' · '+(st.sessions?.find(x=>x.id===r.sessionId)?.title||'站内会话'):''} · {new Date(r.at).toLocaleString('zh-CN')} {s.pending.some(p=>p.id===r.id)?' · 待同步':compatibleVectors(s,key).some(v=>v.id===r.id)?' · 已向量化':''}</small>
        {editing?.id===r.id?<><textarea maxLength={240} value={editing.content} onChange={e=>setEditing({id:r.id,content:e.target.value})}/>
          <div className="row"><button type="button" className="outline" disabled={busy||!editing.content.trim()} onClick={()=>void run(async()=>{await editGlobalMemory(r.id,editing.content);setEditing(undefined)},'已修改。')}>保存修改</button>
            <button type="button" className="link" onClick={()=>setEditing(undefined)}>取消</button></div></>:<>
          <p><MarkdownText text={r.content}/></p>{r.userCue&&<small>提问线索：{r.userCue}</small>}<div className="row"><button type="button" className="link" disabled={busy} onClick={()=>setEditing({id:r.id,content:r.content})}>编辑</button>
            <button type="button" className="link" disabled={busy} aria-label="删除记忆" onClick={()=>deleteGlobalMemory(r.id)}>删除</button></div></>}
      </div>)}
      <Pagination control={pages.control}/>
      {!records.length&&<small>暂无符合条件的记忆。</small>}
    </div>
    {busy&&<p role="status">{progress?`向量迁移进度：${progress}`:'全局记忆操作进行中…'}</p>}
    {notice&&<p role="status">{notice}</p>}
    {error&&<p role="alert">{error}</p>}
    {confirm&&<Panel title="确认启用完全向量模式" busy={busy} close={()=>setConfirm(false)}>
      <p>{MEMORY_MIGRATION_WARNING}</p>
      <p>共 {plan.length} 条记忆，约需 {missing} 次新的向量请求（已有兼容向量不重复生成）。实际费用取决于服务商额度；中途失败时保留原模式，已成功生成的向量可在下次确认迁移时续用。</p>
      <p>原始文字将与向量一起保存，但不会作为文字检索库。以后新增记忆也需要 Embedding，关闭纯向量模式是手动选择而非自动降级。</p>
      {busy&&<p aria-live="polite">迁移进度：{progress||'准备中'}</p>}
      {error&&<p role="alert">{error}</p>}
      <div className="row"><button type="button" className="outline" disabled={busy} onClick={()=>setConfirm(false)}>取消</button>
        <button type="button" className="solid" disabled={busy} onClick={()=>void run(async report=>{await switchGlobalMemoryMode('vector',(n,total)=>report(`${n}/${total}`));setConfirm(false)},'完全向量化迁移成功。')}>确认迁移并启用</button></div>
    </Panel>}
  </div>
}
