/**
 * Creates what appwrite/schema.ts describes, and resets permissions on what already exists.
 * It never deletes anything. Run by the integrator: npm run appwrite:provision
 */
import { Functions, Storage, TablesDB } from 'node-appwrite'
import { DATABASE_ID } from '../shared/appwrite-ids.ts'
import { adminClient, exists } from './connect.ts'
import { BUCKET_SCHEMAS, FUNCTION_SCHEMAS, TABLE_SCHEMAS } from './schema.ts'

const client = adminClient()
const db = new TablesDB(client)
const storage = new Storage(client)
const functions = new Functions(client)

if (!(await exists(db.get({ databaseId: DATABASE_ID })))) {
  await db.create({ databaseId: DATABASE_ID, name: 'ClinScribe' })
  console.log(`Created database ${DATABASE_ID}`)
}

for (const table of TABLE_SCHEMAS) {
  const { tableId, name, permissions, rowSecurity, columns, indexes } = table
  const ids = { databaseId: DATABASE_ID, tableId }
  if (!(await exists(db.getTable(ids)))) {
    await db.createTable({ ...ids, name, permissions, rowSecurity, columns, indexes })
    console.log(`Created table ${tableId}`)
    continue
  }
  await db.updateTable({ ...ids, name, permissions, rowSecurity })
  const live = await db.listColumns(ids)
  const present = new Set(live.columns.map((c) => (c as { key: string }).key))
  const missing = columns.filter((c) => !present.has(c.key)).map((c) => c.key)
  if (missing.length) console.warn(`WARNING: table ${tableId} lacks columns: ${missing.join(', ')}. Add them by hand.`)
  console.log(`Updated permissions on table ${tableId}`)
}

for (const bucket of BUCKET_SCHEMAS) {
  const found = await exists(storage.getBucket({ bucketId: bucket.bucketId }))
  await (found ? storage.updateBucket(bucket) : storage.createBucket(bucket))
  console.log(`${found ? 'Updated' : 'Created'} bucket ${bucket.bucketId}`)
}

for (const { secrets: _secrets, ...fn } of FUNCTION_SCHEMAS) {
  const found = await exists(functions.get({ functionId: fn.functionId }))
  await (found ? functions.update(fn) : functions.create(fn))
  console.log(`${found ? 'Updated' : 'Created'} function ${fn.functionId}`)
}
