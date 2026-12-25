/** UI-independent request snapshots. Pending work survives component unmounts.
 * This is session memory only: never serialize active requests or API keys. */
export type AiRequestState<T> = {
  busy: boolean
  value?: T
  error?: string
  pending?: string
  progress?: string
}
const idle: AiRequestState<never> = { busy: false }
const states = new Map<string, AiRequestState<unknown>>()
const listeners = new Map<string, Set<() => void>>()
export const aiScope = (...parts: (string|number|undefined)[]) => JSON.stringify(parts)
export function getAiRequest<T>(key: string): AiRequestState<T> {
  return (states.get(key) ?? idle) as AiRequestState<T>
}
export function subscribeAiRequest(key: string, notify: () => void) {
  const set = listeners.get(key) ?? new Set()
  set.add(notify)
  listeners.set(key, set)
  return () => {set.delete(notify);if (!set.size) listeners.delete(key)}
}
function publish<T>(key: string, snapshot: AiRequestState<T>) {
  states.delete(key)
  states.set(key, snapshot)
  for (const fn of listeners.get(key) ?? []) fn()
  // Bound completed transient summaries, but never evict running or visible tasks.
  if (states.size > 150) for (const [id, value] of states) {
    if (states.size <= 150) break
    if (!value.busy && !listeners.has(id) && id !== key) states.delete(id)
  }
}
export function clearAiRequest(key: string) {
  if (getAiRequest(key).busy) return false
  states.delete(key)
  for (const fn of listeners.get(key) ?? []) fn()
  return true
}
export function setAiRequestValue<T>(key: string, value: T) {
  publish(key, {...getAiRequest<T>(key), value})
}
export async function runAiRequest<T>(
  key: string, work: (previous: T|undefined, progress: (text:string)=>void)=>Promise<T>,
  formatError: (error:unknown)=>string = error=>error instanceof Error ? error.message : String(error),
  pending?: string,
): Promise<boolean> {
  const previous = getAiRequest<T>(key)
  if (previous.busy) return false
  // Claim synchronously, before awaiting or yielding to a React render.
  publish(key, { busy:true, value:previous.value, pending })
  try {
    const value = await work(previous.value, progress=>publish(key,{...getAiRequest<T>(key),progress}))
    publish(key,{busy:false,value})
    return true
  } catch (error) {
    publish(key,{busy:false,value:previous.value,error:formatError(error)})
    return false
  }
}
