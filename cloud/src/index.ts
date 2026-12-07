import { isCopyPage, renderCopy } from './copying'
import { siteShop } from './shopify-link'
import { visitDraft } from './draft'
import { buildRoom, drawRoom } from './files-page'
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js'

import { handleAccount } from './account'
import { handleAdmin } from './admin'
import { handleApi } from './api'
import { getCustomer } from './auth'
import { runAutomations, runSchedules } from './automations'
import { adminDesk, allows, handleOffice, ownerDesk, staffEntry } from './cms'
import type { Desk } from './cms'
import { loadPageRecords, receiveRecord } from './data'
import { loadTableBlocks } from './table-block'
import { tellOwnerAboutEntry } from './email'
import { validateEntry } from './forms'
import { guidedStart, noteClaude, notePhone } from './first-steps'
import { endTestMode, testModeLanguage, withTestBanner } from './test-mode'
import { cagedHeaders, copyHeaders, escapeHtml, html, notFound, privateHeaders, securityHeaders, see } from './http'
import { loadItems, showImage } from './items'
import { alternates, extraLanguages, keepLanguage, languageName, localizePage, localizeSite, mainLanguage, siteLanguages } from './languages'
import { createMcpServer } from './mcp'
import { addSubscriber, handleNewsLink, runNews, siteSignature } from './news'
import { followRedirect } from './moving'
import { browserWords, officeText } from './office-words'
import { claimSite, getSite, isOwner, setupPage, shell } from './owner'
import { outline } from './html-tree'
import { drawWithReact, viaReact } from './react-page'
import { renderPage, type PageFrame, type PageSection } from './render'
import { cartCount, handleShop, releaseExpiredCardOrders } from './shop'
import { cleanStats, countablePath, countConversion, countVisit } from './stats'
import { stripeWebhook } from './stripe'
import type { Block, Env, FormField, Settings, SiteRow } from './types'
import { findLivePage, findWorkingPage, liveSite, liveSlugs } from './versions'
import { cleanWebhookOutbox, runWebhookOutbox } from './webhooks'
import { sessionOf, siteDatabase } from './data-client'
import { moved, moveStep } from './data-move'
import { busyEvery, idleEvery } from './site-data'

const maxEntriesPerHour = 200
const maxBodyBytes = 32 * 1024

// Custom code gets an empty origin, so its scripts run but cannot reach the site or its database.
const frameHeaders = {
  'Content-Security-Policy': "sandbox allow-scripts allow-forms; default-src https: data: 'unsafe-inline' 'unsafe-eval'; frame-ancestors 'self'",
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'X-Robots-Tag': 'noindex',
}

