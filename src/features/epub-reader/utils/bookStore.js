// 阅读记录一键续读：把书籍内容（ArrayBuffer）按书缓存在 IndexedDB 里。
// 点记录时直接取出重开，不用重新选文件；缓存失败（配额满等）只降级为「需重新选文件」。

const DB_NAME = 'epub-reader'
const STORE = 'books'

function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1)
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE)) {
        req.result.createObjectStore(STORE, { keyPath: 'key' })
      }
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

export async function putBookBuffer(key, buf) {
  try {
    const db = await openDb()
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite')
      tx.objectStore(STORE).put({ key, buf, ts: Date.now() })
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
    })
    db.close()
  } catch { /* 缓存失败时静默：不影响本次阅读 */ }
}

export async function getBookBuffer(key) {
  try {
    const db = await openDb()
    const buf = await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readonly')
      const req = tx.objectStore(STORE).get(key)
      req.onsuccess = () => resolve(req.result ? req.result.buf : null)
      req.onerror = () => reject(req.error)
    })
    db.close()
    return buf || null
  } catch {
    return null
  }
}

export async function deleteBookBuffer(key) {
  try {
    const db = await openDb()
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite')
      tx.objectStore(STORE).delete(key)
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
    })
    db.close()
  } catch { /* 忽略 */ }
}
