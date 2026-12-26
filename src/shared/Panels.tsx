import { ChatImagePicker, ChatImages, useChatImages } from '../features/ai/ChatImagePicker.tsx'
import { useAiRequest } from '../features/ai/useAiRequest.ts'
import { ReplyLimitField } from '../features/ai/ReplyLimitField.tsx'
import { CopyContextButton } from '../features/ai/CopyContextButton.tsx'
import { buildQuestionContext } from '../features/ai/questionContext.ts'
import { aiScope } from '../features/ai/requestState.ts'
import { customPersona, themePersona, resolvePersona, personaEnabled } from '../features/ai/themePersona.ts'
import { CopyButton } from './CopyText.tsx'
import {MarkdownText} from './MarkdownText.tsx'
import { ReadingSettings, StudyText } from '../features/reading/Reading.tsx'
import { useEffect, useRef, useState } from 'react'
import { X, FileText, KeyRound, Send, Trash2, ShieldCheck, Sparkles, BookOpen, Palette, RefreshCw, Wallet, Download, Upload, Plus, SlidersHorizontal, Pencil } from 'lucide-react'
import { defaultProfileFromConfig, type AiProfile, type AssistantState } from '../features/ai/assistant.ts'
import { exportBackupJson, parseBackupJson } from '../core/storage.ts'
import { saveBackupFile } from '../core/backup.ts'
import { ApiGuide, serviceOrigin } from '../features/settings/ApiGuide.tsx'
import { RateSettings, RequestCost, ReplyCost } from '../features/usage/UsageView.tsx'
import { GlobalMemorySettings } from '../features/ai/GlobalMemorySettings.tsx'
import { accountOf } from '../features/usage/usage.ts'
import { citations, DEFAULT_AI_CONFIG, THEMES, ANSWER_MATCHES, DEFAULT_TUTOR_TEMPLATES, type TutorTemplate, type AnswerMatch, type AiConfig, type ThemeId } from '../core/quiz.ts'
import type { Data, Question, Bank, Entry, DialogMessage } from '../core/quiz.ts'
import { saveKey, hasKey, ask, native, setAiConfig, setActiveKeySlot, testAndFetchModels } from '../features/ai/ai.ts'

export function Panel({
  title,
  children,
  close,
  busy = false,
}: {
  title: string
  children: React.ReactNode
  close: () => void
  busy?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    ref.current!.showModal()
  }, [])
  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault()
        if (!busy) close()
      }}
      aria-label={title}
      onClick={(e) => {
        if (!busy && e.target === ref.current) close()
      }}
    >
      <div className="panel">
        <header>
          <h2>{title}</h2>
          <button aria-label="关闭" className="icon" disabled={busy} onClick={close}>
            <X />
          </button>
        </header>
        <div className="inner">{children}</div>
      </div>
    </dialog>
  )
}
export const message = (e: unknown) =>
  e instanceof Error && !/[a-z]{8}/i.test(e.message.replace(/DeepSeek|Embedding/gi, ''))
    ? e.message
    : '无法读取内容，请检查文件格式或重试。'
export type KeyProps = { ready: boolean; onKey: (value: boolean) => void; apiUrl?: string }
function WebApiNotice() {
  return (
    <aside className="api-notice" aria-label="联网与费用说明">
      <div>
        <ShieldCheck size={18} aria-hidden="true" />
        <p>
          <strong>网页版的 AI 请求只连接 DeepSeek 官方接口</strong>
          题库和进度保存在本机。检查更新时会单独访问下载站，自动检查默认关闭。
          AI 所需的资料、问题和作答会直接发给 DeepSeek。
        </p>
      </div>
      <div>
        <Wallet size={18} aria-hidden="true" />
        <p>
          <strong>想知道花多少？先用小文件试试</strong>
          默认 Flash 模型处理几万字可能只花几毛钱，出题量和重复请求都会影响费用。
          先用小文件出题，对比「AI 消费明细」和 DeepSeek 的「用量信息」。实际扣费以官方账单为准。
        </p>
      </div>
    </aside>
  )
}

export function KeyForm({ keys, slot, guided=false }: { keys: KeyProps; slot?: string; guided?: boolean }) {
  const origin = serviceOrigin(keys.apiUrl)
  const [raw, setRaw] = useState('')
  const [error, setError] = useState('')
  async function store(value: string) {
    try {
      await saveKey(value, slot)
      keys.onKey(!!value)
      setRaw('')
      setError('')
    } catch (e) {
      setError(message(e))
    }
  }
  return (
    <div className="keybox">
      {!native && !guided && <WebApiNotice />}
      {origin !== 'https://api.deepseek.com' && (
        <p className="warning">
          当前接口为 {origin || '未识别地址'}。请使用该服务自己的密钥。使用 DeepSeek 官方密钥前，请在设置中点「恢复默认」。
        </p>
      )}
      {!guided && <ApiGuide apiUrl={keys.apiUrl} />}
      <label htmlFor="secret">
        <KeyRound size={17} />
        API Key {keys.ready && <small className="good">已设置</small>}
      </label>
      <small>粘贴服务商生成的完整密钥。请勿填写登录密码，也不要把密钥发给别人。</small>
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault()
          store(raw)
        }}
      >
        <input
          id="secret"
          type="password"
          autoComplete="off"
          value={raw}
          placeholder={keys.ready ? '输入新密钥以替换' : '输入你的 API Key'}
          onChange={(e) => setRaw(e.target.value)}
        />
        <button className="solid" disabled={!raw.trim()}>
          保存
        </button>
        {keys.ready && (
          <button type="button" aria-label="删除密钥" onClick={() => store('')} className="icon">
            <Trash2 />
          </button>
        )}
      </form>
      <small>
        {native ? '密钥由本机系统加密保存，切换服务时请更换密钥。' : '密钥仅在当前页面使用，关闭或刷新后需要重新填写。'}
      </small>
      {error && <p role="alert">{error}</p>}
    </div>
  )
}

