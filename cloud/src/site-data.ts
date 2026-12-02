import { DurableObject, RpcTarget } from 'cloudflare:workers'
import { migrations } from './migrations'

/**
 * A hosted site's database, kept in a Durable Object instead of a D1 database. A free Cloudflare account has room for
 * ten D1 databases but any number of Durable Objects, so tktf.at can host more than a handful of sites. Each site has
 * its own object, with its own SQLite file, so one site's data never shares a table with another's.
 *
 * The site's own code still talks to it as if it were D1 (see data-client.ts): each visit opens one session here, which
 * Cloudflare counts as one request however many queries it runs.
 *
 * The object also keeps the site's timer: an alarm that asks the site to run its timed jobs, about every 15 minutes
 * while there is something to do, and a few times a day otherwise. So hosted sites need no cron trigger, of which a free
 * account has only five.
 */

type Row = Record<string, unknown>
export type DataStatement = { params: unknown[]; raw?: boolean; sql: string }
export type DataResult = {
  columns: string[]
  meta: { changes: number; changed_db: boolean; duration: number; last_row_id: number; rows_read: number; rows_written: number }
  results: Row[] | unknown[][]
}

const minute = 60_000
/** While there is work waiting: the same rhythm as a site's own cron trigger. */
export const busyEvery = 15 * minute
/** With nothing waiting: still a few times a day, for the daily clean-ups. */
export const idleEvery = 6 * 60 * minute
// Writes to these tables make work for the timer (sending news, retrying webhooks, releasing unpaid card orders,
// running schedules), so they bring the next run forward.
const timedTables = /\b(INSERT\s+INTO|UPDATE|REPLACE\s+INTO)\s+"?(campaigns|webhook_deliveries|orders|automations|subscribers)\b/i

/**
 * The object of one site. tktf.at keeps them in the EU (DATA_JURISDICTION "eu"), like its D1 databases were; a local
 * test server has no jurisdictions.
 */
export function siteStub(namespace: DurableObjectNamespace<SiteData>, key: string, jurisdiction?: string) {
  const id = jurisdiction === 'eu' || jurisdiction === 'fedramp' ? namespace.jurisdiction(jurisdiction).idFromName(key) : namespace.idFromName(key)
  return namespace.get(id)
}

/** D1 stores true and false as 1 and 0, while the Durable Object's SQLite would store the words. */
function bindable(value: unknown) {
  if (value === true) return 1
  if (value === false) return 0
  if (value === undefined) throw new TypeError("D1_TYPE_ERROR: Type 'undefined' not supported for value 'undefined'")
  if (value instanceof ArrayBuffer) return value
  if (ArrayBuffer.isView(value)) return value.buffer.slice(value.byteOffset, value.byteOffset + value.byteLength)
  return value as SqlStorageValue
}

export class SiteData extends DurableObject {
  private nextAlarm: number | null = null
  // Erased while still running: its tables are made again if it is asked for anything more.
  private bare = false

  constructor(ctx: DurableObjectState, env: unknown) {
    super(ctx, env as never)
    ctx.blockConcurrencyWhile(async () => {
      this.migrate()
      this.nextAlarm = await ctx.storage.getAlarm()
    })
  }

  private get sql() {
    return this.ctx.storage.sql
  }

  /** Brings the tables up to date with this release, each migration once and whole, like `wrangler d1 migrations apply`. */
  private migrate() {
    this.sql.exec('CREATE TABLE IF NOT EXISTS d1_migrations (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT UNIQUE, applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL)')
    this.sql.exec('CREATE TABLE IF NOT EXISTS _site_data (name TEXT PRIMARY KEY, value TEXT NOT NULL)')
    const done = new Set(this.sql.exec<{ name: string }>('SELECT name FROM d1_migrations').toArray().map((row) => row.name))
    for (const [name, text] of migrations) {
      if (done.has(name)) continue
      this.ctx.storage.transactionSync(() => {
        this.sql.exec(text).toArray()
        this.sql.exec('INSERT INTO d1_migrations (name) VALUES (?)', name)
      })
    }
    if (!this.state('tick_key')) {
      const key = [...crypto.getRandomValues(new Uint8Array(32))].map((byte) => byte.toString(16).padStart(2, '0')).join('')
      this.setState('tick_key', key)
    }
  }

