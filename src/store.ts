import type { Sim } from './model'
/** One local shift. Save each transaction atomically and retain the last good snapshot. */
const key = 'er-sim-v1'
let connection: Promise<IDBDatabase> | undefined
function db() {
  return (connection ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(key, 1)
    req.onupgradeneeded = () => req.result.createObjectStore('save')
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  }))
}
async function transaction<T>(mode: IDBTransactionMode, op: (o: IDBObjectStore) => IDBRequest): Promise<T> {
  const store = await db()
  return new Promise((resolve, reject) => {
    const tx = store.transaction('save', mode)
    const result = op(tx.objectStore('save'))
    tx.oncomplete = () => resolve(result.result)
    tx.onabort = () => reject(tx.error)
    tx.onerror = () => reject(tx.error)
  })
}
export async function load() {
  const s = await transaction<Sim | undefined>('readonly', (o) => o.get('last'))
  if (!s) return null
  if (s.version !== 1) throw Error('形式の異なるセーブです')
  s.speed = 0
  s.stopReason = ''
  return s
}
export function save(s: Sim) {
  return transaction('readwrite', (o) => o.put(s, 'last'))
}