const codePageCors = { 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS', 'Access-Control-Allow-Origin': 'null', 'Access-Control-Max-Age': '86400', Vary: 'Origin' }

/** The extra language this copy of the site is for, or null for the main language. */
const viewingIn = (site: SiteRow) => (JSON.parse(site.settings) as Settings).viewLanguage ?? null

const customerFor = (request: Request, env: Env, site: SiteRow) => ((JSON.parse(site.settings) as Settings).accounts ? getCustomer(request, env, site.id) : Promise.resolve(null))

const buildingPage = () =>
  shell(
    'Coming soon',
    `<h1>This website is being built.</h1>
<p>Check back soon.</p>
<p lang="th">โปรดกลับมาใหม่เร็ว ๆ นี้</p>`,
  )

async function showPage(request: Request, env: Env, url: URL, site: SiteRow, slug: string) {
  const found = await findLivePage(env, site, slug)
  if (!found) {
    if (slug !== 'home') return notFound()
    return html(buildingPage())
  }
  const language = viewingIn(site)
  const page = localizePage({ ...found, blocks: JSON.parse(found.blocks) as Block[] }, language)
  const blocks = page.blocks
  const [items, customer] = await Promise.all([loadItems(env, site.id, blocks, language), customerFor(request, env, site)])
  const actor = { admin: false, customer: customer ?? null }
  const records = await loadTableBlocks(env, site.id, blocks, actor, url.searchParams, await loadPageRecords(env, site.id, blocks, actor))
  const sections: PageSection[] = []
  let frame: PageFrame | undefined
  const rendered = renderPage(
    site,
    { ...page, blocks },
    {
      canonical: `${url.origin}${url.pathname}`,
      cartCount: cartCount(request),
      collect: (section) => sections.push(section),
      collectFrame: (drawn) => {
        frame = drawn
      },
      customer,
      error: url.searchParams.get('error') ?? undefined,
      items,
      query: url.searchParams,
      records,
      sent: url.searchParams.get('sent') ?? undefined,
    },
  )
  // With the Next.js app in this Worker, React draws the page from what was just loaded. A page moved with its
  // old look is a document of its own and stays as it is. If React fails, the visitor still gets the page.
  if (!isCopyPage(blocks)) {
    // The page title comes before the sections on a page without a top banner.
    const ordered = [...sections.filter((section) => !section.block), ...sections.filter((section) => section.block)]
    const drawn = await drawWithReact(env, request, url, site, rendered, { frame, sections: ordered }, { 'Cache-Control': 'no-store', 'Content-Type': 'text/html; charset=utf-8', ...securityHeaders }, `${language ?? ''}${url.pathname}`)
    if (drawn) return drawn
  }
  if (isCopyPage(blocks) && (blocks[0].scripts || blocks[0].app)) return html(renderCopy(site, page, blocks[0], `${url.origin}${url.pathname}`, true, false, await siteShop(env, site)), 200, cagedHeaders)
  return html(rendered, 200, isCopyPage(blocks) ? copyHeaders : securityHeaders)
}

// A preview address for pages with their own code. It shows the unpublished copy of those pages and nothing else, for
// two hours, so the page's code may read it: with it, nobody can open the back office or change anything.
const lookHours = 2
async function lookPass(env: Env, siteId: number) {
  const until = (Math.floor(Date.now() / 3_600_000) + lookHours).toString(36)
  return `${until}-${await siteSignature(env, siteId, `look:${until}`)}`
}
async function lookPassValid(env: Env, siteId: number, pass: string) {
  const [until, signature] = /^([0-9a-z]{1,10})-([0-9a-f]{32})$/.exec(pass)?.slice(1) ?? []
  if (!until || parseInt(until, 36) * 3_600_000 < Date.now()) return false
  return (await siteSignature(env, siteId, `look:${until}`)) === signature
}

/** The unpublished copy of a page with its own code, run like the live page: the code works, in the same cage. */
async function showLook(env: Env, url: URL, working: SiteRow, parts: string[]) {
  if (!(await lookPassValid(env, working.id, parts[0] ?? ''))) return notFound()
  const settings = JSON.parse(working.settings) as Settings
  const language = extraLanguages(settings).includes(parts[1]) ? parts[1] : null
  const rest = parts.slice(language ? 2 : 1).filter(Boolean)
  const slug = rest[0] ?? 'home'
  if (rest.length > 1 || !/^[a-z0-9-]{1,100}$/.test(slug)) return notFound()
  const site = localizeSite(working, language)
  const found = await findWorkingPage(env, site, slug)
  if (!found) return notFound()
  const page = localizePage({ ...found, blocks: JSON.parse(found.blocks) as Block[] }, language)
  const blocks = page.blocks
  // Only pages with their own code: the others are previewed at the owner's own address.
  if (!isCopyPage(blocks) || !(blocks[0].scripts || blocks[0].app)) return notFound()
  const block = blocks[0]
  const { results } = await env.DB.prepare('SELECT slug FROM pages WHERE site_id = ?').bind(site.id).all<{ slug: string }>()
  const slugs = new Set(results.map((row) => row.slug))
  const base = `/look/${parts[0]}${language ? `/${language}` : ''}`
  // Links to the site's own pages stay in the preview.
  const body = renderCopy(site, page, block, `${url.origin}/`, true, false, await siteShop(env, site))
    .replace(/href="\/([a-z0-9-]*)((?:[?#][^"]*)?)"/g, (match, target: string, after: string) => (!target || slugs.has(target) ? `href="${base}${target && target !== 'home' ? `/${target}` : ''}${after}"` : match))
  return html(body, 200, { ...cagedHeaders, 'Referrer-Policy': 'no-referrer', 'X-Robots-Tag': 'noindex' })
}

