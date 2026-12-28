import { useAiRequest } from './useAiRequest.ts'
import type { ChatImage } from '../type/assistant.ts'
import { aiScope } from '../features/ai/requestState.ts'
import { validChatImages, MAX_CHAT_IMAGES, prepareChatImage } from '../features/ai/chatImages.ts'

export function useChatImages(scope: string) {
  const task=useAiRequest<ChatImage[]>(aiScope('chat-image-draft',scope))
  const images=validChatImages(task.state.value)
  async function add(files: FileList | null) {
    if (!files?.length || task.state.busy) return
    const picked=Array.from(files)
    await task.run(async previous=>{
      const existing=validChatImages(previous)
      if (existing.length+picked.length>MAX_CHAT_IMAGES) throw Error('每次最多附加 3 张图片。')
      const next=[...existing]
      for (const file of picked) next.push(await prepareChatImage(file))
      return next
    })
  }
  return {images,loading:task.state.busy,error:task.state.error,add,
    remove:(index:number)=>{if(!task.state.busy)task.setValue(images.filter((_,i)=>i!==index))},
    clear:()=>task.clear()}
}