const CHANNEL_PRESETS: { label: string; apiUrl: string; model: string }[] = [
  { label: 'DeepSeek', apiUrl: 'https://api.deepseek.com/chat/completions', model: 'deepseek-flash' },
  { label: 'OpenAI', apiUrl: 'https://api.openai.com/v1/chat/completions', model: 'gpt-4o-mini' },
  { label: 'OpenRouter', apiUrl: 'https://openrouter.ai/api/v1/chat/completions', model: 'openai/gpt-4o-mini' },
  { label: '硅基流动', apiUrl: 'https://api.siliconflow.cn/v1/chat/completions', model: 'Qwen/Qwen2.5-7B-Instruct' },
]

const PERSONA_PRESETS: { label: string; pose: string; prompt: string }[] = [
  {
    label: '严谨导师',
    pose: 'read',
    prompt: '你是一位逻辑严谨的计算机专业导师，善于一针见血指出概念漏洞，步骤清晰，不讲空话。',
  },
  {
    label: '傲娇学姐',
    pose: 'oops',
    prompt: '你是一位聪明又有点傲娇的实验室学姐，嘴上嫌弃对方粗心，但会非常认真地把易错点拆解清楚。',
  },
  {
    label: '考前速通',
    pose: 'go',
    prompt: '你是考前急救教练，直接给核心结论、口诀和常见坑点，尽量控制在 3 句话以内。',
  },
]

const tutorPhaseLabels: Record<TutorTemplate['phase'], string> = {before:'答题前', after:'答题后', all:'任何时候'}

function TutorTemplateSettings({templates,save}:{templates?:TutorTemplate[];save:(templates?:TutorTemplate[])=>void}) {
  const items=templates??DEFAULT_TUTOR_TEMPLATES
  const [draft,setDraft]=useState<TutorTemplate|null>(null)
  const [confirmReset,setConfirmReset]=useState(false)
  const [confirmDelete,setConfirmDelete]=useState(false)
  const existing=draft?items.some(t=>t.id===draft.id):false
  function open(t?:TutorTemplate){
    setConfirmDelete(false)
    setDraft(t?{...t}:{id:crypto.randomUUID(),label:'',prompt:'',phase:'all'})
  }
  function close(){setDraft(null);setConfirmDelete(false)}
  function commit(){
    if(!draft||!draft.label.trim()||!draft.prompt.trim())return
    const next={...draft,label:draft.label.trim(),prompt:draft.prompt.trim()}
    save(existing?items.map(t=>t.id===next.id?next:t):[...items,next])
    close()
  }
  return <section className="card stack tutor-template-settings">
    <div className="between tutor-template-heading">
      <h3>快捷 AI 问答模板</h3>
      <button type="button" className="link" onClick={()=>setConfirmReset(true)}>恢复默认</button>
    </div>
    <small>点击模板即可编辑。新增、修改后会同步到题目问答区。</small>
    <div className="tutor-template-grid">
      {items.map(t=><button key={t.id} type="button" className="tutor-template-card"
        aria-label={`编辑模板 ${t.label||'未命名模板'}`} onClick={()=>open(t)}>
        <span className="tutor-template-name"><strong>{t.label||'未命名模板'}</strong><Pencil size={14} aria-hidden="true"/></span>
        <small>{tutorPhaseLabels[t.phase]??'任何时候'}</small>
      </button>)}
      <button type="button" className="tutor-template-card tutor-template-add" aria-label="添加快捷问答模板" onClick={()=>open()}>
        <Plus size={22}/><small>添加</small>
      </button>
    </div>
    {draft&&<Panel title={existing?'编辑快捷问答模板':'添加快捷问答模板'} close={close}>
      <form className="stack tutor-template-editor" onSubmit={e=>{e.preventDefault();commit()}}>
        <label className="field">按钮名称<input autoFocus value={draft.label} maxLength={30} placeholder="例如：给我一个例子" onChange={e=>setDraft({...draft,label:e.target.value})}/></label>
        <label className="field">提问内容<textarea value={draft.prompt} maxLength={1500} rows={5} placeholder="填写发送给 AI 的提问内容" onChange={e=>setDraft({...draft,prompt:e.target.value})}/></label>
        <label className="field">显示时机<select value={draft.phase} onChange={e=>setDraft({...draft,phase:e.target.value as TutorTemplate['phase']})}>
          {Object.entries(tutorPhaseLabels).map(([value,label])=><option key={value} value={value}>{label}</option>)}
        </select></label>
        <div className="between tutor-template-actions">
          {existing&&<button type="button" className="link" onClick={()=>setConfirmDelete(true)}><Trash2 size={16}/>删除模板</button>}
          <div className="row">
            <button type="button" className="outline" onClick={close}>取消</button>
            <button type="submit" className="solid" disabled={!draft.label.trim()||!draft.prompt.trim()}>保存模板</button>
          </div>
        </div>
        {confirmDelete&&<div className="soft-note stack">
          <p>确定删除「{draft.label||'未命名模板'}」？</p>
          <div className="row"><button type="button" className="outline" onClick={()=>setConfirmDelete(false)}>取消删除</button><button type="button" className="danger" onClick={()=>{save(items.filter(t=>t.id!==draft.id));close()}}>确认删除</button></div>
        </div>}
      </form>
    </Panel>}
    {confirmReset&&<Panel title="恢复默认快捷模板" close={()=>setConfirmReset(false)}>
      <p>恢复默认会替换全部自定义模板。确定继续吗？</p>
      <div className="row"><button type="button" className="outline" onClick={()=>setConfirmReset(false)}>取消</button><button type="button" className="solid" onClick={()=>{save(undefined);setConfirmReset(false)}}>确认恢复</button></div>
    </Panel>}
  </section>
}