/** Shows the owner, or staff who edit pages, the unpublished copy of a page, with its menu links staying inside the preview. In an extra language, it marks what isn't translated yet. */
async function showPreview(env: Env, url: URL, working: SiteRow, desk: Desk, parts: string[]) {
  const settings = JSON.parse(working.settings) as Settings
  const language = extraLanguages(settings).includes(parts[0]) ? parts[0] : null
  const slug = (language ? parts[1] : parts[0]) ?? 'home'
  const site = localizeSite(working, language)
  const found = await findWorkingPage(env, site, slug)
  const t = officeText(working)
  if (!found) return html(shell(t.previewTitle, `<h1>${t.previewMissing}</h1><p><a href="${escapeHtml(desk.base)}/pages">${t.seeYourPages}</a></p>`, false, t.lang), 404, privateHeaders)
  const page = localizePage({ ...found, blocks: JSON.parse(found.blocks) as Block[] }, language)
  const blocks = page.blocks
  // A page with its own code is shown where that code can run, at an address without the owner's secret.
  if (isCopyPage(blocks) && (blocks[0].scripts || blocks[0].app)) return see(url, `/look/${await lookPass(env, working.id)}${language ? `/${language}` : ''}${slug === 'home' ? '' : `/${slug}`}`)
  const [items, records, { results }] = await Promise.all([
    loadItems(env, site.id, blocks, language),
    loadPageRecords(env, site.id, blocks, { admin: false, customer: null }).then((loaded) => loadTableBlocks(env, site.id, blocks, { admin: false, customer: null }, url.searchParams, loaded)),
    env.DB.prepare('SELECT slug FROM pages WHERE site_id = ?').bind(site.id).all<{ slug: string }>(),
  ])
  const base = `${desk.base}/preview${language ? `/${language}` : ''}`
  const slugs = new Set(results.map((row) => row.slug))
  const untranslatedItems = language ? [...items.values()].flat().filter((item) => item.untranslated).map((item) => item.title) : []
  const rendered = renderPage(site, page, { canonical: `${url.origin}/`, customer: null, items, query: url.searchParams, records, untranslated: language ? { blocks: page.untranslated, label: t.notTranslated } : undefined })
  const missing = language && (page.missing.length || untranslatedItems.length) ? `<br>${escapeHtml(t.previewUntranslated(languageName(language, t.lang), languageName(mainLanguage(settings), t.lang), page.missing.length, untranslatedItems))}` : ''
  // Only the owner sees these marks. Visitors get the main language's words in those places, without a mark.
  const marks = missing ? '<style>[data-untranslated]{outline:3px dashed #d97706;outline-offset:-3px}[data-untranslated]::before{content:attr(data-untranslated);display:block;background:#d97706;color:#16201b;font:600 14px/1.4 system-ui,sans-serif;padding:4px 12px}</style>' : ''
  const banner = `<p class="preview-banner" role="status">${t.previewBanner(`${escapeHtml(desk.base)}/publish`)}${missing}</p>${marks}`
  const body = rendered
    .replace(/href="\/([a-z0-9-]*)((?:[?#][^"]*)?)"/g, (match, target: string, rest: string) => (!target || slugs.has(target) ? `href="${base}${target ? `/${target}` : ''}${rest}"` : match))
    // A frame could read its own address, and this address holds the owner's secret.
    .replace(/<iframe class="custom-html"[^>]*><\/iframe>/g, `<p role="status">${t.customCodeLater}</p>`)
    .replace(/(<body[^>]*>)/, `$1${banner}`)
  return html(body, 200, isCopyPage(blocks) ? { ...privateHeaders, 'Content-Security-Policy': copyHeaders['Content-Security-Policy'] } : privateHeaders)
}

async function showFrame(env: Env, site: SiteRow, slug: string, index: string) {
  const page = await findLivePage(env, site, slug)
  const block = page && (JSON.parse(page.blocks) as Block[])[Number(index)]
  return block?.type === 'html' ? html(block.code, 200, frameHeaders) : notFound()
}

async function receiveForm(request: Request, env: Env, url: URL, site: SiteRow, pageSlug: string, formName: string) {
  const found = await findLivePage(env, site, pageSlug)
  const language = viewingIn(site)
  // In another language the choices and messages are in its words, so the answers are checked against those.
  const blocks = found ? localizePage({ ...found, blocks: JSON.parse(found.blocks) as Block[] }, language).blocks : []
  const block = blocks.find((item) => item.type === 'form' && item.name === formName)
  if (!block) return notFound()

  const path = `/${pageSlug === 'home' ? '' : pageSlug}`
  const back = (state: 'error' | 'sent') => see(url, `${path}?${state}=${formName}#form-${formName}`)

  const customer = await customerFor(request, env, site)
  if (block.membersOnly && !customer) return see(url, `/login?next=${encodeURIComponent(path)}`)

  if (Number(request.headers.get('content-length') || 0) > maxBodyBytes) return back('error')
  const form = await request.formData().catch((): null => null)
  if (!form) return back('error')
  // Bots fill in the hidden field. Tell them it worked and keep nothing.
  if (form.get('website')) return back('sent')

  const since = new Date(Date.now() - 3_600_000).toISOString()
  const recent = await env.DB.prepare('SELECT COUNT(*) AS total FROM entries WHERE site_id = ? AND created_at > ?')
    .bind(site.id, since)
    .first<{ total: number }>()
  if ((recent?.total ?? 0) >= maxEntriesPerHour) return back('error')

  await loadItems(env, site.id, blocks, language)
  const data = validateEntry(block.fields as FormField[], form)
  if (!data) return back('error')
  const entry = await env.DB.prepare('INSERT INTO entries (site_id, form, page, data, customer_id, test) VALUES (?, ?, ?, ?, ?, ?) RETURNING id, created_at')
    .bind(site.id, formName, pageSlug, JSON.stringify(data), customer?.id ?? null, env.test ? 1 : 0)
    .first<{ created_at: string; id: number }>()
  await countConversion(env, site, 'entry')
  await runAutomations(env, site.id, 'entry.created', { form: formName, page: pageSlug, id: entry?.id, created_at: entry?.created_at, customer_id: customer?.id ?? null, data })
  // A newsletter form adds the person who sent it, or who ticked its box. Never anyone else: they still confirm by email.
  if (block.newsletter === 'signup' || (block.newsletter === 'checkbox' && form.get('_newsletter') === 'on')) {
    const fields = block.fields as FormField[]
    const email = fields.filter((field) => field.type === 'email').map((field) => data[field.name]).find((value) => typeof value === 'string' && value)
    const name = fields.filter((field) => field.type === 'text').map((field) => data[field.name]).find((value) => typeof value === 'string' && value)
    if (typeof email === 'string') await addSubscriber(env, site, url.origin, { email, name: typeof name === 'string' ? name : (customer?.name ?? ''), source: 'form', detail: `${pageSlug}/${formName}`, customerId: customer?.id ?? null })
  }
  await tellOwnerAboutEntry(env, { fields: block.fields as FormField[], heading: block.heading, name: formName }, data)
  return back('sent')
}

