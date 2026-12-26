import type { DialogMessage } from '../../core/quiz.ts'

export type ChatImage = { name: string; dataUrl: string; width: number; height: number }
export const MAX_CHAT_IMAGES = 3
const MAX_IMAGE_URL = 1_200_000
const MAX_FILE_BYTES = 15 * 1024 * 1024
const dataImage = /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/

export function validChatImages(raw: unknown): ChatImage[] {
  if (!Array.isArray(raw)) return []
  return raw.filter((a): a is ChatImage =>
    a && typeof a.name === 'string' && typeof a.dataUrl === 'string' &&
    a.dataUrl.length <= MAX_IMAGE_URL && dataImage.test(a.dataUrl) &&
    Number.isInteger(a.width) && a.width > 0 && a.width <= 2400 &&
    Number.isInteger(a.height) && a.height > 0 && a.height <= 2400
  ).slice(0,MAX_CHAT_IMAGES)
}

// Only include raster data URLs generated from locally decoded images. Newest
// images get the limited context budget; old text history remains available.
export function messagePayload(messages: DialogMessage[], allowImages = true) {
  let remaining = allowImages ? MAX_CHAT_IMAGES : 0
  return [...messages].reverse().map(m=>{
    const all = m.role === 'user' ? validChatImages(m.images) : []
    const selected = all.slice(Math.max(0,all.length-remaining))
    remaining -= selected.length
    const text = m.content + (selected.length < all.length ? '\n（较早的图片未随本次请求发送）' : '')
    return {role:m.role,content:selected.length
      ? [{type:'text',text},...selected.map(a=>({type:'image_url',image_url:{url:a.dataUrl}}))]
      : text}
  }).reverse()
}

function readDataURL(file: File): Promise<string> {
  return new Promise((resolve,reject)=>{
    const reader=new FileReader()
    reader.onload=()=>resolve(String(reader.result||''))
    reader.onerror=()=>reject(Error('图片读取失败。'))
    reader.readAsDataURL(file)
  })
}
export async function prepareChatImage(file: File): Promise<ChatImage> {
  if (!/^image\/(?:jpeg|jpg|png|webp|bmp|gif)$/i.test(file.type) && !(file.type==='' && /\.(?:jpe?g|png|webp|bmp|gif)$/i.test(file.name)))
    throw Error('请选择 JPG、PNG、WebP、BMP 或 GIF 图像。')
  if (!file.size || file.size > MAX_FILE_BYTES) throw Error('单张图片请控制在 15 MB 以内。')
  const url=await readDataURL(file)
  const image=new Image()
  image.src=url
  try { await image.decode() } catch { throw Error('图片格式无法读取，请转换成 JPG 或 PNG。') }
  if (!image.naturalWidth || !image.naturalHeight) throw Error('图片无法读取。')
  const canvas=document.createElement('canvas')
  const ctx=canvas.getContext('2d')
  if (!ctx) throw Error('图片处理不可用。')
  let scale=Math.min(1,2400/Math.max(image.naturalWidth,image.naturalHeight))
  for(let i=0;i<8;i++){
    canvas.width=Math.max(1,Math.round(image.naturalWidth*scale))
    canvas.height=Math.max(1,Math.round(image.naturalHeight*scale))
    ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height)
    ctx.drawImage(image,0,0,canvas.width,canvas.height)
    const dataUrl=canvas.toDataURL('image/jpeg',i<2?0.9:0.82)
    if(dataUrl.length<=MAX_IMAGE_URL&&dataImage.test(dataUrl))
      return {name:file.name.slice(0,120),dataUrl,width:canvas.width,height:canvas.height}
    scale *= 0.8
  }
  throw Error('图片过大，无法压缩。请裁剪后重试。')
}
