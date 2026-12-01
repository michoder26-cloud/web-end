import { siteStub, type DataResult, type DataSession, type DataStatement, type SiteData } from './site-data'

/**
 * A site kept in a Durable Object (site-data.ts), seen through D1's own interface, so the rest of the site's code does
 * not need to know where its data lives. The session opens at the first query, so a visit that needs no data costs
 * nothing, and every later query of the visit rides in the same session, which Cloudflare bills as one request.
 */

type Opened = Rpc.Stub<DataSession>
type Session = { open: () => Promise<Opened> }

const asD1 = (result: DataResult) => ({ meta: result.meta, results: result.results, success: true as const })

class Statement {
  constructor(
    private session: Session,
    readonly sql: string,
    readonly params: unknown[] = [],
  ) {}

  bind(...params: unknown[]) {
    return new Statement(this.session, this.sql, params)
  }

  statement(raw = false): DataStatement {
    return { params: this.params, raw, sql: this.sql }
  }

  private async send(raw = false) {
    return (await (await this.session.open()).query(this.statement(raw))) as DataResult
  }

  async first<T = Record<string, unknown>>(column?: string): Promise<T | null> {
    const row = ((await this.send()).results as Record<string, unknown>[])[0]
    if (!row) return null
    if (column === undefined) return row as T
    if (!(column in row)) throw new Error(`D1_COLUMN_NOTFOUND: Column not found (${column})`)
    return row[column] as T
  }

  async all() {
    return asD1(await this.send())
  }

  async run() {
    return asD1(await this.send())
  }

  async raw(options?: { columnNames?: boolean }) {
    const result = await this.send(true)
    return options?.columnNames ? [result.columns, ...(result.results as unknown[][])] : (result.results as unknown[][])
  }
}

/** A D1-shaped database whose queries go to `open`'s session. */
export function sessionDatabase(open: () => Promise<Opened>): D1Database {
  let opening: Promise<Opened> | null = null
  const session: Session = { open: () => (opening ??= open()) }
  const database = {
    prepare: (sql: string) => new Statement(session, sql),
    async batch(statements: Statement[]) {
      if (!statements.length) return []
      const results = (await (await session.open()).batch(statements.map((one) => one.statement()))) as DataResult[]
      return results.map(asD1)
    },
    async exec(sql: string) {
      const result = (await (await session.open()).query({ params: [], sql })) as DataResult
      return { count: 1, duration: result.meta.duration }
    },
    // The site's own session, for the few things only hosting asks of it (its timer key, moving a D1 database in).
    session: () => session.open(),
  }
  return database as unknown as D1Database
}

/** The session behind a database made by sessionDatabase, or null for a real D1 database. */
export const sessionOf = (database: D1Database) => ((database as unknown as { session?: () => Promise<Opened> }).session?.() ?? null)

/** The site's data in its Durable Object: env.SITE_DATA and env.SITE_KEY, with SITE_ORIGIN where its timer calls it. */
export function siteDatabase(namespace: DurableObjectNamespace<SiteData>, key: string, origin?: string, jurisdiction?: string) {
  return sessionDatabase(() => siteStub(namespace, key, jurisdiction).open(origin) as unknown as Promise<Opened>)
}