  state(name: string) {
    return this.sql.exec<{ value: string }>('SELECT value FROM _site_data WHERE name = ?', name).toArray()[0]?.value ?? null
  }

  setState(name: string, value: string | null) {
    if (value === null) this.sql.exec('DELETE FROM _site_data WHERE name = ?', name)
    else this.sql.exec('INSERT INTO _site_data (name, value) VALUES (?, ?) ON CONFLICT (name) DO UPDATE SET value = excluded.value', name, value)
  }

  /** One statement, with what D1 would say about it. */
  runOne(statement: DataStatement): DataResult {
    const started = Date.now()
    const cursor = this.sql.exec(statement.sql, ...statement.params.map(bindable))
    const results = statement.raw ? [...cursor.raw()] : cursor.toArray()
    const written = cursor.rowsWritten
    const after = written ? this.sql.exec<{ changes: number; last: number }>('SELECT changes() AS changes, last_insert_rowid() AS last').one() : null
    if (written && timedTables.test(statement.sql)) this.soon()
    return {
      columns: cursor.columnNames,
      meta: { changes: Number(after?.changes ?? 0), changed_db: written > 0, duration: Date.now() - started, last_row_id: Number(after?.last ?? 0), rows_read: cursor.rowsRead, rows_written: written },
      results,
    }
  }

  /** Several statements as one: all of them, or none if one fails, like D1's batch. */
  runBatch(statements: DataStatement[]) {
    return this.ctx.storage.transactionSync(() => statements.map((statement) => this.runOne(statement)))
  }

  /** A session for one visit. `origin` is where the site answers, for the timer to call. */
  open(origin?: string) {
    this.ready()
    if (origin && /^https:\/\/[a-z0-9.-]+$/.test(origin) && this.state('origin') !== origin) this.setState('origin', origin)
    if (this.state('origin') && this.nextAlarm === null) this.schedule(Date.now() + busyEvery)
    return new DataSession(this)
  }

  /** Brings the timer's next run to within 15 minutes, when a write made work for it. */
  private soon() {
    const at = Date.now() + busyEvery
    if (this.state('origin') && (this.nextAlarm === null || this.nextAlarm > at)) this.schedule(at)
  }

  schedule(at: number) {
    this.nextAlarm = at
    this.ctx.storage.setAlarm(at).catch((error) => console.error('The timer could not be set', error))
  }

  /** The timer: asks the site to run its timed jobs, and it says when it next needs to. */
  async alarm() {
    this.nextAlarm = null
    const expires = Number(this.state('expires') ?? 0)
    if (expires) {
      if (Date.now() >= expires) await this.erase()
      else this.schedule(expires)
      return
    }
    const origin = this.state('origin')
    if (!origin) return
    const now = Date.now()
    let next = now + busyEvery
    try {
      const answer = await fetch(`${origin}/__tick`, { headers: { authorization: `Bearer ${this.state('tick_key')}` }, method: 'POST' })
      const said = answer.ok ? ((await answer.json()) as { next?: unknown }).next : null
      if (typeof said === 'number' && Number.isFinite(said)) next = Math.min(Math.max(said, now + minute), now + idleEvery)
      else console.error(`The site's timed jobs answered ${answer.status}`)
    } catch (error) {
      console.error('The site could not be reached for its timed jobs', error)
    }
    // A write during the run may have asked for an earlier one already.
    if (this.nextAlarm === null || this.nextAlarm > next) this.schedule(next)
  }

  /** Everything this site had, gone: for a site that is deleted. */
  async erase() {
    this.nextAlarm = null
    await this.ctx.storage.deleteAlarm()
    await this.ctx.storage.deleteAll()
    this.bare = true
  }

