// Drafts: websites people try out on tktf.at before they have an account. One Worker answers for all of them, each at
// an address of its own (<id><DRAFT_SUFFIX>, such as abc…-try.tktf.at) with a Durable Object of its own. A draft can
// only be opened with its private link, shows nothing to visitors, and is gone after a week unless it is kept.
import { sessionOf, siteDatabase } from './data-client'
import { claimSite } from './owner'
import type { Env } from './types'

const week = 7 * 24 * 60 * 60 * 1000
const alphabet = 'abcdefghijkmnpqrstuvwxyz23456789'
const letters = (bytes: Uint8Array) => [...bytes].map((byte) => alphabet[byte % alphabet.length]).join('')

// The second half of an id proves that we made it, so made-up addresses never create anything.
async function proof(env: Env, half: string) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(`draft:${env.DRAFT_KEY}`), { hash: 'SHA-256', name: 'HMAC' }, false, ['sign'])
  return letters(new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(half))).slice(0, 14))
}
function sameText(a: string, b: string) {
  if (a.length !== b.length) return false
  let diff = 0
  for (let index = 0; index < a.length; index++) diff |= a.charCodeAt(index) ^ b.charCodeAt(index)
  return diff === 0
}
const realId = async (env: Env, id: string) => /^[a-z0-9]{28}$/.test(id) && sameText(await proof(env, id.slice(0, 14)), id.slice(14))
// No site's name holds an underscore, so a draft's data can never be a site's.
const dataOf = (env: Env, id: string) => siteDatabase(env.SITE_DATA!, `draft_${id}`, undefined, env.DATA_JURISDICTION)
const gone = (status: number) => new Response(status === 410 ? 'This draft is no longer here.' : 'Not found', { headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' }, status })

/** Prepares a visit to a draft, or answers it. Returns null when the visit may go on, with env.DB set. */
export async function visitDraft(env: Env, request: Request): Promise<Response | null> {
  const url = new URL(request.url)
  const suffix = env.DRAFT_SUFFIX ?? ''
  if (!env.SITE_DATA || !suffix || (env.DRAFT_KEY ?? '').length < 32 || !url.hostname.endsWith(suffix)) return gone(404)
  const id = url.hostname.slice(0, -suffix.length)
  if (id === 'new') return manageDrafts(env, request, url)
  // What runs a React page's app. Shopify code made from a draft loads it from here (its <base> is the draft).
  if (url.pathname === '/we-live.js' && request.method === 'GET') return env.ASSETS.fetch(request)
  if (!(await realId(env, id))) return gone(404)
  // Only the editor, its previews and the photos on the page. No email, webhooks, Claude links, shop or public pages.
  const allowed = /^\/owner\/[a-z0-9-]{20,60}(\/(download|shopify|editor|preview|files)(\/|$)|\/?$)/.test(url.pathname) || (/^\/media\/\d+(\.\w+)?$/.test(url.pathname) && request.method === 'GET') || (/^\/look\/[0-9a-z]{1,10}-[0-9a-f]{32}(\/[a-z0-9-]+){0,2}\/?$/.test(url.pathname) && request.method === 'GET')
  if (!allowed) return gone(404)
  env.DB = dataOf(env, id)
  env.draft = id
  if (!(await env.DB.prepare('SELECT 1 FROM sites LIMIT 1').first())) {
    // Its week is over: what opening it has just made again goes too.
    await (await sessionOf(env.DB)!).erase()
    return gone(410)
  }
  // Taking the files home comes with an account: tktf.at keeps the draft then.
  if (/^\/owner\/[^/]+\/(download|shopify)\/?$/.test(url.pathname) && !(await (await sessionOf(env.DB)!).kept())) return Response.json({ error: 'keep' }, { headers: { 'Cache-Control': 'no-store' }, status: 403 })
  return null
}

/** What only tktf.at may ask: a new draft, keeping one, or erasing one. */
async function manageDrafts(env: Env, request: Request, url: URL) {
  const given = /^Bearer\s+(\S+)$/i.exec(request.headers.get('authorization') ?? '')?.[1] ?? ''
  if (request.method !== 'POST' || !sameText(given, env.DRAFT_KEY!)) return gone(404)
  const body = (await request.json().catch(() => ({}))) as { id?: unknown; language?: unknown }
  if (url.pathname === '/create') {
    const half = letters(crypto.getRandomValues(new Uint8Array(14)))
    const id = half + (await proof(env, half))
    env.DB = dataOf(env, id)
    const code = await claimSite(env, body.language === 'th' || body.language === 'de' ? body.language : 'en')
    const until = Date.now() + week
    await (await sessionOf(env.DB)!).expireAt(until)
    return Response.json({ code, id, origin: `${url.protocol}//${id}${env.DRAFT_SUFFIX}${url.port ? `:${url.port}` : ''}`, until })
  }
  if (typeof body.id !== 'string' || !(await realId(env, body.id))) return Response.json({ problem: 'bad id' }, { status: 400 })
  const session = (await sessionOf(dataOf(env, body.id)))!
  if (url.pathname === '/keep') {
    await session.expireAt(null)
    return Response.json({ kept: true })
  }
  if (url.pathname === '/erase') {
    await session.erase()
    return Response.json({ erased: true })
  }
  return gone(404)
}
