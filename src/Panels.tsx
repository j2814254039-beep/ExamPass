import {CopyButton} from './CopyText.tsx'
import {MarkdownText} from './MarkdownText.tsx'
import { ReadingSettings, StudyText } from './Reading.tsx'
import { useEffect, useRef, useState } from 'react'
import { X, FileText, KeyRound, Send, Trash2, ShieldCheck, Sparkles, BookOpen, Palette, RefreshCw, Wallet, Download, Upload, Plus, SlidersHorizontal } from 'lucide-react'
import { defaultProfileFromConfig, type AiProfile, type AssistantState, type MemoryItem } from './assistant.ts'
import { exportBackupJson, parseBackupJson } from './storage.ts'
import { saveBackupFile } from './backup.ts'
import { ApiGuide, serviceOrigin } from './ApiGuide.tsx'
import { RateSettings, RequestCost } from './UsageView.tsx'
import { accountOf } from './usage.ts'
import { citations, DEFAULT_AI_CONFIG, THEMES, ANSWER_MATCHES, DEFAULT_TUTOR_TEMPLATES, type TutorTemplate, type AnswerMatch, type AiConfig, type ThemeId } from './quiz.ts'
import type { Data, Question, Bank, Entry, DialogMessage } from './quiz.ts'
import { saveKey, hasKey, ask, native, setAiConfig, setActiveKeySlot, testAndFetchModels, createEmbedding } from './ai.ts'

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
  e instanceof Error && !/[a-z]{8}/i.test(e.message.replace(/DeepSeek/gi, ''))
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