/**
 * A newsletter sign-up from a page written as code: POST /api/v1/subscribe with {"email", "name"}. Like a newsletter form,
 * it adds only the person who sent it, and they still confirm by email. At most 60 an hour per site, against floods.
 */
async function subscribeFromPage(request: Request, env: Env, url: URL, site: SiteRow) {
  const answer = (body: unknown, status = 200) => new Response(JSON.stringify(body), { headers: { 'Cache-Control': 'no-store', 'Content-Type': 'application/json' }, status })
  if (request.method !== 'POST') return answer({ error: { code: 'method', message: 'Send the email with POST.' } }, 405)
  if (Number(request.headers.get('content-length') || 0) > 4000) return answer({ error: { code: 'large', message: 'Too much was sent.' } }, 413)
  const body = (await request.json().catch((): null => null)) as { email?: unknown; name?: unknown; website?: unknown } | null
  if (!body || typeof body.email !== 'string') return answer({ error: { code: 'email', message: 'Send {"email": "…"}.' } }, 400)
  // Bots fill in a hidden "website" field. Tell them it worked and keep nothing.
  if (body.website) return answer({ ok: true })
  const since = new Date(Date.now() - 3_600_000).toISOString()
  const recent = await env.DB.prepare("SELECT COUNT(*) AS total FROM subscribers WHERE site_id = ? AND source = 'form' AND consented_at > ?").bind(site.id, since).first<{ total: number }>()
  if ((recent?.total ?? 0) >= 60) return answer({ error: { code: 'busy', message: 'Too many sign-ups just now. Please try again later.' } }, 429)
  const status = await addSubscriber(env, site, url.origin, { email: body.email, name: typeof body.name === 'string' ? body.name : '', source: 'form', detail: 'page code' })
  if (status === null && !env.test) return answer({ error: { code: 'email', message: 'That email address does not look right.' } }, 400)
  await countConversion(env, site, 'entry')
  return answer({ ok: true, confirm: status === 'pending' })
}

async function handleMcp(request: Request, env: Env, url: URL, code: string) {
  if (request.method !== 'POST') {
    if ((request.headers.get('accept') ?? '').includes('text/html')) {
      return html(
        shell(
          'Your private Claude link',
          `<h1>This link is for Claude, not for a browser.</h1>
<p>Nothing is wrong. Add it as a custom connector in Claude's settings and choose no sign-in. Keep it private, because anyone who has it can change your site.</p>
<p lang="th">ลิงก์นี้ใช้กับ Claude ไม่ได้ใช้เปิดในเบราว์เซอร์ ให้เพิ่มเป็น custom connector ในการตั้งค่าของ Claude และเก็บเป็นความลับ</p>`,
        ),
        405,
        { ...privateHeaders, Allow: 'POST' },
      )
    }
    return Response.json({ error: 'Use POST.' }, { headers: { Allow: 'POST' }, status: 405 })
  }
  const transport = new WebStandardStreamableHTTPServerTransport({
    enableJsonResponse: true,
    sessionIdGenerator: undefined,
  })
  await createMcpServer(env, url.origin, code).connect(transport)
  return transport.handleRequest(request)
}

async function sitemap(env: Env, url: URL, site: SiteRow) {
  const slugs = await liveSlugs(env, site)
  const { results: products } = await env.DB.prepare('SELECT id FROM items WHERE site_id = ? AND published = 1 LIMIT 500').bind(site.id).all<{ id: number }>()
  const paths = [...slugs.map((slug) => `/${slug === 'home' ? '' : slug}`), ...products.map(({ id }) => `/product/${id}`)]
  const settings = JSON.parse(site.settings) as Settings
  const several = siteLanguages(settings).length > 0
  // With more than one language, every page is listed in each, and each entry names all of them.
  const urls = several
    ? paths
        .flatMap((path) => {
          const all = alternates(settings, url.origin, path)
          const links = all.map((one) => `<xhtml:link rel="alternate" hreflang="${one.code}" href="${escapeHtml(one.href)}"/>`).join('')
          return all.map((one) => `<url><loc>${escapeHtml(one.href)}</loc>${links}</url>`)
        })
        .join('')
    : paths.map((path) => `<url><loc>${url.origin}${path}</loc></url>`).join('')
  return new Response(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"${several ? ' xmlns:xhtml="http://www.w3.org/1999/xhtml"' : ''}>${urls}</urlset>`, {
    headers: { 'Content-Type': 'application/xml' },
  })
}

