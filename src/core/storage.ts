import type { Bank, Data } from './quiz.ts'
import { initialData } from '../features/banks/example.ts'
import { migrateGlobalMemory, storeOf, allRecords, cleanMemory, queueRecord, type GlobalMemory } from '../features/ai/globalMemory.ts'
import { LEGACY_WORD_CACHE, normalizeDictionaryAdditions } from '../features/dictionary/dictionary.ts'

export const SCHEMA_VERSION = 5
const CONFIG_STORAGE_KEY = 'exampass_config_v1'

export type UserConfigSnapshot = Pick<
  Data,
  | 'theme'
  | 'steinsGateUnlocked'
  | 'decorations'
  | 'tutorTemplates'
  | 'answerMatch'
  | 'reading'
  | 'ai'
  | 'persona'
  | 'memory'
  | 'remember'
  | 'introDismissed'
  | 'introPage'
> & {
  assistantConfig?: {
    profiles?: NonNullable<Data['assistant']>['profiles']
    activeProfileId?: string
    assistantProfileId?: string
    globalPersonaEnabled?: boolean
    personaDefaultVersion?: 1
    globalPersona?: string
    separatePersona?: boolean
    assistantPersona?: string
    vectorEnabled?: boolean
    embeddingApiUrl?: string
    embeddingModel?: string
    embeddingDimensions?: number
    embeddingProfileId?: string
  }
}

export function extractConfig(data: Data): UserConfigSnapshot {
  const st = data.assistant
  return {
    theme: data.theme,
    steinsGateUnlocked: data.steinsGateUnlocked,
    decorations: data.decorations,
    reading: data.reading,
    answerMatch: data.answerMatch,
    tutorTemplates: data.tutorTemplates,
    ai: data.ai,
    persona: data.persona,
    memory: data.memory,
    remember: data.remember,
    introDismissed: data.introDismissed,
    introPage: data.introPage,
    assistantConfig: st
      ? {
          profiles: st.profiles,
          activeProfileId: st.activeProfileId,
          assistantProfileId: st.assistantProfileId,
          globalPersonaEnabled: st.globalPersonaEnabled !== false,
          personaDefaultVersion: 1,
          globalPersona: st.globalPersona,
          separatePersona: st.separatePersona,
          assistantPersona: st.assistantPersona,
          vectorEnabled: st.vectorEnabled,
          embeddingApiUrl: st.embeddingApiUrl,
          embeddingModel: st.embeddingModel,
          embeddingDimensions: st.embeddingDimensions,
          embeddingProfileId: st.embeddingProfileId,
        }
      : undefined,
  }
}

export function saveConfigSync(data: Data) {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(extractConfig(data)))
    }
  } catch {
    // Ignore restricted storage contexts
  }
}

