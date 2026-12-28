import { useCallback, useSyncExternalStore } from 'react'
import {
  subscribeAiRequest,
  getAiRequest,
  runAiRequest,
  clearAiRequest,
  setAiRequestValue,
} from '../features/ai/requestState.ts'

export function useAiRequest<T>(key:string) {
  const subscribe=useCallback((notify:()=>void)=>subscribeAiRequest(key,notify),[key])
  const getSnapshot=useCallback(()=>getAiRequest<T>(key),[key])
  const state=useSyncExternalStore(subscribe,getSnapshot,getSnapshot)
  return {
    state,
    run:(work:(previous:T|undefined,progress:(text:string)=>void)=>Promise<T>,formatError?:(e:unknown)=>string,pending?:string)=>runAiRequest(key,work,formatError,pending),
    clear:()=>clearAiRequest(key),
    setValue:(value:T)=>setAiRequestValue(key,value),
  }
}

/** Session draft fields that must remain available while an OCR task runs. */
export function useAiSessionValue<T>(key:string,initial:T):[T,(next:T|((previous:T)=>T))=>void] {
  const task=useAiRequest<T>(key)
  return [
    task.state.value??initial,
    next=>setAiRequestValue(key,typeof next==='function'?(next as (previous:T)=>T)(getAiRequest<T>(key).value??initial):next),
  ]
}