async function answer(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url)
  const parts = url.pathname.split('/').filter(Boolean)
  try {
    const working = await getSite(env)

    if (!working) {
      if (url.pathname === '/setup' && request.method === 'POST') {
        const words = browserWords(request)
        const code = await claimSite(env, words.lang)
        return code ? guidedStart(url.origin, code, words) : see(url, '/')
      }
      return url.pathname === '/' ? html(setupPage(browserWords(request)), 200, privateHeaders) : notFound()
    }

    // Visitors get the published copy. Only the owner's routes below see the working copy.
    const site = liveSite(working)
    if (url.pathname === '/setup') return see(url, '/')
    if (url.pathname === '/robots.txt') {
      return new Response(`User-agent: *\nDisallow: /admin\nDisallow: /owner/\nDisallow: /look/\nDisallow: /staff\nDisallow: /mcp/\nDisallow: /api/\nDisallow: /data/\nDisallow: /frame/\nDisallow: /account\nDisallow: /cart\nDisallow: /checkout\nDisallow: /order/\nDisallow: /login\nDisallow: /signup\nDisallow: /reset/\nDisallow: /newsletter/\nSitemap: ${url.origin}/sitemap.xml\n`, { headers: { 'Content-Type': 'text/plain' } })
    }
    // Recheck the current database state: the request's site snapshot may predate
    // a restore or publication. A restore stays private even if publish races it.
    const draftStarter = async () => Boolean(await env.DB.prepare(`SELECT 1 FROM sites JOIN starter_privacy ON starter_privacy.site_id = sites.id WHERE sites.id = ? AND (sites.restore_hash IS NOT NULL OR sites.live_version IS NULL OR ? IS NULL OR sites.live_version != ?)`).bind(working.id, working.live_version, working.live_version).first())
    if (url.pathname === '/sitemap.xml') {
      const response = await sitemap(env, url, site)
      return await draftStarter() ? notFound() : response
    }

    if (parts[0] === 'look' && request.method === 'GET') return await showLook(env, url, working, parts.slice(1))

    if (parts[0] === 'mcp' || parts[0] === 'owner') {
      // A wrong code looks the same as a page that doesn't exist.
      if (!(await isOwner(env, parts[1]))) return notFound()
      if (parts[0] === 'mcp') {
        if (parts.length !== 2) return notFound()
        // Ticks "Connect Claude" on the owner's checklist.
        if (request.method === 'POST') await noteClaude(env)
        return await handleMcp(request, env, url, parts[1])
      }
      // Ticks "Check on your phone" on the owner's checklist.
      await notePhone(request, env)
      const desk: Desk = { ...ownerDesk(parts[1]), draft: Boolean(env.draft) }
      if (parts[2] === 'preview' && parts.length <= 5 && request.method === 'GET') return await showPreview(env, url, working, desk, parts.slice(3))
      return await handleOffice(request, env, url, working, desk, parts.slice(2))
    }

    if (parts[0] === 'admin') {
      const customer = await getCustomer(request, env, working.id)
      if (parts[1] === 'preview' && customer?.id === working.owner_customer_id && parts.length <= 5 && request.method === 'GET') return await showPreview(env, url, working, adminDesk(), parts.slice(2))
      return await handleAdmin(request, env, url, working, parts.slice(1))
    }

    // Staff log in on the website and see only the parts of the back office the owner gave them.
    if (parts[0] === 'staff') {
      const desk = await staffEntry(request, env, url, working)
      if (desk instanceof Response) return desk
      if (parts[1] === 'preview' && parts.length <= 4 && request.method === 'GET' && allows(desk, 'pages')) return await showPreview(env, url, working, desk, parts.slice(2))
      return await handleOffice(request, env, url, working, desk, parts.slice(1))
    }

    // Hide all visitor content, including products and APIs, until the first publish.
    if (await draftStarter()) return notFound()

    if (parts[0] === 'api') {
      // A page written as code runs its scripts with an empty origin ("null"), so let them use the site's own API.
      // The API never reads cookies and refuses secret keys from browsers, so this opens nothing a server couldn't do already.
      const fromCodePage = request.headers.get('origin') === 'null'
      if (fromCodePage && request.method === 'OPTIONS') return new Response(null, { headers: codePageCors, status: 204 })
      const response = parts[1] === 'v1' && parts[2] === 'subscribe' && parts.length === 3 ? await subscribeFromPage(request, env, url, site) : await handleApi(request, env, url, site, parts)
      if (fromCodePage) for (const [key, value] of Object.entries(codePageCors)) response.headers.set(key, value)
      return await draftStarter() ? notFound() : response
    }
    if (url.pathname === '/stripe/webhook' && request.method === 'POST') return await stripeWebhook(request, env, site)

    // An extra language, such as /en/about, is the same site in its words, with every link and redirect kept in it.
    if (extraLanguages(JSON.parse(site.settings) as Settings).includes(parts[0])) {
      const inner = new URL(url)
      inner.pathname = `/${parts.slice(1).join('/')}`
      const response = await visit(request, env, inner, localizeSite(site, parts[0]), parts.slice(1))
      if (await draftStarter()) return notFound()
      return await keepLanguage(response, `/${parts[0]}`, url.origin)
    }
    const response = await visit(request, env, url, localizeSite(site, null), parts)
    return await draftStarter() ? notFound() : response
  } catch (error) {
    console.error(error)
    return html('<!doctype html><meta charset="utf-8"><title>Error</title><h1>Something went wrong</h1><p>Please try again.</p>', 500)
  }
}