export function Settings({
  keys,
  data,
  update,
  continueGuide,
}: {
  continueGuide?: () => void
  keys: KeyProps
  data: Data
  update: (patch: Partial<Data>) => void
}) {
  const currentTheme: ThemeId = data.theme || 'minimal-light'
  const ai: Partial<AiConfig> = data.ai || {}
  const [testing, setTesting] = useState(false)
  const [models, setModels] = useState<string[]>([])
  const [checkMsg, setCheckMsg] = useState('')
  const [checkErr, setCheckErr] = useState('')
  const [backupMsg, setBackupMsg] = useState('')
  const [backupErr, setBackupErr] = useState('')
  const [backupBusy,setBackupBusy]=useState(false)
  const [newProfileName, setNewProfileName] = useState('')
  const [newMemText, setNewMemText] = useState('')
  const [memBusy, setMemBusy] = useState(false)
  const [embKeyRaw, setEmbKeyRaw] = useState('')
  const [embKeyReady, setEmbKeyReady] = useState(false)
  const checkId = useRef(0)

  useEffect(() => {
    hasKey('embedding')
      .then(setEmbKeyReady)
      .catch(() => setEmbKeyReady(false))
  }, [])

  const st: AssistantState = data.assistant || {}
  const profiles: AiProfile[] = st.profiles?.length
    ? st.profiles
    : [{ ...ai, ...defaultProfileFromConfig(ai.apiUrl ?? DEFAULT_AI_CONFIG.apiUrl, ai.model ?? DEFAULT_AI_CONFIG.model) }]
  const activeProfileId = st.activeProfileId || profiles[0].id

  const updateAssistant = (patch: Partial<AssistantState>) => {
    update({ assistant: { ...st, ...patch } })
  }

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
    update({ ai: nextAi, assistant: { ...nextAssistant, activeProfileId: target.id } })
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

  async function addMemoryManual() {
    const text = newMemText.trim()
    if (!text || memBusy) return
    setMemBusy(true)
    try {
      const vector = st.vectorEnabled
        ? await createEmbedding(text, {
            model: st.embeddingModel || 'text-embedding-3-small',
            apiUrl: st.embeddingApiUrl,
            dimensions: st.embeddingDimensions,
            slot: st.embeddingProfileId || 'embedding',
          })
        : undefined
      const item: MemoryItem = {
        id: crypto.randomUUID().slice(0, 8),
        content: text.slice(0, 240),
        source: 'manual',
        at: Date.now(),
        ...(vector ? { vector } : {}),
      }
      updateAssistant({ memories: [item, ...(st.memories || [])] })
      setNewMemText('')
    } finally {
      setMemBusy(false)
    }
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
    try {
      const migrated = parseBackupJson(await file.text())
      update(migrated)
      setBackupMsg(
        `迁移成功：已恢复 ${migrated.banks.length} 个题库、${migrated.materials?.length || 0} 份资料及全部标注与设置`,
      )
    } catch (e) {
      setBackupErr(message(e))
    }
  }
  function resetCheck() {
    checkId.current++
    setTesting(false)
    setModels([])
    setCheckMsg('')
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
    update({ ai: next, assistant: { ...st, profiles: syncedProfiles, activeProfileId } })
  }
  const parseNum = (raw: string): number | undefined => {
    const trimmed = raw.trim()
    if (!trimmed) return undefined
    const n = Number(trimmed)
    return Number.isFinite(n) ? n : undefined
  }
  async function checkConnection() {
    if (testing) return
    const id = ++checkId.current
    setTesting(true)
    setModels([])
    setCheckMsg('')
    setCheckErr('')
    try {
      const list = await testAndFetchModels(ai.apiUrl ?? DEFAULT_AI_CONFIG.apiUrl)
      if (id !== checkId.current) return
      if (!list.length) throw Error('没有获取到可用模型，请检查接口地址与账号权限。')
      setModels(list)
      setCheckMsg(`连接成功，Key 有效（已获取 ${list.length} 个模型）`)
    } catch (e) {
      if (id === checkId.current) setCheckErr(message(e))
    } finally {
      if (id === checkId.current) setTesting(false)
    }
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
      <section className="card stack">
        <div className="between"><h3>快捷 AI 问答模板</h3><button className="link" onClick={()=>update({tutorTemplates:undefined})}>恢复默认</button></div>
        {(data.tutorTemplates??DEFAULT_TUTOR_TEMPLATES).map(t=>{
          const edit=(patch:Partial<TutorTemplate>)=>update({tutorTemplates:(data.tutorTemplates??DEFAULT_TUTOR_TEMPLATES).map(x=>x.id===t.id?{...x,...patch}:x)})
          return <div key={t.id} className="card stack">
            <label className="field">按钮名称<input value={t.label} maxLength={30} onChange={e=>edit({label:e.target.value})}/></label>
            <label className="field">提问内容<textarea value={t.prompt} maxLength={1500} onChange={e=>edit({prompt:e.target.value})}/></label>
            <label className="field">显示时机<select value={t.phase} onChange={e=>edit({phase:e.target.value as TutorTemplate['phase']})}><option value="before">答题前</option><option value="after">答题后</option><option value="all">任何时候</option></select></label>
            <button className="link" onClick={()=>update({tutorTemplates:(data.tutorTemplates??DEFAULT_TUTOR_TEMPLATES).filter(x=>x.id!==t.id)})}>删除模板</button>
          </div>
        })}
        <button className="outline" onClick={()=>update({tutorTemplates:[...(data.tutorTemplates??DEFAULT_TUTOR_TEMPLATES),{id:crypto.randomUUID(),label:'新模板',prompt:'',phase:'all'}]})}>添加快捷问答模板</button>
      </section>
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
            AI 人设提示词与备忘
          </h3>
          <small>以下内容只用于题目旁的「问 AI」。选择模板会替换下方的人设，你可以继续编辑。</small>
          <div className="preset-pills" aria-label="人设快捷模板">
            {PERSONA_PRESETS.map((p) => (
              <button
                key={p.label}
                data-pose={p.pose}
                type="button"
                className="outline"
                onClick={() => updateAi({ systemPrompt: p.prompt })}
              >
                {p.label}
              </button>
            ))}
          </div>
          <label className="field">
            人设提示词（System Prompt）
            <textarea
              maxLength={1500}
              rows={4}
              placeholder="例如：你是一位傲娇但耐心的指导老师，讲解清晰并偶尔吐槽我的粗心。"
              value={ai.systemPrompt || ''}
              onChange={(e) => updateAi({ systemPrompt: e.target.value })}
            />
            <small>设定 AI 的角色和语气，例如让它像耐心的助教一样讲题。</small>
          </label>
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
          <label className="row check-row">
            <input
              type="checkbox"
              checked={data.remember}
              onChange={(e) => update({ remember: e.target.checked })}
            />
            问 AI 时附上我的学习备忘
          </label>
          <small>开启后，每次追问都会发送备忘。关闭后仍保留在本机，点「清空备忘」可删除。</small>
          {data.remember && (
            <label className="field">
              学习备忘
              <textarea
                value={data.memory}
                maxLength={800}
                placeholder="例如，我常把栈和队列的操作顺序弄混。"
                onChange={(e) => update({ memory: e.target.value })}
              />
              <small>写下容易弄混的知识点，让 AI 重点解释。不要填写密码或隐私信息。</small>
            </label>
          )}
          {data.memory && (
            <button className="link" onClick={() => update({ memory: '' })}>
              清空备忘
            </button>
          )}
        </section>
      </div>
      <details className="card stack advanced-ai-card">
        <summary className="ai-org-summary">
          <h3>
            <SlidersHorizontal size={18} />
            高级 AI 设置（多套人设 · 共享记忆 · 向量化检索）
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

          <label className="row check-row">
            <input
              type="checkbox"
              checked={!!st.separatePersona}
              onChange={(e) => updateAssistant({ separatePersona: e.target.checked })}
            />
            聊天助手与刷题答疑使用不同人设（共享记忆与用户画像）
          </label>
          {st.separatePersona && (
            <label className="field">
              站内聊天助手专属人设（System Prompt）
              <textarea
                rows={3}
                maxLength={1500}
                placeholder="例如：你是轻松幽默的学习搭子，平时聊天风趣，但刷题答疑依然保持上面的严谨导师人设。"
                value={st.assistantPersona || ''}
                onChange={(e) => updateAssistant({ assistantPersona: e.target.value })}
              />
            </label>
          )}

          <div className="soft-note stack">
            <label className="row check-row">
              <input
                type="checkbox"
                checked={!!st.vectorEnabled}
                onChange={(e) => updateAssistant({ vectorEnabled: e.target.checked })}
              />
              启用记忆向量化检索（Embedding，高级可选）
            </label>
            <small className="muted">
              向量化的作用：将学习记忆与提问转化为语义向量，通过余弦相似度精准召回意思相近的记忆（即使措辞不同也能命中），适合长期积累大量学习记录；开启后每次新增记忆或助手提问会额外调用一次
              Embeddings 接口。关闭时使用免费的本地关键词匹配，零额外消耗。
            </small>
            {st.vectorEnabled && (
              <div className="stack">
                <div className="preset-pills" aria-label="Embedding 快捷预设">
                  <button
                    type="button"
                    className="outline"
                    onClick={() =>
                      updateAssistant({
                        embeddingApiUrl: 'https://api.siliconflow.cn/v1/embeddings',
                        embeddingModel: 'BAAI/bge-m3',
                      })
                    }
                  >
                    硅基流动 BGE-M3
                  </button>
                  <button
                    type="button"
                    className="outline"
                    onClick={() =>
                      updateAssistant({
                        embeddingApiUrl: 'https://api.openai.com/v1/embeddings',
                        embeddingModel: 'text-embedding-3-small',
                      })
                    }
                  >
                    OpenAI
                  </button>
                  <button
                    type="button"
                    className="outline"
                    onClick={() =>
                      updateAssistant({
                        embeddingApiUrl: 'http://127.0.0.1:11434/v1/embeddings',
                        embeddingModel: 'nomic-embed-text',
                      })
                    }
                  >
                    本地 Ollama
                  </button>
                </div>
                <label className="field">
                  Embedding 接口地址（API URL）
                  <input
                    type="url"
                    value={st.embeddingApiUrl || ''}
                    placeholder="例如 https://api.siliconflow.cn/v1/embeddings 或 .../v1"
                    onChange={(e) => updateAssistant({ embeddingApiUrl: e.target.value })}
                  />
                </label>
                <label className="field">
                  Embedding 模型名称
                  <input
                    type="text"
                    value={st.embeddingModel || 'text-embedding-3-small'}
                    placeholder="例如 BAAI/bge-m3、text-embedding-3-small"
                    onChange={(e) => updateAssistant({ embeddingModel: e.target.value })}
                  />
                </label>
                <label className="field">
                  向量维度（Dimensions，可选）
                  <input
                    type="number"
                    min={64}
                    max={8192}
                    step={64}
                    value={st.embeddingDimensions ?? ''}
                    placeholder="留空使用模型默认，如 512 / 1024 / 1536"
                    onChange={(e) => {
                      const raw = e.target.value.trim()
                      const n = raw ? Math.round(Number(raw)) : undefined
                      updateAssistant({
                        embeddingDimensions: n && Number.isFinite(n) && n > 0 ? n : undefined,
                      })
                    }}
                  />
                </label>
                <label className="field">
                  Embedding 密钥来源
                  <select
                    aria-label="Embedding 密钥来源"
                    value={st.embeddingProfileId || 'embedding'}
                    onChange={(e) => updateAssistant({ embeddingProfileId: e.target.value })}
                  >
                    <option value="embedding">独立 Embedding API Key</option>
                    {profiles.map((p) => (
                      <option key={p.id} value={p.id}>
                        复用配置「{p.name}」的密钥
                      </option>
                    ))}
                  </select>
                </label>
                {(!st.embeddingProfileId || st.embeddingProfileId === 'embedding') && (
                  <div className="row">
                    <input
                      type="password"
                      autoComplete="off"
                      aria-label="独立 Embedding API Key"
                      placeholder={embKeyReady ? '已设置 Embedding Key（输入新密钥替换）' : '输入独立 Embedding API Key'}
                      value={embKeyRaw}
                      onChange={(e) => setEmbKeyRaw(e.target.value)}
                    />
                    <button
                      type="button"
                      className="outline"
                      disabled={!embKeyRaw.trim()}
                      onClick={async () => {
                        await saveKey(embKeyRaw, 'embedding')
                        setEmbKeyReady(true)
                        setEmbKeyRaw('')
                      }}
                    >
                      保存
                    </button>
                    {embKeyReady && (
                      <button
                        type="button"
                        className="icon"
                        aria-label="删除 Embedding Key"
                        onClick={async () => {
                          await saveKey('', 'embedding')
                          setEmbKeyReady(false)
                        }}
                      >
                        <Trash2 size={15} />
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="stack">
            <div className="between">
              <strong>共享记忆与用户画像（{(st.memories || []).length} 条记忆）</strong>
              {st.userProfile?.summary && (
                <button
                  type="button"
                  className="link"
                  onClick={() => updateAssistant({ userProfile: undefined })}
                >
                  清空画像
                </button>
              )}
            </div>
            {st.userProfile?.summary ? (
              <div className="soft-note stack">
                <small>
                  <b>当前用户画像：</b>
                  {st.userProfile.summary}
                </small>
                {st.userProfile.style && (
                  <small>
                    <b>适配风格：</b>
                    {st.userProfile.style}
                  </small>
                )}
                {st.userProfile.weaknesses && (
                  <small>
                    <b>关注薄弱点：</b>
                    {st.userProfile.weaknesses}
                  </small>
                )}
              </div>
            ) : (
              <small className="muted">与站内 AI 助手交流后会自动生成并更新你的学习画像，主动调整教学风格。</small>
            )}
            <div className="row">
              <input
                type="text"
                aria-label="手动添加学习记忆"
                maxLength={240}
                placeholder="手动记一条长期偏好，如：我是大三软工，喜欢先看结论再看推导"
                value={newMemText}
                onChange={(e) => setNewMemText(e.target.value)}
              />
              <button type="button" className="outline" disabled={!newMemText.trim() || memBusy} onClick={addMemoryManual}>
                {memBusy ? '保存中…' : '添加记忆'}
              </button>
            </div>
            {(st.memories || []).length > 0 && (
              <div className="stack">
                {(st.memories || []).slice(0, 12).map((m) => (
                  <div key={m.id} className="between soft-note">
                    <small>
                      {m.content}
                      {m.vector?.length ? ' · 已向量化' : ''}
                    </small>
                    <button
                      type="button"
                      className="link"
                      aria-label="删除记忆"
                      onClick={() =>
                        updateAssistant({ memories: (st.memories || []).filter((x) => x.id !== m.id) })
                      }
                    >
                      删除
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </details>

      <section className="card stack">
        <h3>
          <ShieldCheck />
          数据备份与版本迁移
        </h3>
        <small>
          同路径覆盖更新会自动升级数据结构并保留全部题库与笔记；若更换安装包路径、换设备或重装应用，可先导出备份再一键导入迁移（不含 API Key）。安装版会弹出系统文件保存位置选择。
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
                <p>{p.text}</p>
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
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [pendingText,setPendingText]=useState('')
  const [error, setError] = useState('')
  const log = useRef<HTMLDivElement>(null)
  const messages = entry.messages || []
  const expanded = open || messages.length > 0 || busy
  const question = bank.questions.indexOf(q)
  const lastAsk = data.usage?.find(r => r.purpose === '题目追问' && r.bankId === accountOf(bank) && r.question === question)
  useEffect(() => {
    setError('')
  }, [bank.id, q.stem])
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight
  }, [messages.length, busy])
  async function send(override?: string) {
    const text = (override ?? input).trim()
    if (!text || busy) return
    const pending: DialogMessage[] = [...messages, { role: 'user', content: text }]
    setBusy(true)
    setPendingText(text)
    setError('')
    try {
      const content = await ask(data, q, bank.pages, pending, !!entry.result, entry.draft || [], accountOf(bank), bank.questions.indexOf(q))
      change({ messages: [...pending, { role: 'assistant', content }] })
      if (!override) setInput('')
    } catch (e) {
      setError(message(e))
    } finally {
      setBusy(false)
      setPendingText('')
    }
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
        {expanded && !!messages.length && (
          <button disabled={busy} className="link" onClick={() => change({ messages: [] })}>
            清空对话
          </button>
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
                  <div className="msg-body">{m.role==='assistant'?<MarkdownText text={m.content}/>:m.content}</div>
                </div>
              ))}
              {busy && pendingText && <div className="msg user pending-message"><small>我的提问</small><p>{pendingText}</p></div>}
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

          <RequestCost row={lastAsk} />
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
            <button data-pose="chat" className="solid" aria-label="发送问题" disabled={!input.trim() || !keys.ready || busy}>
              <Send size={18} />
              发送
            </button>
          </form>
        </>
      )}
    </section>
  )
}