export function Settings({
  keys,
  data,
  update,
  continueGuide,
  onUpdateAssistant,
}: {
  continueGuide?: () => void
  keys: KeyProps
  data: Data
  update: (patch: Partial<Data>) => void
  onUpdateAssistant: (patch: Partial<AssistantState>) => void
}) {
  const currentTheme: ThemeId = data.theme || 'minimal-light'
  const ai: Partial<AiConfig> = data.ai || {}
  const [localCheckErr, setCheckErr] = useState('')
  const [backupMsg, setBackupMsg] = useState('')
  const [backupErr, setBackupErr] = useState('')
  const [backupBusy,setBackupBusy]=useState(false)
  const [pendingBackup,setPendingBackup]=useState<{fileName:string;data:Data}|null>(null)
  const [newProfileName, setNewProfileName] = useState('')

  const st: AssistantState = data.assistant || {}
  const themeDefault = themePersona(currentTheme)
  const resolvedPersona = resolvePersona(data)
  const userPersona = customPersona(data)
  const profiles: AiProfile[] = st.profiles?.length
    ? st.profiles
    : [{ ...ai, ...defaultProfileFromConfig(ai.apiUrl ?? DEFAULT_AI_CONFIG.apiUrl, ai.model ?? DEFAULT_AI_CONFIG.model) }]
  const activeProfileId = st.activeProfileId || profiles[0].id
  const checkTask=useAiRequest<string[]>(aiScope('model-check',activeProfileId,ai.apiUrl??DEFAULT_AI_CONFIG.apiUrl))
  const testing=checkTask.state.busy,models=checkTask.state.value??[]
  const checkMsg=!testing&&!checkTask.state.error&&models.length?`连接成功，Key 有效（已获取 ${models.length} 个模型）`:''
  const checkErr=localCheckErr||checkTask.state.error

  const updateAssistant = onUpdateAssistant

  function activate(target: AiProfile, nextAssistant: AssistantState) {
    keys.onKey(false)
    setActiveKeySlot(target.id)
    const nextAi: Partial<AiConfig> = {
      ...ai,
      apiUrl: target.apiUrl,
      model: target.model,
      temperature: target.temperature,
      frequencyPenalty: target.frequencyPenalty,
      presencePenalty: target.presencePenalty,
      rate: target.rate,
    }
    setAiConfig(nextAi)
    update({ ai: nextAi })
    updateAssistant({ profiles:nextAssistant.profiles, assistantProfileId:nextAssistant.assistantProfileId, embeddingProfileId:nextAssistant.embeddingProfileId, activeProfileId:target.id })
    resetCheck()
  }

  function switchProfile(id: string) {
    const target = profiles.find(p=>p.id===id)
    if (target && id !== activeProfileId) activate(target, { ...st, profiles })
  }

  async function addProfile() {
    const name = newProfileName.trim()
    if (!name) return
    const item: AiProfile = {
      id: 'p_' + crypto.randomUUID().slice(0, 8),
      name: name.slice(0, 24),
      apiUrl: ai.apiUrl ?? DEFAULT_AI_CONFIG.apiUrl,
      model: ai.model ?? DEFAULT_AI_CONFIG.model,
      temperature: ai.temperature,
      frequencyPenalty: ai.frequencyPenalty,
      presencePenalty: ai.presencePenalty,
      rate: ai.rate,
    }
    const nextProfiles = [...profiles, item]
    setNewProfileName('')
    activate(item, { ...st, profiles: nextProfiles })
  }

  async function removeProfile(id: string) {
    if (profiles.length <= 1 || id === 'default') return
    try {
      await saveKey('', id)
    } catch {
      setCheckErr('密钥未能清除，已保留配置。请重试。')
      return
    }
    const remaining = profiles.filter(p => p.id !== id)
    const next = {
      ...st, profiles: remaining,
      assistantProfileId: st.assistantProfileId === id ? undefined : st.assistantProfileId,
      embeddingProfileId: st.embeddingProfileId === id ? undefined : st.embeddingProfileId,
    }
    activate(remaining[0], next)
  }

  async function downloadBackup() {
    if(backupBusy)return
    setBackupErr('')
    setBackupMsg(native?'请选择系统保存位置…':'正在准备数据备份…')
    setBackupBusy(true)
    try {
      const result=await saveBackupFile(exportBackupJson(data))
      if(result.status==='cancelled') setBackupMsg('已取消导出，数据未修改。')
      else if(result.status==='saved') setBackupMsg(`已保存 ${result.fileName}（${data.banks.length} 个题库，不含 API Key）`)
      else setBackupMsg(`已发起下载 ${result.fileName}，请到浏览器下载列表查看（不含 API Key）。`)
    } catch(e) {
      setBackupMsg('')
      setBackupErr(message(e))
    } finally {setBackupBusy(false)}
  }

  async function importBackup(file?: File) {
    if (!file) return
    setBackupMsg('')
    setBackupErr('')
    setPendingBackup(null)
    try {
      const migrated = parseBackupJson(await file.text())
      setPendingBackup({ fileName: file.name, data: migrated })
    } catch (e) {
      setBackupErr(message(e))
    }
  }
  function confirmBackup() {
    if (!pendingBackup) return
    const migrated = pendingBackup.data
    const questionCount = migrated.banks.reduce((sum, bank) => sum + bank.questions.length, 0)
    update(migrated)
    setPendingBackup(null)
    setBackupMsg(
      `迁移成功：已恢复 ${migrated.banks.length} 个题库（${questionCount} 道题）、${migrated.materials?.length || 0} 份资料及相应设置`,
    )
  }
  function cancelBackup() {
    setPendingBackup(null)
    setBackupMsg('已取消恢复，当前数据未修改。')
  }
  function resetCheck() {
    checkTask.clear()
    setCheckErr('')
  }
  const updateAi = (patch: Partial<AiConfig>) => {
    if ('apiUrl' in patch) resetCheck()
    if ('apiUrl' in patch || 'model' in patch) patch.rate = undefined
    const next = { ...ai, ...patch }
    setAiConfig(next)
    const syncedProfiles = profiles.map((p) =>
      p.id === activeProfileId
        ? {
            ...p,
            apiUrl: next.apiUrl ?? DEFAULT_AI_CONFIG.apiUrl,
            model: next.model ?? DEFAULT_AI_CONFIG.model,
            temperature: next.temperature,
            frequencyPenalty: next.frequencyPenalty,
            presencePenalty: next.presencePenalty,
            rate: next.rate,
          }
        : p,
    )
    update({ ai: next })
    updateAssistant({ profiles: syncedProfiles, activeProfileId })
  }
  const parseNum = (raw: string): number | undefined => {
    const trimmed = raw.trim()
    if (!trimmed) return undefined
    const n = Number(trimmed)
    return Number.isFinite(n) ? n : undefined
  }
  async function checkConnection() {
    if (testing) return
    setCheckErr('')
    await checkTask.run(async()=>{
      const list = await testAndFetchModels(ai.apiUrl ?? DEFAULT_AI_CONFIG.apiUrl,activeProfileId)
      if (!list.length) throw Error('没有获取到可用模型，请检查接口地址与账号权限。')
      return list
    },message)
  }
  const checkButton = (
    <button
      type="button"
      id={continueGuide ? 'guide-check' : undefined}
      className={continueGuide ? 'solid' : 'outline'}
      disabled={testing || !keys.ready}
      onClick={checkConnection}
    >
      <RefreshCw size={15} />
      {testing ? '校验中…' : '校验并获取模型'}
    </button>
  )
  const checkResult = (
    <>
      {checkMsg && <p className="good" role="status">{checkMsg}。实际出题还需可用余额。</p>}
      {checkErr && <p role="alert">{checkErr}</p>}
    </>
  )
  const keyForm = <KeyForm key={activeProfileId} slot={activeProfileId} guided={!!continueGuide}
    keys={{ ...keys, onKey: value=>{ resetCheck();keys.onKey(value) } }}/>
  return (
    <div className="stack">
      {continueGuide && <section className="card stack intro-check">
        <h3><KeyRound/>填写并校验密钥</h3>
        <small>当前渠道 · {profiles.find(p=>p.id===activeProfileId)?.name}　{serviceOrigin(keys.apiUrl)}</small>
        {keyForm}
        <small>{keys.ready?'密钥已保存。':'先粘贴并保存密钥。'}校验只查询可用模型，不会发送课件。</small>
        <div className="row">
          {checkButton}
          <button type="button" className="outline" onClick={continueGuide}>
            {checkMsg?'继续导入资料':'跳过校验'}
          </button>
        </div>
        {checkResult}
        {!native&&<WebApiNotice/>}
      </section>}
      <section className="card stack">
        <h3>
          <Palette />
          界面主题风格
        </h3>
        <div className="theme-grid">
          {THEMES.filter((t) => !t.hidden || data.steinsGateUnlocked || currentTheme === t.id).map((t) => (
            <button
              key={t.id}
              data-art={t.id}
              type="button"
              className={currentTheme === t.id ? 'theme-card active' : 'theme-card'}
              aria-pressed={currentTheme === t.id}
              onClick={() => update({ theme: t.id })}
            >
              <span className="theme-scene" aria-hidden="true" />
              <span className="swatches" aria-hidden="true">
                {t.swatches.map((c, i) => (
                  <span key={i} style={{ background: c }} />
                ))}
              </span>
              <strong>{t.name}</strong>
              <small>{t.desc}</small>
            </button>
          ))}
        </div>
        <label className="row check-row">
          <input
            type="checkbox"
            checked={data.decorations !== false}
            onChange={(e) => update({ decorations: e.target.checked })}
          />
          显示角色贴纸和主题背景
        </label>
        <small>关闭后保留主题配色，隐藏插画。主题和下方偏好会自动保存在本机。</small>
      </section>
      <section className="card stack">
        <h3>作答与判题</h3>
        <label className="field">文本匹配方式（填空题）
          <select value={data.answerMatch ?? 'strict'} onChange={e => update({ answerMatch: e.target.value as AnswerMatch })}>
            {Object.entries(ANSWER_MATCHES).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </label>
        <small>仅影响文本填空；选择、判断、配对仍按正确选项判题。首字母模式仅忽略第一个英文字母的大小写。</small>
      </section>
      <TutorTemplateSettings templates={data.tutorTemplates} save={tutorTemplates=>update({tutorTemplates})}/>
      <ReadingSettings theme={currentTheme} prefs={data.reading} save={reading=>update({reading})}/>
      <div className="settings-grid">
        <section className="card stack">
          <div className="between">
            <h3>
              <KeyRound />
              AI 渠道与参数
            </h3>
            <button
              type="button"
              className="link"
              onClick={() =>
                updateAi({
                  apiUrl: DEFAULT_AI_CONFIG.apiUrl,
                  model: DEFAULT_AI_CONFIG.model,
                  materialReplyTokens: undefined,
                  temperature: undefined,
                  frequencyPenalty: undefined,
                  presencePenalty: undefined,
                })
              }
            >
              恢复默认
            </button>
          </div>
          <div className="profile-bar stack">
            <div className="row">
              <select
                aria-label="切换 AI 配置套组"
                value={activeProfileId}
                onChange={(e) => switchProfile(e.target.value)}
              >
                {profiles.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}（{p.model}）
                  </option>
                ))}
              </select>
              {activeProfileId !== 'default' && profiles.length > 1 && (
                <button
                  type="button"
                  className="icon"
                  aria-label="删除当前配置套组"
                  onClick={() => removeProfile(activeProfileId)}
                >
                  <Trash2 size={16} />
                </button>
              )}
            </div>
            <div className="row">
              <input
                type="text"
                aria-label="新配置名称"
                maxLength={24}
                placeholder="新增一套 Key 配置，如：聊天专用"
                value={newProfileName}
                onChange={(e) => setNewProfileName(e.target.value)}
              />
              <button type="button" className="outline" disabled={!newProfileName.trim()} onClick={addProfile}>
                <Plus size={15} />
                新增配置
              </button>
            </div>
          </div>
          {!continueGuide && keyForm}
          <small>
            {native
              ? '点服务商名称可切换接口和模型。切换前请删除旧密钥，再填写新服务商的密钥。'
              : '网页版使用 DeepSeek 官方服务，首次使用保留默认设置即可。'}
          </small>
          <div className="preset-pills" aria-label="快捷渠道预设">
            {CHANNEL_PRESETS.filter((p) => native || p.label === 'DeepSeek').map((p) => (
              <button
                key={p.label}
                type="button"
                className="outline"
                onClick={() => updateAi({ apiUrl: p.apiUrl, model: p.model })}
              >
                {p.label}
              </button>
            ))}
          </div>
          <label className="field">
            接口地址（API URL）
            <input
              type="url"
              readOnly={!native}
              value={ai.apiUrl ?? DEFAULT_AI_CONFIG.apiUrl}
              placeholder="https://api.deepseek.com/chat/completions 或 /v1"
              onChange={(e) => updateAi({ apiUrl: e.target.value })}
            />
            <small>这是接收密钥和 AI 请求的地址。{native ? '只填写你信任的服务商提供的地址。' : '网页版已固定，无需填写。'}</small>
          </label>
          <label className="field">
            模型名称（Model）
            <div className="row">
              <input
                type="text"
                value={ai.model ?? DEFAULT_AI_CONFIG.model}
                placeholder="例如 deepseek-flash、gpt-4o-mini"
                onChange={(e) => updateAi({ model: e.target.value })}
              />
              {!continueGuide && checkButton}
            </div>
            <small>决定由哪个 AI 回答，速度和价格可能不同。「校验并获取模型」只查询可用模型，不会发送课件。</small>
          </label>
          {!continueGuide && checkResult}
          <ReplyLimitField value={ai.materialReplyTokens} onChange={materialReplyTokens => updateAi({ materialReplyTokens })} />
          {models.length > 0 && (
            <label className="field">
              选择已获取的模型（{models.length} 个）
              <select
                value={models.includes(ai.model ?? DEFAULT_AI_CONFIG.model) ? (ai.model ?? DEFAULT_AI_CONFIG.model) : ''}
                onChange={(e) => {
                  if (e.target.value) updateAi({ model: e.target.value })
                }}
              >
                <option value="">点击从列表中选用模型…</option>
                {models.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
              <small>选中后会替换上方模型名称，下一次 AI 请求就会使用它。</small>
            </label>
          )}
          <RateSettings key={JSON.stringify([ai.apiUrl, ai.model])} rate={ai.rate} update={updateAi} />
          <small>以下三项影响 AI 的表达方式。留空使用模型默认值，部分模型可能忽略这些设置。</small>
          <div className="ai-param-grid">
            <label className="field">
              温度 (0~2)
              <input
                type="number"
                min={0}
                max={2}
                step={0.1}
                placeholder="默认"
                value={ai.temperature ?? ''}
                onChange={(e) => updateAi({ temperature: parseNum(e.target.value) })}
              />
              <small>越低越稳定，越高越灵活。提取原题时建议留空或调低。</small>
            </label>
            <label className="field">
              重复惩罚 (-2~2)
              <input
                type="number"
                min={-2}
                max={2}
                step={0.1}
                placeholder="默认"
                value={ai.frequencyPenalty ?? ''}
                onChange={(e) => updateAi({ frequencyPenalty: parseNum(e.target.value) })}
              />
              <small>正值减少用词重复，负值鼓励重复。专业术语较多时建议留空。</small>
            </label>
            <label className="field">
              话题惩罚 (-2~2)
              <input
                type="number"
                min={-2}
                max={2}
                step={0.1}
                placeholder="默认"
                value={ai.presencePenalty ?? ''}
                onChange={(e) => updateAi({ presencePenalty: parseNum(e.target.value) })}
              />
              <small>正值鼓励引入新话题，负值让回答更贴近已有话题。复习时建议留空。</small>
            </label>
          </div>
          <p className="muted">
            <ShieldCheck size={17} /> 「恢复默认」重置接口、模型、单价和上面三项参数，保留密钥与学习记录。
          </p>
        </section>
        <section className="card stack">
          <h3>
            <Sparkles />
            AI 讲解偏好
          </h3>
          <small>独立设置解题和总结方式，不改变 AI 的人设。</small>
          <label className="field">
            讲解偏好
            <textarea
              maxLength={500}
              rows={2}
              value={data.persona}
              onChange={(e) => update({ persona: e.target.value })}
            />
            <small>告诉 AI 你想怎么学，例如先举例，再分步骤解释。</small>
          </label>
          <small>长期学习习惯与备忘统一在下方高级 AI 设置的全局记忆中管理。</small>
        </section>
      </div>
      <details className="card stack advanced-ai-card">
        <summary className="ai-org-summary">
          <h3>
            <SlidersHorizontal size={18} />
            高级 AI 设置（全局人设 · 全局记忆 · 向量化检索）
          </h3>
          <small className="muted">点击展开</small>
        </summary>
        <div className="stack">
          <label className="field">
            站内 AI 助手独立渠道配置（可选）
            <select
              aria-label="站内 AI 助手渠道配置"
              value={st.assistantProfileId || ''}
              onChange={(e) => updateAssistant({ assistantProfileId: e.target.value })}
            >
              <option value="">跟随当前主 AI 配置（同 Key / 同模型）</option>
              {profiles.map((p) => (
                <option key={p.id} value={p.id}>
                  使用「{p.name}」（{p.model}）
                </option>
              ))}
            </select>
          </label>
          <small>允许站内 AI 助手使用与生题 AI 不同的 API Key 和模型，例如生题用 DeepSeek、聊天用其他模型。</small>

          <div className="soft-note stack">
            <label className="row check-row">
              <input type="checkbox" checked={personaEnabled(data)} onChange={e=>updateAssistant({globalPersonaEnabled:e.target.checked})}/>
              启用全局 AI 人设（默认开启）
            </label>
            <small>默认开启，每个支持系统提示词的 AI 请求附带生效人设，会增加少量 Token；可手动关闭。升级到新版时旧默认关闭改为开启，此后手动关闭会保留。人设只调整角色与语气，不改变判题、出题事实、规则或输出格式；讲解偏好独立。</small>
            <div className="theme-persona-preview stack">
              <div className="between"><b>当前主题预设</b><span className="badge" aria-label="当前人设来源">
                {!personaEnabled(data)?'未启用':resolvedPersona.source==='custom'?'自定义优先':resolvedPersona.source==='theme'?'主题预设生效':'无默认人设'}
              </span></div>
              {themeDefault?<><strong>{themeDefault.label}</strong><small className="theme-persona-prompt">{themeDefault.prompt}</small></>:<small>当前主题没有配置默认预设。</small>}
              <small>留空时自动跟随主题。切换主题不会修改或清空你的自定义提示词。</small>
            </div>
            <small>以下快捷模板会直接填入自定义栏：</small>
            <div className="preset-pills" aria-label="人设快捷模板">
              {PERSONA_PRESETS.map(p=><button key={p.label} data-pose={p.pose} type="button" className="outline"
                onClick={()=>updateAssistant({globalPersona:p.prompt})}>{p.label}</button>)}
            </div>
            <label className="field">人设提示词（System Prompt）
              <textarea maxLength={1500} rows={4} value={userPersona}
                placeholder="留空：自动使用当前主题预设"
                onChange={e=>updateAssistant({globalPersona:e.target.value})}/>
              <small>填写后使用自定义人设，不再叠加主题预设。清空后恢复自动跟随主题。</small>
            </label>
          </div>
          <GlobalMemorySettings data={data} profiles={profiles} updateAssistant={updateAssistant}/>
        </div>
      </details>

      <section className="card stack">
        <h3>
          <ShieldCheck />
          数据备份与版本迁移
        </h3>
        <small>
          同路径覆盖更新会自动升级数据结构并保留全部题库与笔记；若更换安装包路径、换设备或重装应用，可先导出备份再导入迁移。备份包含题库、学习进度、笔记、资料与设置，不含 API Key 和自定义字体文件；换设备后自定义字体需要重新导入。安装版使用系统文件保存位置选择。
        </small>
        <div className="row">
          <button type="button" className="outline" disabled={backupBusy} onClick={downloadBackup}>
            <Download size={15} />
            {backupBusy?'等待保存…':'导出全部数据备份'}
          </button>
          <label className="outline picker-btn">
            <Upload size={15} />
            导入备份并迁移
            <input
              type="file"
              aria-label="导入数据备份"
              accept=".json,application/json"
              onChange={(e) => {
                importBackup(e.target.files?.[0])
                e.target.value = ''
              }}
            />
          </label>
        </div>
        {backupMsg && <p className="good" role="status">{backupMsg}</p>}
        {backupErr && <p role="alert">{backupErr}</p>}
      </section>
      {pendingBackup && <Panel title="确认恢复备份" close={cancelBackup}>
        <div className="stack">
          <p>即将从「{pendingBackup.fileName}」恢复备份。</p>
          <p><strong>恢复会覆盖当前本机的学习数据与相关设置，当前内容不会与备份合并。</strong></p>
          <div className="soft-note stack">
            <span>
              备份内容：{pendingBackup.data.banks.length} 个题库（
              {pendingBackup.data.banks.reduce((sum, bank) => sum + bank.questions.length, 0)} 道题）、
              {pendingBackup.data.materials?.length || 0} 份资料
            </span>
            <span>
              当前本机：{data.banks.length} 个题库（
              {data.banks.reduce((sum, bank) => sum + bank.questions.length, 0)} 道题）、
              {data.materials?.length || 0} 份资料
            </span>
          </div>
          <small>恢复会替换题库、作答记录、错题与收藏、笔记、资料库、用量记录、AI 对话与记忆及相关设置。API Key 不包含在备份中；自定义字体文件不在备份范围，换设备后需要重新导入。</small>
          <div className="row">
            <button type="button" className="outline" onClick={cancelBackup}>取消</button>
            <button type="button" className="solid" onClick={confirmBackup}>确认恢复</button>
          </div>
        </div>
      </Panel>}
    </div>
  )
}