/** What visitors can open, in whichever language the site row was made for. */
async function visit(request: Request, env: Env, url: URL, site: SiteRow, parts: string[]) {
  if (parts[0] === 'data' && request.method === 'POST' && (parts.length === 2 || ((parts.length === 3 || (parts.length === 4 && parts[3] === 'delete')) && /^\d{1,12}$/.test(parts[2])))) {
    const customer = await customerFor(request, env, site)
    return await receiveRecord(request, env, url, site, { admin: false, customer: customer ?? null }, parts[1], parts[2] ? Number(parts[2]) : undefined, parts[3] === 'delete')
  }

  // Confirm and unsubscribe links. Four parts long, so statistics never count them as page views.
  if (parts[0] === 'newsletter' && parts.length === 4 && (request.method === 'GET' || request.method === 'POST')) return await viaReact(env, request, url, site, url.pathname, () => handleNewsLink(request, env, url, site, parts))
  // These pages are drawn by React too, when the Next.js app is part of this Worker. See viaReact.
  const key = `${viewingIn(site) ?? ''}${url.pathname}`
  if (['account', 'login', 'logout', 'reset', 'signup'].includes(parts[0])) return await viaReact(env, request, url, site, key, () => handleAccount(request, env, url, site, parts))
  if (['cart', 'checkout', 'order', 'product'].includes(parts[0])) return await viaReact(env, request, url, site, key, () => handleShop(request, env, url, site, parts))

  if (parts[0] === 'form' && request.method === 'POST' && parts.length === 3) {
    return await receiveForm(request, env, url, site, parts[1], parts[2])
  }
  if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Method not allowed', { status: 405 })
  if (parts[0] === 'media' && parts.length === 2 && /^\d+(\.(gif|jpe?g|mp4|png|webm|webp))?$/.test(parts[1])) return (await showImage(env, site.id, parts[1].split('.')[0], request.headers.get('range'))) ?? notFound()
  if (parts[0] === 'frame' && parts.length === 3 && /^\d+$/.test(parts[2])) return await showFrame(env, site, parts[1], parts[2])
  if (parts.length > 1) return notFound()
  // A page brought in as files may lead to its other pages by their file names, also from its code.
  const file = /^([\w.-]+)\.html?$/i.exec(parts[0] ?? '')?.[1]
  if (file) {
    const slug = file.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
    const pages = await liveSlugs(env, site)
    const to = slug === 'index' ? 'home' : [slug, `${slug}-page`].find((one) => pages.includes(one))
    if (to) return see(url, `/${to === 'home' ? '' : to}${url.search}`)
  }
  return await showPage(request, env, url, site, parts[0] ?? 'home')
}

// The Apps page on tktf.at shows a small live preview of each site. Public pages may therefore be shown
// inside tktf.at, and nowhere else. The owner's own back office (behind the private owner link) may be shown
// there too, next to the AI assistant; staff and admin pages, carts, checkout and logins never.
const PREVIEW_HOST = 'https://tktf.at'
const OWNER_PAGE = /^\/owner\/[A-Za-z0-9_-]{20,80}(\/|$)/
function previewable(request: Request, path: string, response: Response) {
  if (request.method !== 'GET' || response.status !== 200 || !(countablePath(path) || OWNER_PAGE.test(path))) return response
  const policy = response.headers.get('content-security-policy') ?? ''
  if (!policy.includes("frame-ancestors 'none'")) return response
  const shown = new Response(response.body, response)
  // The owner's own pages may also show inside each other (the editor checks the preview at phone width).
  shown.headers.set('content-security-policy', policy.replace("frame-ancestors 'none'", OWNER_PAGE.test(path) ? `frame-ancestors 'self' ${PREVIEW_HOST}` : `frame-ancestors ${PREVIEW_HOST}`))
  return shown
}

