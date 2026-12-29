import { CapacitorSQLite, SQLiteConnection } from '@capacitor-community/sqlite'

const NAME = 'ledger'
export async function createDriver() {
  const sqlite = new SQLiteConnection(CapacitorSQLite)
  const connect = async () => {
    // A web view reload keeps the native connection, so it is picked up again rather than opened twice.
    const consistent = (await sqlite.checkConnectionsConsistency()).result
    const known = consistent && (await sqlite.isConnection(NAME, false)).result
    const connection = known ? await sqlite.retrieveConnection(NAME, false) : await sqlite.createConnection(NAME, false, 'no-encryption', 1, false)
    await connection.open()
    if ((await connection.isTransactionActive()).result) await connection.rollbackTransaction()
    return connection
  }
  let db = await connect()
  return {
    all: async (sql, values) => (await db.query(sql, values)).values ?? [],
    run: (sql, values) => db.run(sql, values, false), script: sql => db.execute(sql, false),
    begin: () => db.beginTransaction(), commit: () => db.commitTransaction(), rollback: () => db.rollbackTransaction(),
    async erase() { await db.delete(); await sqlite.closeConnection(NAME, false).catch(() => {}); db = await connect() }
  }
}