export function Sources({
  bank,
  q,
  answered,
  showAll = false,
}: {
  bank: Bank
  q: Question
  answered: boolean
  showAll?: boolean
}) {
  const pages = citations(q, bank.pages, answered)
  const citedIds = new Set(pages.map((p) => p.id))
  return (
    <div className="stack">
      <div className="between">
        <h3>
          <FileText />
          {pages[0]?.file?.split('/').pop() || bank.file}
        </h3>
        <span className="muted">共引用 {pages.length} 处片段</span>
      </div>
      {pages.map((p) => (
        <div className="extract" key={p.id}>
          <strong>
            {p.file && p.file + ' · '}
            {p.label}
          </strong>
          <p><StudyText field="source" text={p.text}/></p>
        </div>
      ))}
      <small>
        {bank.id === 'sample' ? '内置教学示例，课件片段为演示内容。' : '内容来自导入时保存在本机的文字片段。'}
      </small>
      {showAll && bank.pages.length > pages.length && (
        <details className="all-pages">
          <summary>
            <BookOpen size={16} /> 查看本题库全部已保存页面（{bank.pages.length} 页）
          </summary>
          <div className="stack">
            {bank.pages.map((p) => (
              <div className={citedIds.has(p.id) ? 'extract cited' : 'extract'} key={p.id}>
                <strong>
                  {p.file && p.file + ' · '}
                  {p.label}
                  {citedIds.has(p.id) && ' · 本题引用'}
                </strong>
                <p><StudyText field="source" text={p.text}/></p>
              </div>
            ))}
          </div>
        </details>
      )}
    </div>
  )
}