export default {
  async fetch(request: Request, plainEnv: Env, context: ExecutionContext): Promise<Response> {
    const env: Env = { ...plainEnv, defer: (work) => context.waitUntil(work) }
    // Test mode applies to the public site only. The back office, Claude and the API always work for real.
    const path = new URL(request.url).pathname
    if (path === '/draw-room' && request.method === 'GET') return drawRoom()
    if (path === '/build-room' && request.method === 'GET') return buildRoom()
    const storing = env.DRAFT_SUFFIX ? await visitDraft(env, request) : await useSiteData(env, request, path)
    if (storing) return storing
    // The timer of a site kept in a Durable Object: the same jobs as a site's own cron trigger.
    if (path === '/__tick') return tick(request, env)
    const testLanguage = /^\/(owner|admin|staff|mcp|api|stripe)(\/|$)/.test(path) ? null : await testModeLanguage(request, env).catch((): null => null)
    if (path === '/test-mode/end' && request.method === 'POST') return await endTestMode(env, new URL(request.url))
    if (testLanguage) env.test = true
    const answered = await backOfficeViaReact(env, request, path, await answerOrRedirect(request, env))
    const response = previewable(request, path, testLanguage ? withTestBanner(answered, testLanguage) : answered)
    // Counts a public page view after it is sent, with no cookies and nothing kept about the visitor. See stats.ts.
    countVisit(env, request, new URL(request.url).pathname, response.status)
    return response
  },

  /** Cloudflare calls this about every 15 minutes, as wrangler.jsonc says, to run scheduled automations that are due. */
  async scheduled(controller: ScheduledController, plainEnv: Env, context: ExecutionContext): Promise<void> {
    const env: Env = { ...plainEnv, defer: (work) => context.waitUntil(work) }
    if (env.DRAFT_SUFFIX) return
    // A site that is still moving its data runs its timed jobs once it has moved.
    if ((await useSiteData(env, null, '')) === null) await timedJobs(env, testClock(env, controller.cron) ?? Date.now())
  },
} satisfies ExportedHandler<Env>

/** What runs about every 15 minutes: from the site's cron trigger, or from the timer of its Durable Object. */
async function timedJobs(env: Env, now: number) {
  // A visitor who leaves Stripe checkout cannot hold the shop's last item forever.
  await releaseExpiredCardOrders(env, now)
  await runSchedules(env, now)
  // News emails go out in batches, inside the owner's daily limit.
  await runNews(env, now)
  // Delivery retries are separate from the visitor request, and survive a transient endpoint failure.
  await runWebhookOutbox(env, now)
  await cleanWebhookOutbox(env, now)
  // Once a day: forgets yesterday's visitor hashes and deletes statistics older than 400 days.
  await cleanStats(env, now).catch((error) => console.error('Statistics could not be cleaned up', error))
}

/**
 * Where the site's data is. Sites hosted by tktf.at keep it in a Durable Object (env.SITE_DATA, see site-data.ts), since a
 * free account has room for only ten D1 databases; everyone else has their own D1 database as env.DB.
 * While a hosted site moves its old D1 database (env.DB_OLD) in, it keeps reading the old one and refuses changes, and
 * /__move copies the next part. Returns the answer when the request is answered here, otherwise null.
 */
async function useSiteData(env: Env, request: Request | null, path: string): Promise<Response | null> {
  if (!env.SITE_DATA) return null
  const data = siteDatabase(env.SITE_DATA, env.SITE_KEY || 'site', env.SITE_ORIGIN, env.DATA_JURISDICTION)
  const noStore = { 'Cache-Control': 'no-store' }
  if (!env.DB_OLD || (await moved((await sessionOf(data))!))) {
    env.DB = data
    return path === '/__move' ? Response.json({ done: true }, { headers: noStore }) : null
  }
  if (!request) return new Response('Still moving', { status: 503 })
  if (path === '/__move' && request.method === 'POST') {
    const rows = Number(new URL(request.url).searchParams.get('rows'))
    return Response.json(await moveStep(env.DB_OLD, (await sessionOf(data))!, Number.isSafeInteger(rows) && rows > 0 ? Math.min(rows, 500) : 50), { headers: noStore })
  }
  env.DB = env.DB_OLD
  if (request.method === 'GET' || request.method === 'HEAD') return null
  return new Response('This website is moving to new storage. Please try again in a minute.', { headers: { ...noStore, 'Retry-After': '60' }, status: 503 })
}

/**
 * The call of the site's timer, from its Durable Object. Only a POST with the key the object keeps runs anything; every
 * other request is told nothing. It answers when the timer next needs to call.
 */