export function loadConfigSync(): Partial<UserConfigSnapshot> | null {
  try {
    if (typeof localStorage === 'undefined') return null
    const raw = localStorage.getItem(CONFIG_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? (parsed as Partial<UserConfigSnapshot>) : null
  } catch {
    return null
  }
}

export function applyConfigSnapshot(data: Data, cfg: Partial<UserConfigSnapshot> | null): Data {
  if (!cfg) return data
  const { personaDefaultVersion, ...assistantConfig } = cfg.assistantConfig ?? {}
  return {
    ...data,
    ...(cfg.theme !== undefined ? { theme: cfg.theme } : {}),
    ...(cfg.steinsGateUnlocked !== undefined ? { steinsGateUnlocked: cfg.steinsGateUnlocked } : {}),
    ...(cfg.decorations !== undefined ? { decorations: cfg.decorations } : {}),
    ...(Array.isArray(cfg.tutorTemplates) ? { tutorTemplates: cfg.tutorTemplates } : {}),
    ...(cfg.answerMatch !== undefined ? { answerMatch: cfg.answerMatch } : {}),
    ...(cfg.reading !== undefined ? { reading: cfg.reading } : {}),
    ...(cfg.ai !== undefined ? { ai: cfg.ai } : {}),
    ...(typeof cfg.persona === 'string' ? { persona: cfg.persona } : {}),
    ...(typeof cfg.memory === 'string' ? { memory: cfg.memory } : {}),
    ...(typeof cfg.remember === 'boolean' ? { remember: cfg.remember } : {}),
    ...(typeof cfg.introDismissed === 'boolean' ? { introDismissed: cfg.introDismissed } : {}),
    ...(cfg.introPage !== undefined ? { introPage: cfg.introPage } : {}),
    ...(cfg.assistantConfig
      ? { assistant: { ...(data.assistant || {}), ...assistantConfig,
          // Prior snapshots recorded false even if the old default was never changed.
          // Only a snapshot saved under the new default may override the migrated switch.
          globalPersonaEnabled: personaDefaultVersion === 1
            ? assistantConfig.globalPersonaEnabled !== false
            : data.assistant?.globalPersonaEnabled !== false,
        } }
      : {}),
  }
}

export type StoredFont = { id: string; name: string; data: ArrayBuffer }

function normalizeRun(bank: Bank): Bank['run'] {
  const raw = bank.run
  if (!raw || typeof raw !== 'object') return raw
  const ids = Array.isArray(raw.ids)
    ? [...new Set(raw.ids.filter((i) => Number.isInteger(i) && i >= 0 && i < bank.questions.length))]
    : !Array.isArray(raw.ids) && bank.questions[bank.index] && !bank.entries[bank.index]?.result && bank.entries[bank.index]?.draft?.some(Boolean)
      ? [bank.index]
      : []
  if (!ids.length) return undefined
  const cursor = ids.includes(raw.cursor)
    ? raw.cursor
    : ids.find((i) => !bank.entries[i]?.result) ?? ids[0]
  return {
    ...raw,
    ids,
    cursor,
    label: typeof raw.label === 'string' && raw.label.trim() ? raw.label : '未完成练习',
    section: typeof raw.section === 'string' && raw.section ? raw.section : 'all',
  }
}

function normalizeRounds(raw: unknown): Bank['rounds'] {
  if (!Array.isArray(raw)) return undefined
  return raw
    .filter((item): item is NonNullable<Bank['rounds']>[number] =>
      Boolean(item && typeof item === 'object' && typeof (item as { id?: unknown }).id === 'string'),
    )
    .map((round) => {
      const uids = Array.isArray(round.uids)
        ? [...new Set(round.uids.filter((uid): uid is string => typeof uid === 'string' && !!uid))]
        : undefined
      return { ...round, items: Array.isArray(round.items) ? round.items : [], ...(uids?.length ? { uids } : {}) }
    })
}

function migrateLegacyStudyMemo(data:Data):Data{
  if(!data.remember||!data.memory?.trim())return data
  const content=cleanMemory(data.memory,800),s=storeOf(data.assistant,data.ai?.apiUrl)
  let globalMemory=s
  const characters=Array.from(content)
  for(let i=0;i<characters.length;i+=220){
    const id='legacy-study-memo-'+i
    if(!allRecords(globalMemory).some(r=>r.id===id))globalMemory=queueRecord(globalMemory,{id,kind:'manual',content:characters.slice(i,i+220).join(''),at:Date.now(),purpose:'旧学习备忘'})
  }
  // Keep the source value in backup, disable the separate legacy injection.
  return {...data,remember:false,assistant:{...data.assistant,globalMemory}}
}
export function migrateData(raw: unknown): Data {
  const fallback = initialData()
  if (!raw || typeof raw !== 'object') return { ...fallback, schemaVersion: SCHEMA_VERSION }
  const src = raw as Partial<Data>
  const banks: Bank[] = Array.isArray(src.banks)
    ? src.banks
        .filter((b): b is Bank => Boolean(b && typeof b === 'object' && Array.isArray((b as Bank).questions)))
        .map((b) => {
          const bank: Bank = {
            ...b,
            id: typeof b.id === 'string' && b.id ? b.id : crypto.randomUUID(),
            name: typeof b.name === 'string' && b.name ? b.name : '未命名题库',
            file: typeof b.file === 'string' ? b.file : '',
            pages: Array.isArray(b.pages) ? b.pages : [],
            questions: Array.isArray(b.questions) ? b.questions : [],
            review: Array.isArray(b.review) ? b.review : [],
            entries: b.entries && typeof b.entries === 'object' ? b.entries : {},
            index: typeof b.index === 'number' && Number.isFinite(b.index) ? b.index : 0,
            notes: Array.isArray(b.notes) ? b.notes : undefined,
            annotations: b.annotations && typeof b.annotations === 'object' ? b.annotations : undefined,
          }
          return {
            ...bank,
            run: normalizeRun(bank),
            rounds: normalizeRounds(b.rounds),
          }
        })
    : fallback.banks

  // Old versions stored a cursor and draft but no selected range. Recover only
  // that unfinished question, without inventing a submission or a timestamp.
  if((src.schemaVersion??1)<3){
    for(const bank of banks){
      const i=bank.index
      const current=bank.entries[i]
      if(!bank.run && bank.questions[i] && !current?.result && current?.draft?.some(Boolean)){
        bank.run={id:crypto.randomUUID(),section:bank.questions[i].section||'all',label:'继续未提交的题目',cursor:i,ids:[i]}
      }
    }
  }

  const active =
    typeof src.active === 'string' && (!banks.length || banks.some((b) => b.id === src.active))
      ? src.active
      : banks[0]?.id || ''

  const usage = Array.isArray(src.usage)
    ? src.usage.map((row) => (row && row.status === '请求中' ? { ...row, status: '已中断' as const } : row))
    : undefined

  const reading = src.reading && typeof src.reading === 'object'
    ? {
        ...src.reading,
        customColors: Array.isArray(src.reading.customColors) ? src.reading.customColors : undefined,
        customFonts: Array.isArray(src.reading.customFonts) ? src.reading.customFonts : undefined,
      }
    : undefined

  const assistant = src.assistant && typeof src.assistant === 'object'
    ? {
        ...src.assistant,
        profiles: Array.isArray(src.assistant.profiles) ? src.assistant.profiles : undefined,
        globalMemory: migrateGlobalMemory(src.assistant, src.ai?.apiUrl),
        globalPersonaEnabled: (src.schemaVersion ?? 1) < 5 ? true : src.assistant.globalPersonaEnabled !== false,
        globalPersona: typeof src.assistant.globalPersona === 'string' ? src.assistant.globalPersona : src.ai?.systemPrompt || src.assistant.assistantPersona || '',
        memories: undefined,
        sessions: Array.isArray(src.assistant.sessions) ? src.assistant.sessions : undefined,
      }
    : { globalMemory: migrateGlobalMemory(), globalPersonaEnabled: true, globalPersona: src.ai?.systemPrompt || '' }

  return migrateLegacyStudyMemo({
    ...fallback,
    ...src,
    schemaVersion: SCHEMA_VERSION,
    banks,
    active,
    persona: typeof src.persona === 'string' ? src.persona : fallback.persona,
    memory: typeof src.memory === 'string' ? src.memory : '',
    remember: typeof src.remember === 'boolean' ? src.remember : fallback.remember,
    materials: Array.isArray(src.materials) ? src.materials : [],
    dictionaryAdditions: normalizeDictionaryAdditions(src.dictionaryAdditions),
    usage,
    reading,
    assistant,
  })
}

export function exportBackupJson(data: Data): string {
  const payload = {
    app: 'ExamPass',
    schemaVersion: SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    data: { ...data, schemaVersion: SCHEMA_VERSION },
  }
  return JSON.stringify(payload, null, 2)
}

export function parseBackupJson(text: string): Data {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    throw Error('备份文件不是有效的 JSON 格式。')
  }
  const isRecord = (value: unknown): value is Record<string, unknown> =>
    !!value && typeof value === 'object' && !Array.isArray(value)
  if (!isRecord(parsed)) throw Error('备份文件内容无效。')
  // Keep previously accepted unwrapped snapshots only when the study data is identifiable.
  const legacy = !('app' in parsed) && typeof parsed.active === 'string' && Array.isArray(parsed.banks)
  const candidate = legacy ? parsed : parsed.app === 'ExamPass' ? parsed.data : undefined
  if (!isRecord(candidate)) throw Error('这不是本应用导出的备份文件，请检查是否选错文件。')
  const version = parsed.schemaVersion ?? candidate.schemaVersion ?? (legacy ? 1 : undefined)
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) {
    throw Error('备份文件缺少有效的版本信息，无法恢复。')
  }
  if (version > SCHEMA_VERSION || (typeof candidate.schemaVersion === 'number' && candidate.schemaVersion > SCHEMA_VERSION)) {
    throw Error('备份文件来自更新版本的应用，请先升级后再恢复。')
  }
  if (!Array.isArray(candidate.banks)) {
    throw Error('备份文件中未找到题库数据，请检查是否选错文件。')
  }
  const validPage = (p: unknown) => isRecord(p) && typeof p.id === 'string' && typeof p.text === 'string'
  const validQuestion = (q: unknown) => isRecord(q) && typeof q.stem === 'string' && Array.isArray(q.options)
    && isRecord(q.source) && Array.isArray(q.source.refs)
    && isRecord(q.answer) && Array.isArray(q.answer.values)
    && isRecord(q.explanation) && typeof q.explanation.text === 'string'
  if (!candidate.banks.every((bank) => isRecord(bank) && Array.isArray(bank.questions)
      && bank.questions.every(validQuestion) && (bank.pages === undefined || (Array.isArray(bank.pages) && bank.pages.every(validPage))))) {
    throw Error('备份文件中的题库数据损坏，当前数据未修改。')
  }
  const questionCount = candidate.banks.reduce(
    (sum, bank) => sum + (bank.questions as unknown[]).length,
    0,
  )
  if (candidate.materials !== undefined && (!Array.isArray(candidate.materials) ||
      !candidate.materials.every(m => isRecord(m) && Array.isArray(m.pages) && m.pages.every(validPage)))) {
    throw Error('备份文件中的资料数据损坏，当前数据未修改。')
  }
  const materialCount = Array.isArray(candidate.materials) ? candidate.materials.length : 0
  if (!questionCount && !materialCount) {
    throw Error('备份文件中没有可恢复的题目或资料，当前数据未修改。')
  }
  return migrateData(candidate)
}