export function Tutor({
  bank,
  q,
  entry,
  data,
  change,
  keys,
  open,
  onToggle,
  inputRef,
}: {
  bank: Bank
  q: Question
  entry: Entry
  data: Data
  change: (patch: Partial<Entry>) => void
  keys: KeyProps
  open: boolean
  onToggle: () => void
  inputRef?: React.RefObject<HTMLInputElement | null>
}) {
  const question = bank.questions.indexOf(q)
  const scope=aiScope('tutor',accountOf(bank),question,q.stem)
  const task=useAiRequest<void>(scope)
  const imageDraft=useChatImages(scope)
  const {busy,error,pending:pendingText}=task.state
  const [input, setInput] = useState('')
  const log = useRef<HTMLDivElement>(null)
  const messages = entry.messages || []
  const expanded = open || messages.length > 0 || busy
  const lastAsk = data.usage?.find(r => r.purpose === '题目追问' && r.bankId === accountOf(bank) && r.question === question)
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight
  }, [messages.length, busy])
  async function send(override?: string) {
    const images=imageDraft.images
    const text = (override ?? input).trim() || (images.length?'请帮我检查图片中的解题过程，指出问题并解释。':'')
    if (!text || busy || imageDraft.loading || !keys.ready) return
    const pending: DialogMessage[] = [...messages, { role: 'user', content: text, ...(images.length?{images}:{}) }]
    const ok=await task.run(async()=>{
      let usageId:string|undefined
      const content = await ask(data, q, bank.pages, pending, !!entry.result, entry.draft || [], accountOf(bank), question,r=>usageId=r.id)
      change({ messages: [...pending, { role: 'assistant', content, usageId }] })
    },message,text)
    if(ok){if(!override)setInput('');imageDraft.clear()}
  }
  return (
    <section className={expanded ? 'paper tutor-card' : 'paper tutor-card collapsed'} aria-label="本题 AI 追问">
      <div className="between tutor-head">
        <button
          data-pose="chat"
          type="button"
          className="tutor-toggle"
          aria-expanded={expanded}
          onClick={onToggle}
        >
          <Sparkles size={18} />
          <strong>本题 AI 追问</strong>
          {messages.length > 0 ? (
            <span className="badge">{messages.length} 条记录</span>
          ) : (
            <small>{expanded ? '收起' : '点击展开提问'}</small>
          )}
        </button>
        {expanded && (
          <div className="row">
            <CopyContextButton
              build={() => buildQuestionContext({
                question: q,
                pages: bank.pages,
                submitted: !!entry.result,
                answers: entry.result?.values ?? entry.draft ?? [],
                messages,
                pendingQuestion: pendingText,
                inputQuestion: input,
              })}
            />
            {!!messages.length && (
              <button type="button" disabled={busy} className="link" onClick={() => {task.clear();change({ messages: [] })}}>
                清空对话
              </button>
            )}
          </div>
        )}
      </div>

      {expanded && (
        <>
          {!keys.ready && <KeyForm keys={keys} />}

          {(messages.length > 0 || busy) && (
            <div className="messages inline-messages" ref={log} aria-live="polite">
              {messages.map((m, i) => (
                <div key={i} className={`msg ${m.role}`}>
                  <div className="between msg-head"><small>{m.role === 'user' ? '我的提问' : 'AI 老师'}</small>{m.role==='assistant'&&<CopyButton text={m.content} label="复制回复"/>}</div>
                  <div className="msg-body"><ChatImages images={m.images}/><MarkdownText text={m.content} prose={m.role === 'assistant'}/></div>
                  {m.role==='assistant'&&<ReplyCost row={data.usage?.find(r=>r.id===m.usageId)}/>}
                </div>
              ))}
              {busy && pendingText && <div className="msg user pending-message"><small>我的提问</small><ChatImages images={imageDraft.images}/><p>{pendingText}</p></div>}
              {busy && (
                <div className="msg assistant waiting-message" role="status">
                  <small>AI 老师</small>
                  <p><span className="waiting-dots" aria-hidden="true"><i/><i/><i/></span>正在等待 AI 回复…</p>
                </div>
              )}
            </div>
          )}

          <div className="row tutor-chips">
            {(data.tutorTemplates??DEFAULT_TUTOR_TEMPLATES).filter(t=>t.label.trim()&&t.prompt.trim()&&(t.phase==='all'||t.phase===(entry.result?'after':'before'))).map(t=>(
              <button key={t.id} type="button" className="outline" disabled={busy} onClick={()=>{setInput(t.prompt);inputRef?.current?.focus()}}>{t.label}</button>
            ))}
          </div>

          {error && <p role="alert">{error}</p>}

          {(busy||error)&&<RequestCost row={lastAsk} />}
          <ChatImagePicker draft={imageDraft} disabled={busy} history/>
          <form
            className="row tutor-form"
            onSubmit={(e) => {
              e.preventDefault()
              send()
            }}
          >
            <input
              ref={inputRef}
              aria-label="提问内容"
              placeholder={entry.result ? '针对本题继续追问…' : '提问（提交前仅提示思路，不给最终答案）…'}
              maxLength={1500}
              value={input}
              disabled={busy}
              onChange={(e) => setInput(e.target.value)}
            />
            <button data-pose="chat" className="solid" aria-label="发送问题" disabled={(!input.trim()&&!imageDraft.images.length) || !keys.ready || busy || imageDraft.loading}>
              <Send size={18} />
              发送
            </button>
          </form>
        </>
      )}
    </section>
  )
}
