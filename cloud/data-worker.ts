import { copyDraft } from './src/draft-copy'
import { SiteData, siteStub } from './src/site-data'

/**
 * The Worker that keeps the data of every site tktf.at hosts, one Durable Object per site (see src/site-data.ts). The
 * sites reach their own object through a binding to this Worker's SiteData class. Here, only the hosting runner may ask
 * anything, with DATA_KEY: the SQL that sets up a new site's owner, the pages of the draft it starts from, and erasing a
 * deleted site's data.
 */
export { SiteData }

type DataEnv = { DATA_JURISDICTION?: string; DATA_KEY?: string; SITE_DATA: DurableObjectNamespace<SiteData> }

const SLUG = /^[a-z][a-z0-9-]{1,30}[a-z0-9]$/

function sameText(a: string, b: string) {
  if (a.length !== b.length) return false
  let diff = 0
  for (let index = 0; index < a.length; index++) diff |= a.charCodeAt(index) ^ b.charCodeAt(index)
  return diff === 0
}

export default {
  async fetch(request: Request, env: DataEnv) {
    const url = new URL(request.url)
    const key = env.DATA_KEY ?? ''
    const given = /^Bearer\s+(\S+)$/i.exec(request.headers.get('authorization') ?? '')?.[1] ?? ''
    if (request.method !== 'POST' || key.length < 32 || !sameText(given, key)) return new Response('Not found', { status: 404 })
    const body = (await request.json().catch(() => ({}))) as { draft?: unknown; site?: unknown; sql?: unknown }
    if (typeof body.site !== 'string' || !SLUG.test(body.site) || body.site.includes('--')) return Response.json({ problem: 'bad site' }, { status: 400 })
    const site = siteStub(env.SITE_DATA, body.site, env.DATA_JURISDICTION)
    if (url.pathname === '/sql' && typeof body.sql === 'string' && body.sql.length <= 100_000) return Response.json({ written: await site.runSql(body.sql) })
    if (url.pathname === '/copy' && typeof body.draft === 'string' && /^[a-z0-9]{28}$/.test(body.draft)) {
      const copied = await copyDraft(siteStub(env.SITE_DATA, `draft_${body.draft}`, env.DATA_JURISDICTION), site)
      return Response.json(copied, { status: copied.problem ? 409 : 200 })
    }
    if (url.pathname === '/erase') {
      await site.erase()
      return Response.json({ erased: true })
    }
    return new Response('Not found', { status: 404 })
  },
} satisfies ExportedHandler<DataEnv>