let dbPromise: Promise<IDBDatabase> | null = null
function open() {
  if (!dbPromise) {
    dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('exampass', 3)
      request.onupgradeneeded = () => {
        const db = request.result
        if (!db.objectStoreNames.contains('study')) db.createObjectStore('study')
        if (!db.objectStoreNames.contains('fonts')) db.createObjectStore('fonts')
        if (!db.objectStoreNames.contains('memory-text')) db.createObjectStore('memory-text')
        if (!db.objectStoreNames.contains('memory-vector')) db.createObjectStore('memory-vector')
      }
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => {
        dbPromise = null
        reject(request.error)
      }
    })
  }
  return dbPromise
}

export async function saveFontBinary(id: string, name: string, data: ArrayBuffer) {
  const db = await open()
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction('fonts', 'readwrite')
    tx.oncomplete = () => resolve()
    tx.onabort = () => reject(tx.error)
    tx.objectStore('fonts').put({ id, name, data } satisfies StoredFont, id)
  })
}

export async function deleteFontBinary(id: string) {
  const db = await open()
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction('fonts', 'readwrite')
    tx.oncomplete = () => resolve()
    tx.onabort = () => reject(tx.error)
    tx.objectStore('fonts').delete(id)
  })
}

export async function loadAllFontBinaries(): Promise<StoredFont[]> {
  const db = await open()
  return new Promise<StoredFont[]>((resolve, reject) => {
    const req = db.transaction('fonts').objectStore('fonts').getAll()
    req.onsuccess = () => resolve((req.result as StoredFont[]) || [])
    req.onerror = () => reject(req.error)
  })
}