async function tick(request: Request, env: Env) {
  const given = /^Bearer\s+(\S+)$/i.exec(request.headers.get('authorization') ?? '')?.[1] ?? ''
  const session = request.method === 'POST' && given ? sessionOf(env.DB) : null
  if (!session || !(await (await session).tickKeyIs(given))) return new Response('Not found', { status: 404 })
  // A test server may say what time it is, like the scheduled test does.
  const now = testClock(env, request.headers.get('x-test-cron') ?? '') ?? Date.now()
  await timedJobs(env, now)
  return Response.json({ next: await nextRun(env, now) }, { headers: { 'Cache-Control': 'no-store' } })
}

/** When the timed jobs next have something to do: soon while anything waits, at the next schedule, else in a few hours. */
async function nextRun(env: Env, now: number) {
  const row = await env.DB.prepare(`SELECT
      (SELECT min(next_run_at) FROM automations WHERE enabled = 1) AS schedule,
      EXISTS (SELECT 1 FROM webhook_deliveries WHERE status IN ('pending', 'sending'))
      OR EXISTS (SELECT 1 FROM orders WHERE payment = 'card' AND status = 'pending')
      OR EXISTS (SELECT 1 FROM campaigns WHERE status = 'sending')
      OR EXISTS (SELECT 1 FROM subscribers WHERE status = 'pending' AND confirm_sent_at IS NULL AND origin != '') AS waiting`).first<{ schedule: null | string; waiting: number }>()
  let next = now + (row?.waiting ? busyEvery : idleEvery)
  const schedule = row?.schedule ? Date.parse(row.schedule) : NaN
  if (Number.isFinite(schedule)) next = Math.min(next, Math.max(schedule, now + 60_000))
  return next
}

/**
 * The back office (the owner's link, /admin and /staff) is drawn by React too, straight from the page the back office
 * wrote: it is the owner's own and never the same twice, so the Next.js app's extra processing time is not spent on it.
 * A page moved with its old look, and its editor, are documents of their own and stay as they are. Downloads, redirects
 * and errors go out unchanged. A test server compares React's drawing with the original and logs any difference.
 */
async function backOfficeViaReact(env: Env, request: Request, path: string, response: Response) {
  if (request.method !== 'GET' || response.status !== 200 || !/^\/(owner\/[^/]+|admin|staff)(\/|$)/.test(path)) return response
  if (!(response.headers.get('content-type') ?? '').startsWith('text/html')) return response
  // Light, dark, or the device's own choice, as the owner picked at the bottom of the menu.
  const theme = /(?:^|;\s*)we_theme=(light|dark|auto)\b/.exec(request.headers.get('cookie') ?? '')?.[1] ?? 'auto'
  const html = (await response.text()).replace('<div class="cms-workspace">', `<div class="cms-workspace" data-theme="${theme}">`)
  if (!env.reactDirect) return new Response(html, response)
  if (html.includes('we-copy-menu') || html.includes('id="we-files"') || html.includes('copy-edit-data') || !/<body[^>]*>/.test(html)) return new Response(html, response)
  let drawn: string
  try {
    drawn = env.reactDirect(html)
  } catch (error) {
    console.error('React could not draw the back office page', error)
    return new Response(html, response)
  }
  if (env.WEBHOOK_ALLOW_HTTP === '1') {
    const [react, own] = [outline(drawn), outline(html)]
    const at = react.findIndex((part, index) => part !== own[index])
    if (at !== -1 || react.length !== own.length) console.error(`REACT PARITY ${path} at ${at}: react ${JSON.stringify(react.slice(Math.max(0, at - 1), at + 2))} html ${JSON.stringify(own.slice(Math.max(0, at - 1), at + 2))}`)
  }
  return new Response(drawn, response)
}

async function answerOrRedirect(request: Request, env: Env) {
  const response = await answer(request, env)
  if (response.status !== 404 || (request.method !== 'GET' && request.method !== 'HEAD')) return response
  const url = new URL(request.url)
  if (/^\/(owner|mcp|api)(\/|$)/.test(url.pathname)) return response
  return (await followRedirect(env, url).catch((): null => null)) ?? response
}

/**
 * Tests start a run through `wrangler dev --test-scheduled` at /__scheduled?cron=..., which passes on nothing but the cron text.
 * So a test can add " now=2026-05-01T02:05:00Z" to it to pretend it is that moment. Only with the test-only switch on:
 * a live site always uses the real time, and Cloudflare alone starts its scheduled runs.
 */
function testClock(env: Env, cron: string) {
  if (env.WEBHOOK_ALLOW_HTTP !== '1') return null
  const given = /(?:^|\s)now=(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?Z)(?:\s|$)/.exec(cron)?.[1]
  const time = given ? Date.parse(given) : NaN
  return Number.isFinite(time) ? time : null
}
