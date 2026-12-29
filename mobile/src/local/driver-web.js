// Browser preview only: SQLite compiled to WebAssembly, saved to IndexedDB after each change.
import initSqlJs from 'sql.js'
import wasmUrl from 'sql.js/dist/sql-wasm.wasm?url'

const store = (mode, work) => new Promise((resolve, reject) => {
  const open = indexedDB.open('ledgerly-preview', 1)
  open.onupgradeneeded = () => open.result.createObjectStore('files')
  open.onerror = () => reject(open.error)
  open.onsuccess = () => {
    const tx = open.result.transaction('files', mode)
    const request = work(tx.objectStore('files'))
    tx.oncomplete = () => { open.result.close(); resolve(request.result) }
    tx.onerror = () => reject(tx.error)
  }
})
export async function createDriver() {
  const SQL = await initSqlJs({ locateFile: () => wasmUrl })
  let db = new SQL.Database(await store('readonly', s => s.get('main')))
  let changed = false
  const all = async (sql, values) => {
    const statement = db.prepare(sql)
    try { statement.bind(values); const rows = []; while (statement.step()) rows.push(statement.getAsObject()); return rows } finally { statement.free() }
  }
  const script = async sql => { db.exec(sql) }
  return {
    all, script, run: async (sql, values) => { db.run(sql, values); changed = true },
    begin: () => script('BEGIN'), commit: () => script('COMMIT'), rollback: () => script('ROLLBACK'),
    async saved() {
      if (!changed) return
      changed = false
      await store('readwrite', s => s.put(db.export(), 'main'))
      db.exec('PRAGMA foreign_keys = ON;') // export() reopens the database, which resets this
    },
    async erase() { db.close(); db = new SQL.Database(); await store('readwrite', s => s.delete('main')) }
  }
}
