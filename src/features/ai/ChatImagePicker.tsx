import { Camera, ImagePlus, X } from 'lucide-react'
import { useAiRequest } from './useAiRequest.ts'
import { aiScope } from './requestState.ts'
import { MAX_CHAT_IMAGES, prepareChatImage, validChatImages, type ChatImage } from './chatImages.ts'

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

export function ChatImages({images,onRemove,disabled=false}:{images?:ChatImage[];onRemove?:(index:number)=>void;disabled?:boolean}) {
  const safe=validChatImages(images)
  if(!safe.length)return null
  return <div className="chat-image-list">{safe.map((img,i)=><div className="chat-image-item" key={i}>
    <img src={img.dataUrl} alt={'图片附件 '+(i+1)} loading="lazy"/>
    {onRemove&&<button type="button" className="chat-image-remove icon" aria-label={'移除图片 '+(i+1)} disabled={disabled} onClick={()=>onRemove(i)}><X size={15}/></button>}
    <small>{img.name}</small>
  </div>)}</div>
}

export function ChatImagePicker({draft,disabled=false,history=false}:{draft:ReturnType<typeof useChatImages>;disabled?:boolean;history?:boolean}) {
  const inactive=disabled||draft.loading||draft.images.length>=MAX_CHAT_IMAGES
  const select=(e:React.ChangeEvent<HTMLInputElement>)=>{void draft.add(e.target.files);e.target.value=''}
  return <div className="chat-image-picker stack">
    <ChatImages images={draft.images} onRemove={draft.remove} disabled={disabled||draft.loading}/>
    <div className="row chat-image-tools">
      <label className={'outline chat-image-pick'+(inactive?' disabled':'')}><ImagePlus size={16}/>添加图片
        <input aria-label="添加图片" type="file" accept="image/jpeg,image/png,image/webp,image/bmp,image/gif" multiple disabled={inactive} onChange={select}/>
      </label>
      {/Android|iPhone|iPad/i.test(navigator.userAgent)&&<label className={'outline chat-image-pick'+(inactive?' disabled':'')}><Camera size={16}/>拍照
        <input aria-label="拍照" type="file" accept="image/*" capture="environment" disabled={inactive} onChange={select}/>
      </label>}
      {draft.loading?<small role="status">正在处理图片…</small>:<small className="muted">{draft.images.length}/3 · 发送才调用 AI，图片可能增加费用。{history&&'续问最多携带最近 3 张图。'}</small>}
    </div>
    {draft.error&&<p role="alert">{draft.error}</p>}
  </div>
}