  private ready() {
    if (!this.bare) return
    this.bare = false
    this.migrate()
  }

  /**
   * Adds one part of a table to a holding table, and remembers how far the move got, together, so a failed part can
   * simply be tried again. Tables may point to each other both ways, so the rows only go in their real tables at the end.
   */
  moveRows(table: string, columns: string[], rows: unknown[][], state: string) {
    const name = (text: string) => `"${text.replaceAll('"', '""')}"`
    const holding = name(`_move_${table}`)
    const insert = `INSERT INTO ${holding} (${columns.map(name).join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`
    return this.ctx.storage.transactionSync(() => {
      if (columns.length) this.sql.exec(`CREATE TABLE IF NOT EXISTS ${holding} AS SELECT * FROM ${name(table)} WHERE 0`)
      for (const row of rows) this.sql.exec(insert, ...row.map(bindable))
      this.setState('move', state)
      return rows.length
    })
  }

  /** Puts every held row in its real table at once, with the links between them checked once at the end. */
  finishMove(tables: string[], state: string) {
    const name = (text: string) => `"${text.replaceAll('"', '""')}"`
    const held = new Set(this.sql.exec<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE '\\_move\\_%' ESCAPE '\\'").toArray().map((row) => row.name))
    this.ctx.storage.transactionSync(() => {
      this.sql.exec('PRAGMA defer_foreign_keys = ON')
      for (const table of tables) {
        const holding = `_move_${table}`
        if (!held.has(holding)) continue
        const columns = this.sql.exec<{ name: string }>('SELECT name FROM pragma_table_info(?)', holding).toArray().map((row) => name(row.name)).join(', ')
        this.sql.exec(`INSERT INTO ${name(table)} (${columns}) SELECT ${columns} FROM ${name(holding)}`)
        this.sql.exec(`DROP TABLE ${name(holding)}`)
      }
      this.setState('move', state)
    })
  }

  /** A draft's last day: it is erased then. null keeps it. */
  async expireAt(at: number | null) {
    this.setState('expires', at === null ? null : String(at))
    if (at !== null) return this.schedule(at)
    this.nextAlarm = null
    await this.ctx.storage.deleteAlarm()
  }

  /** Runs SQL the hosting runner sends, such as the owner row of a new site. */
  runSql(sql: string) {
    this.ready()
    return this.ctx.storage.transactionSync(() => this.sql.exec(sql).rowsWritten)
  }
}

/** What one visit of the site uses: queries, and the few things only the hosting needs. Not billed per call. */
export class DataSession extends RpcTarget {
  constructor(private data: SiteData) {
    super()
  }

  query(statement: DataStatement) {
    return this.data.runOne(statement)
  }

  batch(statements: DataStatement[]) {
    return this.data.runBatch(statements)
  }

  /** Whether a call to /__tick really comes from this site's timer. */
  tickKeyIs(given: string) {
    const key = this.data.state('tick_key') ?? ''
    if (!key || given.length !== key.length) return false
    let diff = 0
    for (let index = 0; index < key.length; index++) diff |= key.charCodeAt(index) ^ given.charCodeAt(index)
    return diff === 0
  }

  // Only drafts (draft.ts) use these two.
  expireAt(at: number | null) {
    return this.data.expireAt(at)
  }

  erase() {
    return this.data.erase()
  }

  kept() {
    return this.data.state('expires') === null
  }

  // Moving a site's D1 database in here: see data-move.ts.
  moveState() {
    return this.data.state('move')
  }

  columns(table: string) {
    return this.data.runOne({ params: [table], sql: 'SELECT name FROM pragma_table_info(?)' }).results.map((row) => String((row as Row).name))
  }

  /** One part of a table moved in, with how far the move got. */
  moveRows(table: string, columns: string[], rows: unknown[][], state: string) {
    return this.data.moveRows(table, columns, rows, state)
  }

  finishMove(tables: string[], state: string) {
    return this.data.finishMove(tables, state)
  }
}