export async function restore() {
  const db = await open()
  // The two independent memory stores are read in the same transaction as study data.
  const [snapshot, textSide, vectorSide] = await new Promise<[any,any,any]>((resolve, reject) => {
    const tx = db.transaction(['study','memory-text','memory-vector'])
    const study = tx.objectStore('study').get('state')
    const text = tx.objectStore('memory-text').get('records')
    const vector = tx.objectStore('memory-vector').get('records')
    tx.oncomplete = () => resolve([study.result,text.result,vector.result])
    tx.onabort = () => reject(tx.error)
  })
  let raw: unknown = snapshot
  if(snapshot?._memoryStores===true && snapshot.assistant?.globalMemory){
    const { _memoryStores, ...rest } = snapshot
    const meta=rest.assistant.globalMemory
    raw={...rest,assistant:{...rest.assistant,globalMemory:{...meta,
      text:textSide?.entries??[],vectors:vectorSide?.entries??[],pending:vectorSide?.pending??[],
      stagedVectors:vectorSide?.staged??[],
      ...(meta.undo?{undo:{...meta.undo,text:textSide?.undo??[],vectors:vectorSide?.undo??[],pending:vectorSide?.undoPending??[]}}:{}),
      ...(!textSide||!vectorSide?{error:'记忆存储读取不完整，已保留可读取的数据，请检查或恢复备份。'}:{}),
    }}}
  }
  const base = raw ? migrateData(raw) : { ...initialData(), schemaVersion: SCHEMA_VERSION }
  let legacy = {}
  try { legacy = normalizeDictionaryAdditions(JSON.parse(localStorage.getItem(LEGACY_WORD_CACHE) || '{}')) } catch {}
  const hasLegacy = Object.keys(legacy).length > 0
  const data = migrateLegacyStudyMemo(applyConfigSnapshot({
    ...base, dictionaryAdditions: { ...legacy, ...base.dictionaryAdditions },
  }, loadConfigSync()))
  let last:GlobalMemory|undefined
  const save = (next: Data) => {
    saveConfigSync(next)
    const m=storeOf(next.assistant,next.ai?.apiUrl)
    const meta:GlobalMemory={...m,text:[],vectors:[],pending:[],stagedVectors:undefined,
      ...(m.undo?{undo:{...m.undo,text:[],vectors:[],pending:[]}}:{})}
    return new Promise<void>((resolve,reject)=>{
      const tx=db.transaction(['study','memory-text','memory-vector'],'readwrite')
      tx.oncomplete=()=>{last=m;resolve()}
      tx.onabort=()=>reject(tx.error)
      // Stable array references avoid rewriting a large frozen vector library on
      // ordinary text-mode edits, usage records, or unrelated UI settings.
      if(!last||last.text!==m.text||last.undo?.text!==m.undo?.text)
        tx.objectStore('memory-text').put({entries:m.text,undo:m.undo?.text},'records')
      if(!last||last.vectors!==m.vectors||last.pending!==m.pending||last.stagedVectors!==m.stagedVectors||
        last.undo?.vectors!==m.undo?.vectors||last.undo?.pending!==m.undo?.pending)
        tx.objectStore('memory-vector').put({entries:m.vectors,pending:m.pending,staged:m.stagedVectors,undo:m.undo?.vectors,undoPending:m.undo?.pending},'records')
      tx.objectStore('study').put({...next,assistant:{...next.assistant,globalMemory:meta},schemaVersion:SCHEMA_VERSION,_memoryStores:true},'state')
    })
  }
  // Persist migrated schema silently if upgraded from an older version
  if (hasLegacy) {
    try {
      await save(data)
      localStorage.removeItem(LEGACY_WORD_CACHE)
    } catch {
      // Keep the old cache until the durable migration succeeds.
    }
  } else if (raw && (raw as Partial<Data>).schemaVersion !== SCHEMA_VERSION) {
    save(data).catch(() => {})
  }
  return { data, save }
}
