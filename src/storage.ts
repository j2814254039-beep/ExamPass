import type { Data } from './quiz.ts'
import { initialData } from './example.ts'

function open() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('exampass', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('study')
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}
export async function restore() {
  const db = await open()
  const data = await new Promise<Data>((resolve, reject) => {
    const get = db.transaction('study').objectStore('study').get('state')
    get.onsuccess = () => resolve(get.result || initialData())
    get.onerror = () => reject(get.error)
  })
  // Requests do not resume after a restart. Preserve their existence without claiming a price.
  for (const row of data.usage ?? []) if (row.status === '请求中') row.status = '已中断'
  return {
    data,
    save: (next: Data) =>
      new Promise<void>((resolve, reject) => {
        const tx = db.transaction('study', 'readwrite')
        tx.oncomplete = () => resolve()
        tx.onabort = () => reject(tx.error)
        tx.objectStore('study').put(next, 'state')
      }),
  }
}
