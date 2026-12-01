import type { DataSession } from './site-data'

/**
 * Moves a hosted site's D1 database (env.DB_OLD) into its Durable Object, a part at a time: each call of /__move copies
 * one part, in its own transaction, and remembers how far it got. The hosting runner calls it until it says done.
 * Until then the site keeps reading its D1 database and refuses changes, so nothing written during the move is lost.
 *
 * Tables go in the order their links need (a table before the tables that point to it), each by position.
 */

type Opened = Rpc.Stub<DataSession>
type MoveState = { done?: boolean; offset: number; table: number; tables: string[] }

// D1's own bookkeeping, and SQLite's. The Durable Object has its own migrations table already.
const skipped = (name: string) => name === 'd1_migrations' || name === 'sqlite_sequence' || name.startsWith('_cf_') || name.startsWith('sqlite_')

/** Tables of the D1 database, each after the tables it points to. */
async function tableOrder(old: D1Database) {
  const { results } = await old.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY rowid").all<{ name: string }>()
  const names = results.map((row) => row.name).filter((name) => !skipped(name))
  const needs = new Map<string, string[]>()
  for (const name of names) {
    const { results: links } = await old.prepare('SELECT "table" AS target FROM pragma_foreign_key_list(?)').bind(name).all<{ target: string }>()
    needs.set(name, [...new Set(links.map((link) => link.target).filter((target) => target !== name && names.includes(target)))])
  }
  const order: string[] = []
  const visit = (name: string, path: Set<string>) => {
    if (order.includes(name) || path.has(name)) return
    path.add(name)
    for (const target of needs.get(name) ?? []) visit(target, path)
    path.delete(name)
    order.push(name)
  }
  for (const name of names) visit(name, new Set())
  return order
}

/** Whether the site's data is in its Durable Object already. */
export async function moved(session: Opened) {
  const state = await session.moveState()
  return Boolean(state && (JSON.parse(state) as MoveState).done)
}

/** Copies the next part. `rows` is how many rows a part may have; tables with files go a few at a time. */
export async function moveStep(old: D1Database, session: Opened, rows = 50) {
  const saved = await session.moveState()
  const state: MoveState = saved ? JSON.parse(saved) : { offset: 0, table: 0, tables: await tableOrder(old) }
  if (state.done) return { done: true }
  if (!saved && ((await session.query({ params: [], sql: 'SELECT 1 FROM sites LIMIT 1' })) as unknown as { results: unknown[] }).results.length) throw new Error('The new store has a site already, so nothing was moved into it.')
  const table = state.tables[state.table]
  if (!table) {
    await session.finishMove(state.tables, JSON.stringify({ ...state, done: true }))
    return { done: true }
  }
  const quoted = `"${table.replaceAll('"', '""')}"`
  const { results: info } = await old.prepare('SELECT name, type FROM pragma_table_info(?)').bind(table).all<{ name: string; type: string }>()
  const here = new Set(await session.columns(table))
  const columns = info.map((column) => column.name).filter((name) => here.has(name))
  const limit = info.some((column) => /BLOB/i.test(column.type)) ? Math.max(1, Math.min(rows, 2)) : rows
  const results = columns.length ? ((await old.prepare(`SELECT ${columns.map((name) => `"${name.replaceAll('"', '""')}"`).join(', ')} FROM ${quoted} LIMIT ? OFFSET ?`).bind(limit, state.offset).raw()) as unknown[][]) : []
  // D1 gives files as lists of numbers; they go in as bytes.
  const values = results.map((row) => row.map((value) => (Array.isArray(value) ? Uint8Array.from(value as number[]) : value)))
  const next: MoveState = results.length < limit ? { ...state, offset: 0, table: state.table + 1 } : { ...state, offset: state.offset + results.length }
  await session.moveRows(table, columns, values, JSON.stringify(next))
  return { done: false, of: state.tables.length, rows: results.length, table }
}
