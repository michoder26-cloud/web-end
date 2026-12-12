import { z } from 'zod'

import { cleanEditedBody, editCopy, isCopyPage, maxCopyBytes, renderCopy, withoutConsentBoxes } from './copying'
import { examineSite, fixSite } from './doctor'
import { firstFreePage, makeFreePage } from './free-page'

import { allows, catalog, firstProblem, writeItem } from './cms'
import type { Desk } from './cms'
import { releaseSummary } from './cms-platform'
import { escapeHtml, html, notFound, privateHeaders } from './http'
import { loadItems, saveImage, showImage } from './items'
import { takeVideoPart, videoLimit } from './video'
import { hasMix, markMix, maxMixCss, mixClass, mixCss, settleMix } from './mix'
import { blockSchema, findProblems, itemSchema, maxBlocksBytes, maxPagesPerSite, pageSlugSchema, settingsShape } from './mcp'
import { officeText } from './office-words'
import { saveUpload, saveUploadedFile, uploadSchema } from './upload'
import { pageHistoryList, pageRevision, rememberPage, restorePageRevision } from './page-history'
import { renderPage, siteLook } from './render'
import { siteFontNames, siteStyles } from './theme'
import { findLivePage, listVersions, publishVersion, restoreVersion, unpublishedChanges } from './versions'
import { formatMoney } from './money'
import { orderStatuses, setOrderStatus } from './shop'
import { pullFromShopify } from './shopify-link'
import type { Block, Env, Settings, SiteRow } from './types'

/**
 * The visual editor: the page as visitors see it, with text typed in place, sections dragged into order,
 * and photos changed with a click. It saves to the working copy, like the form editor, and Publish makes it live.
 * Its script and styles are files in /public, so the page allows scripts from this site only.
 */

const editorHeaders = { ...privateHeaders, 'Content-Security-Policy': privateHeaders['Content-Security-Policy'].replace("script-src 'none'", "script-src 'self'") }

// Messages that were only ever in English: German sites get them in German, Thai and English sites as before.
const inGerman = (site: SiteRow, german: string, english: string) => (officeText(site).lang === 'de' ? german : english)

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { headers: { ...privateHeaders, 'Cache-Control': 'no-store', 'Content-Type': 'application/json' }, status })

// What the editor's settings panel may show: the catalog's own fields, without lists (those are edited in place).
const fieldsFor = (t: ReturnType<typeof officeText>) =>
  Object.fromEntries(
    Object.entries(catalog).map(([type, entry]) => [
      type,
      {
        label: t.label(entry.label),
        start: entry.start,
        fields: entry.fields.filter((field) => field.kind !== 'list').map(({ key, kind, label, options }) => ({ key, kind, label: t.label(label), options: options?.map((value) => ({ label: t.option(value), value })) })),
      },
    ]),
  )

/** The editor for one page. A site without a home page yet opens it empty; the first section saved creates it. */
export async function editorPage(env: Env, site: SiteRow, desk: Desk, slug: string) {
  const [found, { results: pages }, { results: media }] = await Promise.all([
    env.DB.prepare('SELECT title, description, blocks, published, translations FROM pages WHERE site_id = ? AND slug = ?').bind(site.id, slug).first<{ blocks: string; description: string; published: number; title: string; translations: string | null }>(),
    env.DB.prepare('SELECT slug, title FROM pages WHERE site_id = ? ORDER BY slug').bind(site.id).all<{ slug: string; title: string }>(),
    env.DB.prepare("SELECT id, name FROM media WHERE site_id = ? AND type NOT LIKE 'video/%' ORDER BY id DESC LIMIT 60").bind(site.id).all<{ id: number; name: string }>(),
  ])
  const settings = JSON.parse(site.settings) as Settings
  const page = found ?? (slug === 'home' ? { blocks: '[]', published: 1, title: settings.name } : null)
  if (!page) return notFound()
  const stored = JSON.parse(page.blocks) as Block[]
  if (isCopyPage(stored)) return copyEditor(env, site, desk, slug, page.title, stored[0])
  // Every page that can be opens in the free drag editor; only a page showing live data keeps the section editor.
  if (allows(desk, 'pages')) {
    const free = await makeFreePage(env, site, slug, found)
    if (free) return copyEditor(env, site, desk, slug, page.title, free)
  }
  if (!found) pages.unshift({ slug: 'home', title: settings.name })
  const t = officeText(site)
  const { style, vars } = siteLook(settings)
  const data = {
    base: desk.base,
    dashboard: `${desk.base}/dashboard`,
    // Until the owner has a sign-in, the secret address is their only way back in, so the editor says so too.
    keepKey: Boolean(desk.code && !site.owner_customer_id),
    blocks: JSON.parse(page.blocks) as Block[],
    canPublish: !desk.staff || desk.staff.permissions.includes('publish'),
    catalog: fieldsFor(t),
    lang: t.lang,
    media: media.map((image) => ({ name: image.name, url: `/media/${image.id}` })),
    pages: pages.map((one) => ({ slug: one.slug, title: one.title })),
    published: Boolean(page.published),
    siteName: settings.name,
    slug,
    title: page.title,
  }
  // The data is read by the script, never run: "<" is escaped so the text can't close the tag.
  const embedded = JSON.stringify(data).replace(/</g, '\\u003c')
  const lang = t.lang === 'th' ? 'th' : t.lang === 'de' ? 'de' : 'en'
  return html(
    `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${escapeHtml(settings.name)}: ${lang === 'th' ? 'แก้ไขเว็บ' : lang === 'de' ? 'Website bearbeiten' : 'Edit site'}</title>
<link rel="stylesheet" href="/fonts/fonts.css">
<link rel="stylesheet" href="/site.css">
<link rel="stylesheet" href="/editor.css">
</head>
<body class="ed-body" data-style="${escapeHtml(style)}" style="${escapeHtml(vars)}">
<div id="editor"><noscript><p class="ed-noscript">${lang === 'th' ? 'ตัวแก้เว็บต้องใช้ JavaScript ใช้ฟอร์มแก้ไขแทนได้ที่' : lang === 'de' ? 'Der Editor braucht JavaScript. Nutzen Sie stattdessen das Formular unter' : 'The editor needs JavaScript. Use the form editor instead at'} <a href="${escapeHtml(desk.base)}/page/${escapeHtml(slug)}">${escapeHtml(desk.base)}/page/${escapeHtml(slug)}</a></p></noscript></div>
<script id="editor-data" type="application/json">${embedded}</script>
<script src="/editor.js"></script>
</body>
</html>`,
    200,
    editorHeaders,
  )
}

async function savePage(request: Request, env: Env, site: SiteRow, slug: string) {
  const t = officeText(site)
  const body = (await request.json().catch((): null => null)) as { blocks?: unknown } | null
  const parsed = z.object({ blocks: z.array(blockSchema).min(1).max(40) }).safeParse(body)
  // The section with the problem comes back too, so the editor can show it.
  if (!parsed.success) {
    const [where, index] = parsed.error.issues[0].path
    return json({ block: where === 'blocks' && typeof index === 'number' ? index : null, error: t.notSaved(firstProblem(parsed.error)) }, 400)
  }
  const stored = JSON.stringify(parsed.data.blocks)
  if (stored.length > maxBlocksBytes) return json({ error: t.notSaved(t.pageTooLarge) }, 400)
  const current = await env.DB.prepare('SELECT blocks FROM pages WHERE site_id = ? AND slug = ?').bind(site.id, slug).first<{ blocks: string }>()
  if (!current && slug === 'home') {
    // The first section dropped on an empty site's home page creates that page.
    const settings = JSON.parse(site.settings) as Settings
    await rememberPage(env, site.id, slug)
    await env.DB.prepare('INSERT INTO pages (site_id, slug, title, description, published, blocks) VALUES (?, ?, ?, ?, 1, ?) ON CONFLICT (site_id, slug) DO NOTHING')
      .bind(site.id, slug, settings.name, (settings.tagline || settings.name).slice(0, 300), stored).run()
    return json({ ok: true, created: true })
  }
  if (!current) return json({ error: 'not found' }, 404)
  if (current.blocks === stored) return json({ ok: true, unchanged: true })
  // The block editor saves a second after each change; one copy per few minutes of work is kept.
  await rememberPage(env, site.id, slug, { minutes: 3 })
  await env.DB.prepare("UPDATE pages SET blocks = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE site_id = ? AND slug = ?").bind(stored, site.id, slug).run()
  return json({ ok: true })
}

// ---- Pages moved with their own look: the page itself, with words and photos changed in place ------------

const copyEditorHeaders = { ...editorHeaders, 'Content-Security-Policy': editorHeaders['Content-Security-Policy'].replace("font-src 'self'", "font-src 'self' https: data:").replace("media-src 'self' https:", "media-src 'self' https: blob:") }

// "Air hands" (public/hands.js) reads hands with a tracker that is WebAssembly, kept on this server under /hands/.
// Only the editor page may run it; the public pages and the page parts are taken from stay as they were.
const handsPolicy = copyEditorHeaders['Content-Security-Policy'].replace("script-src 'self'", "script-src 'self' 'wasm-unsafe-eval'")

/** The other free pages of this site: where a part can be taken from in "Mix websites" (public/mix.js). */
async function mixSources(env: Env, site: SiteRow, slug: string) {
  const { results } = await env.DB.prepare("SELECT slug, title, published FROM pages WHERE site_id = ? AND slug != ? AND json_extract(blocks, '$[0].type') = 'copy' ORDER BY slug = 'home' DESC, title LIMIT 100").bind(site.id, slug).all<{ published: number; slug: string; title: string }>()
  return results.map((row) => ({ hidden: !row.published, slug: row.slug, title: row.title }))
}

const pageSlugs = async (env: Env, site: SiteRow) => (await env.DB.prepare('SELECT slug FROM pages WHERE site_id = ?').bind(site.id).all<{ slug: string }>()).results.map((row) => row.slug)

const mixSchema = z.object({
  from: pageSlugSchema,
  html: z.string().min(1).max(400_000),
  // The second call for one part, when it is let go on the page: the same id, and now its look is stored.
  id: z.string().regex(/^[a-z0-9]{8}$/).optional(),
  store: z.boolean().optional(),
  // Where the part was on its old page: the elements around it, nearest first. Rules such as ".features .card" ask for them.
  around: z.array(z.object({ classes: z.array(z.string().max(200)).max(80).optional(), id: z.string().max(200).optional(), tag: z.string().regex(/^[a-z][a-z0-9-]{0,40}$/) })).max(40).optional(),
  // How long a rem was on the old page, in rems of this page (0.625 when the old page set html to 62.5%).
  rem: z.number().min(0.25).max(4).optional(),
})

/**
 * "Mix websites": a part dragged in from another free page of this site. The editor sends the part's HTML and the page
 * it came from; the look is read from that page's stored CSS (mix.ts), never from the browser, and added to this
 * page's CSS under a class only the part gets. The part itself is saved with the page as usual.
 */
async function mixPart(request: Request, env: Env, site: SiteRow, slug: string) {
  const t = officeText(site)
  const parsed = mixSchema.safeParse(await request.json().catch((): null => null))
  if (!parsed.success) return json({ error: t.notSaved(firstProblem(parsed.error)) }, 400)
  const read = (one: string) => env.DB.prepare('SELECT blocks FROM pages WHERE site_id = ? AND slug = ?').bind(site.id, one).first<{ blocks: string }>()
  const [target, source] = await Promise.all([read(slug), read(parsed.data.from)])
  const blocksOf = (row: { blocks: string } | null) => {
    try { return row ? (JSON.parse(row.blocks) as Block[]) : [] } catch { return [] }
  }
  const mine = blocksOf(target)
  const theirs = blocksOf(source)
  if (!isCopyPage(mine) || !isCopyPage(theirs)) return json({ error: 'not found' }, 404)
  const id = parsed.data.id ?? [...crypto.getRandomValues(new Uint8Array(8))].map((byte) => (byte % 36).toString(36)).join('')
  const added = mixCss(theirs[0], parsed.data.html, id, { around: parsed.data.around, rem: parsed.data.rem })
  if (added.length > maxMixCss) return json({ code: 'large', error: t.notSaved(t.pageTooLarge) }, 400)
  const answer = { class: mixClass(id), css: added, id }
  // While the part is still being carried nothing is written: a drag that is given up leaves the page as it was.
  if (!parsed.data.store || !added) return json(answer)
  const now = String(mine[0].css ?? '')
  if (hasMix(now, id)) return json(answer)
  const look = markMix(id, added)
  if (new TextEncoder().encode(target!.blocks).length + look.length + parsed.data.html.length > maxCopyBytes) return json({ code: 'large', error: t.notSaved(t.pageTooLarge) }, 400)
  await rememberPage(env, site.id, slug, { minutes: 5 })
  // Only added to the end of the CSS, in one step: a save of the page that lands at the same moment is not undone,
  // and the page's own CSS is not read apart. Looks of parts that are gone are cut out when the page is saved.
  // The size is checked again in the same step: many parts let go at once cannot together grow the page past its limit.
  const done = await env.DB.prepare("UPDATE pages SET blocks = json_set(blocks, '$[0].css', COALESCE(json_extract(blocks, '$[0].css'), '') || ?), updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE site_id = ? AND slug = ? AND length(CAST(blocks AS BLOB)) + ? <= ?").bind(look, site.id, slug, new TextEncoder().encode(look).length + parsed.data.html.length, maxCopyBytes).run()
  if (!done.meta.changes) return json({ code: 'large', error: t.notSaved(t.pageTooLarge) }, 400)
  return json(answer)
}

/** The page parts are taken from, as the Mix panel shows it: the page as it is stored, with no code running and its links as written. */
async function mixView(env: Env, site: SiteRow, from: string) {
  const row = await env.DB.prepare('SELECT title, blocks FROM pages WHERE site_id = ? AND slug = ?').bind(site.id, from).first<{ blocks: string; title: string }>()
  let blocks: Block[] = []
  try { blocks = row ? (JSON.parse(row.blocks) as Block[]) : [] } catch { /* not a page to take parts from */ }
  if (!row || !isCopyPage(blocks)) return notFound()
  const page = renderCopy(site, { description: '', slug: from, title: row.title }, blocks[0], '/', false, true)
  const policy = copyEditorHeaders['Content-Security-Policy'].replace("script-src 'self'", "script-src 'none'").replace("frame-ancestors 'none'", "frame-ancestors 'self'")
  return html(page.replace('<head>', '<head><meta name="robots" content="noindex">'), 200, { ...copyEditorHeaders, 'Content-Security-Policy': policy })
}

function copyEditor(env: Env, site: SiteRow, desk: Desk, slug: string, title: string, block: Parameters<typeof renderCopy>[2]) {
  const t = officeText(site)
  const th = t.lang === 'th'
  const de = t.lang === 'de'
  // Picks the owner's words: Thai, German or English.
  const say = (thai: string, german: string, english: string) => (th ? thai : de ? german : english)
  const page = renderCopy(site, { description: '', slug, title }, block, '/', false, true)
  const data = JSON.stringify({ base: desk.base, download: desk.accountOwner, draft: Boolean(desk.draft), video: videoLimit(env), lang: th ? 'th' : de ? 'de' : 'en', slug }).replace(/</g, '\\u003c')
  const canPublish = allows(desk, 'publish') && !desk.draft
  const bar = `<div id="we-edit-bar" role="toolbar"><a href="${escapeHtml(desk.base)}/dashboard" target="_top">${say('← แดชบอร์ด', '← Dashboard', '← Dashboard')}</a><span id="we-edit-status">${say('คลิกเพื่อเลือก ลากเพื่อย้าย ดับเบิลคลิกเพื่อพิมพ์', 'Klicken zum Auswählen, ziehen zum Verschieben, Doppelklick zum Tippen', 'Click to select, drag to move, double-click to type')}</span><label id="we-edit-free-label"><input id="we-edit-free" type="checkbox">${say('วางแทรกระหว่างส่วน', 'Zwischen Teile einfügen', 'Drop between parts')}</label><button id="we-edit-doctor" type="button">${say('🩺 หมอเว็บ', '🩺 Website-Doktor', '🩺 Site doctor')}</button><button id="we-edit-layers" type="button">${say('🗂 เลเยอร์', '🗂 Ebenen', '🗂 Layers')}</button><button id="we-edit-add" type="button">${say('➕ เพิ่ม', '➕ Hinzufügen', '➕ Add')}</button><button id="we-edit-undo" type="button" disabled title="Ctrl+Z">${say('↶ เลิกทำ', '↶ Rückgängig', '↶ Undo')}</button><button id="we-edit-redo" type="button" disabled title="Ctrl+Y">${say('↷ ทำซ้ำ', '↷ Wiederholen', '↷ Redo')}</button><button id="we-edit-help" type="button" title="?">?</button><button id="we-edit-save" type="button" disabled>${say('บันทึก', 'Speichern', 'Save')}</button>${canPublish ? `<button id="we-edit-publish" type="button">${say('เผยแพร่', 'Veröffentlichen', 'Publish')}</button>` : ''}</div>`
  const tools = `${bar}<script id="copy-edit-data" type="application/json">${data}</script><link rel="stylesheet" href="/copy-editor.css"><script src="/video-upload.js"></script><script src="/copy-editor.js"></script><link rel="stylesheet" href="/mix.css"><script src="/mix.js"></script><script src="/hands.js"></script>`
  return html(page.replace(/<\/body>\s*<\/html>\s*$/, `${tools}</body></html>`).replace('<head>', '<head><meta name="robots" content="noindex">'), 200, { ...copyEditorHeaders, 'Content-Security-Policy': handsPolicy })
}

const copyEditSchema = z.object({
  html: z.string().min(1).max(maxCopyBytes).optional(),
  texts: z.array(z.object({ from: z.string().min(1).max(4000), nth: z.number().int().min(0).max(100_000), to: z.string().max(4000) })).max(500).optional(),
  images: z.array(z.object({ from: z.string().min(1).max(2000), to: z.string().trim().max(1000).refine((value) => value.startsWith('https://') || /^\/media\/\d+$/.test(value)) })).max(100).optional(),
})

async function saveCopy(request: Request, env: Env, site: SiteRow, slug: string) {
  const t = officeText(site)
  const parsed = copyEditSchema.safeParse(await request.json().catch((): null => null))
  if (!parsed.success) return json({ error: t.notSaved(firstProblem(parsed.error)) }, 400)
  const current = await env.DB.prepare('SELECT blocks FROM pages WHERE site_id = ? AND slug = ?').bind(site.id, slug).first<{ blocks: string }>()
  // A new website's home page is saved for the first time here, from the first page the editor showed.
  const first = !current && slug === 'home' ? firstFreePage(site) : null
  const blocks = current ? (JSON.parse(current.blocks) as Block[]) : first ? [first.block] : []
  if (!isCopyPage(blocks)) return json({ error: 'not found' }, 404)
  // The editor sends the whole page as the owner arranged it; it is cleaned again here, so nothing in it can run.
  const edited = parsed.data.html ? { block: { ...blocks[0], html: withoutConsentBoxes(await cleanEditedBody(parsed.data.html, Boolean(blocks[0].scripts))) }, notFound: [] as string[] } : editCopy(blocks[0], parsed.data)
  if (parsed.data.html && !edited.block.html.trim()) return json({ error: t.notSaved('the page would be empty') }, 400)
  // Parts mixed in from other pages (mix.ts): the look of one that was taken off the page is put aside, and comes back with it.
  if (parsed.data.html && (edited.block.mixGone || /\/\*mx:/.test(String(edited.block.css ?? '')))) {
    const settled = settleMix(String(edited.block.css ?? ''), edited.block.html, edited.block.mixGone)
    const { mixGone: _gone, ...rest } = edited.block
    edited.block = { ...rest, css: settled.css, ...(Object.keys(settled.gone).length ? { mixGone: settled.gone } : {}) }
  }
  // A React page keeps its app (block.app, block.route). If the page has grown so both no longer fit, the owner's page
  // is saved and stays still on the public page.
  const fits = (block: typeof edited.block) => new TextEncoder().encode(JSON.stringify([block])).length <= maxCopyBytes
  let still = false
  if (edited.block.app && !fits(edited.block)) {
    const { app: _, route: __, ...rest } = edited.block
    edited.block = rest
    still = true
  }
  const stored = JSON.stringify([edited.block])
  if (stored.length > maxCopyBytes) return json({ error: t.notSaved(t.pageTooLarge) }, 400)
  if (first) {
    await env.DB.prepare('INSERT INTO pages (site_id, slug, title, description, published, blocks) VALUES (?, ?, ?, ?, 1, ?) ON CONFLICT (site_id, slug) DO NOTHING').bind(site.id, slug, first.title, first.description, stored).run()
    return json({ ok: true, created: true, notFound: edited.notFound.length })
  }
  await rememberPage(env, site.id, slug)
  const write = (blocksNow: string, only?: string) =>
    env.DB.prepare(`UPDATE pages SET blocks = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE site_id = ? AND slug = ?${only === undefined ? '' : ' AND blocks = ?'}`).bind(...(only === undefined ? [blocksNow, site.id, slug] : [blocksNow, site.id, slug, only])).run()
  // Written only if the page is still as it was read. A part mixed in meanwhile added its look to the CSS (mixPart):
  // that look is taken over, so the part does not end up saved without it.
  const done = await write(stored, current!.blocks)
  if (!done.meta.changes) {
    const fresh = await env.DB.prepare('SELECT blocks FROM pages WHERE site_id = ? AND slug = ?').bind(site.id, slug).first<{ blocks: string }>()
    let freshBlocks: Block[] = []
    try { freshBlocks = fresh ? (JSON.parse(fresh.blocks) as Block[]) : [] } catch { /* written as it is, below */ }
    const was = String(blocks[0].css ?? '')
    const now = isCopyPage(freshBlocks) ? String(freshBlocks[0].css ?? '') : was
    if (parsed.data.html && now.length > was.length && now.startsWith(was)) {
      const settled = settleMix(String(edited.block.css ?? '') + now.slice(was.length), edited.block.html, edited.block.mixGone)
      const { mixGone: _gone, ...rest } = edited.block
      edited.block = { ...rest, css: settled.css, ...(Object.keys(settled.gone).length ? { mixGone: settled.gone } : {}) }
    }
    await write(JSON.stringify([edited.block]))
  }
  return json({ ok: true, notFound: edited.notFound.length, ...(still ? { still } : {}) })
}

// ---- The side panel: pages, products, shop and payment, the site's look, and publishing -----------------

// Settings the editor's panel may change. Email, API and code settings stay in the dashboard.
const panelKeys = ['name', 'tagline', 'style', 'headingFont', 'bodyFont', 'accent', 'background', 'text', 'footerText', 'phone', 'email', 'address',
  'cart', 'accounts', 'currency', 'payCard', 'payTransfer', 'transferDetails', 'payPromptPay', 'promptPayId', 'promptPayName', 'payCod', 'shippingFee', 'freeShippingOver'] as const
const panelSettings = z.object(Object.fromEntries(panelKeys.map((key) => [key, settingsShape[key]])) as { [K in (typeof panelKeys)[number]]: (typeof settingsShape)[K] }).strict()

async function panelData(env: Env, site: SiteRow, desk: Desk) {
  const settings = JSON.parse(site.settings) as Settings
  const [{ results: items }, { results: pages }, waiting, summary] = await Promise.all([
    allows(desk, 'products')
      ? env.DB.prepare("SELECT id, title, price, compare_price AS comparePrice, category, stock, body, image_url AS imageUrl, image_alt AS imageAlt, link_label AS linkLabel, link_href AS linkHref, published FROM items WHERE site_id = ? AND collection = 'products' ORDER BY sort, id LIMIT 200").bind(site.id).all()
      : Promise.resolve({ results: [] }),
    env.DB.prepare('SELECT slug, title, published, blocks FROM pages WHERE site_id = ? ORDER BY slug = \'home\' DESC, slug').bind(site.id).all<{ blocks: string; published: number; slug: string; title: string }>(),
    unpublishedChanges(env, site),
    allows(desk, 'publish') ? releaseSummary(env, site) : Promise.resolve(null),
  ])
  // What this site actually has, so the editor shows the tools for that and nothing else.
  const counts = await env.DB.prepare(`SELECT
      (SELECT COUNT(*) FROM items WHERE site_id = ?1) AS items,
      (SELECT COUNT(*) FROM data_tables WHERE site_id = ?1) AS tables,
      (SELECT COUNT(*) FROM customers WHERE site_id = ?1) AS customers,
      (SELECT COUNT(*) FROM entries WHERE site_id = ?1) AS entries,
      (SELECT COUNT(*) FROM orders WHERE site_id = ?1) AS orders`).bind(site.id).first<{ customers: number; entries: number; items: number; orders: number; tables: number }>()
  // The latest orders, members and form messages, shown in the editor itself.
  const [{ results: orders }, { results: members }, { results: messages }] = await Promise.all([
    allows(desk, 'orders')
      ? env.DB.prepare('SELECT id, name, phone, address, note, payment, status, total, money_prefix, money_suffix, created_at FROM orders WHERE site_id = ? ORDER BY id DESC LIMIT 30').bind(site.id).all<{ address: string; created_at: string; id: number; money_prefix: string; money_suffix: string; name: string; note: string; payment: string; phone: string; status: string; total: number }>()
      : Promise.resolve({ results: [] as never[] }),
    allows(desk, 'customers') ? env.DB.prepare('SELECT name, email, created_at FROM customers WHERE site_id = ? ORDER BY id DESC LIMIT 30').bind(site.id).all<{ created_at: string; email: string; name: string }>() : Promise.resolve({ results: [] as never[] }),
    allows(desk, 'messages') ? env.DB.prepare('SELECT form, page, data, status, created_at FROM entries WHERE site_id = ? ORDER BY id DESC LIMIT 30').bind(site.id).all<{ created_at: string; data: string; form: string; page: string; status: string }>() : Promise.resolve({ results: [] as never[] }),
  ])
  const used = new Set(pages.flatMap((page) => { try { return (JSON.parse(page.blocks) as Block[]).map((block) => block.type) } catch { return [] } }))
  const content = pages.filter((page) => page.blocks !== '[]').length
  return {
    owner: !desk.staff,
    canProducts: allows(desk, 'products'),
    canPublish: allows(desk, 'publish'),
    settings: desk.staff ? {} : Object.fromEntries(panelKeys.map((key) => [key, settings[key] ?? null])),
    fonts: siteFontNames,
    styles: siteStyles,
    items,
    pages: pages.map((page) => ({ slug: page.slug, title: page.title, published: Boolean(page.published) })),
    has: {
      empty: content === 0 && !counts?.items && !counts?.tables,
      shop: Boolean(settings.cart || counts?.items || used.has('collection')),
      members: Boolean(settings.accounts || counts?.customers || used.has('record')),
      forms: Boolean(used.has('form') || counts?.entries),
      data: Boolean(counts?.tables || used.has('table') || used.has('records') || used.has('record-form')),
      orders: counts?.orders ?? 0,
      customers: counts?.customers ?? 0,
      entries: counts?.entries ?? 0,
      tables: counts?.tables ?? 0,
    },
    orders: orders.map((order) => ({ id: order.id, name: order.name, phone: order.phone, address: order.address, note: order.note, payment: order.payment, status: order.status, total: formatMoney(order.total, order.money_prefix, order.money_suffix), at: order.created_at })),
    orderStatuses,
    members: members.map((member) => ({ name: member.name, email: member.email, at: member.created_at })),
    messages: messages.map((entry) => {
      let fields: Record<string, unknown> = {}
      try { fields = JSON.parse(entry.data) } catch { /* shown empty */ }
      return { form: entry.form, page: entry.page, status: entry.status, at: entry.created_at, fields: Object.entries(fields).slice(0, 8).map(([key, value]) => [key, String(value ?? '').slice(0, 300)]) }
    }),
    // Card payments need the owner's Stripe account connected to the site.
    cardReady: Boolean(env.STRIPE_SECRET_KEY && env.STRIPE_WEBHOOK_SECRET),
    // null: never published, so everything waits. Otherwise the pages and settings that differ from the live site.
    waiting: waiting ? waiting.pages.length + (waiting.settings ? 1 : 0) : null,
    problems: summary?.problems ?? [],
  }
}

async function saveSettings(request: Request, env: Env, site: SiteRow, desk: Desk) {
  if (desk.staff) return json({ error: inGerman(site, 'Nur der Inhaber kann diese Einstellungen ändern.', 'Only the owner can change these settings.') }, 403)
  const body = (await request.json().catch((): null => null)) as Record<string, unknown> | null
  // Empty boxes come as null: they remove the setting, so they are not checked like values.
  const given = Object.fromEntries(Object.entries(body ?? {}).filter(([, value]) => value !== null && value !== ''))
  const cleared = Object.keys(body ?? {}).filter((key) => (body![key] === null || body![key] === '') && key !== 'name' && (panelKeys as readonly string[]).includes(key))
  const parsed = panelSettings.safeParse(given)
  if (!parsed.success) return json({ error: firstProblem(parsed.error), field: parsed.error.issues[0]?.path[0] ?? null }, 400)
  const current = JSON.parse(site.settings) as Settings
  const next: Settings = { ...current }
  // An emptied box or a font set back to the style's own removes the setting.
  for (const key of cleared) delete (next as Record<string, unknown>)[key]
  Object.assign(next, parsed.data)
  await env.DB.prepare("UPDATE sites SET settings = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?").bind(JSON.stringify(next), site.id).run()
  return json({ ok: true })
}

async function saveProduct(request: Request, env: Env, site: SiteRow, desk: Desk) {
  if (!allows(desk, 'products')) return json({ error: inGerman(site, 'Sie dürfen keine Produkte ändern.', 'You may not change products.') }, 403)
  const body = (await request.json().catch((): null => null)) as Record<string, unknown> | null
  const id = typeof body?.id === 'number' && Number.isInteger(body.id) && body.id > 0 ? body.id : undefined
  if (body?.delete === true && id) {
    await env.DB.batch([
      env.DB.prepare('DELETE FROM item_variants WHERE item_id = ? AND item_id IN (SELECT id FROM items WHERE site_id = ?)').bind(id, site.id),
      env.DB.prepare('DELETE FROM items WHERE id = ? AND site_id = ?').bind(id, site.id),
    ])
    return json({ ok: true })
  }
  const { id: _, delete: __, ...fields } = body ?? {}
  const parsed = itemSchema.safeParse({ collection: 'products', ...fields })
  if (!parsed.success) return json({ error: firstProblem(parsed.error), field: parsed.error.issues[0]?.path[0] ?? null }, 400)
  if (!id) {
    const count = await env.DB.prepare('SELECT COUNT(*) AS total FROM items WHERE site_id = ?').bind(site.id).first<{ total: number }>()
    if ((count?.total ?? 0) >= 500) return json({ error: inGerman(site, 'Eine Website kann bis zu 500 Einträge haben.', 'A site can have up to 500 items.') }, 400)
  }
  const saved = await writeItem(env, site.id, parsed.data, id)
  return saved ? json({ ok: true, id: saved }) : json({ error: 'not found' }, 404)
}

/** Brings the products of the owner's Shopify shop in, one page of the shop's list per call. */
async function pullShopify(request: Request, env: Env, site: SiteRow, desk: Desk) {
  if (!allows(desk, 'products')) return json({ error: inGerman(site, 'Sie dürfen keine Produkte ändern.', 'You may not change products.') }, 403)
  const body = (await request.json().catch((): null => null)) as { page?: unknown; shop?: unknown } | null
  const page = typeof body?.page === 'number' && Number.isInteger(body.page) && body.page >= 1 && body.page <= 10 ? body.page : 1
  const result = await pullFromShopify(env, site, typeof body?.shop === 'string' ? body.shop : '', page)
  return json(result, result.error ? 400 : 200)
}

/** A new page from a title: its address comes from the title, or page-2, page-3 … for titles in other scripts. */
async function newPage(request: Request, env: Env, site: SiteRow, desk: Desk) {
  const body = (await request.json().catch((): null => null)) as { from?: unknown; title?: unknown } | null
  const title = String(body?.title ?? '').trim().slice(0, 120)
  if (!title) return json({ error: inGerman(site, 'Geben Sie der Seite einen Namen.', 'Give the page a name.') }, 400)
  // From a page moved from another website: the new page is a copy of it, with its look, to change from there.
  const from = typeof body?.from === 'string' && /^[a-z0-9-]{1,60}$/.test(body.from) ? await env.DB.prepare('SELECT blocks FROM pages WHERE site_id = ? AND slug = ?').bind(site.id, body.from).first<{ blocks: string }>() : null
  const fromBlocks = from ? (JSON.parse(from.blocks) as Block[]) : null
  // A page drawn here from sections starts new with its title, and opens in the free drag editor all the same.
  const startWith = fromBlocks && isCopyPage(fromBlocks) && fromBlocks[0].source !== 'web-end' ? from!.blocks : JSON.stringify([{ type: 'hero', heading: title }])
  const { results } = await env.DB.prepare('SELECT slug FROM pages WHERE site_id = ?').bind(site.id).all<{ slug: string }>()
  if (results.length >= maxPagesPerSite) return json({ error: inGerman(site, `Eine Website kann bis zu ${maxPagesPerSite} Seiten haben.`, `A site can have up to ${maxPagesPerSite} pages.`) }, 400)
  const taken = new Set(results.map((row) => row.slug))
  const base = title.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50).replace(/-+$/, '') || 'page'
  let slug = pageSlugSchema.safeParse(base).success && !taken.has(base) ? base : ''
  for (let n = 2; !slug; n++) if (!taken.has(`${base}-${n}`) && pageSlugSchema.safeParse(`${base}-${n}`).success) slug = `${base}-${n}`
  await rememberPage(env, site.id, slug)
  await env.DB.prepare('INSERT INTO pages (site_id, slug, title, description, published, blocks) VALUES (?, ?, ?, ?, 1, ?)')
    .bind(site.id, slug, title, title, startWith).run()
  return json({ ok: true, slug, url: `${desk.base}/editor/${slug}` })
}

/** Deletes the page being edited. The home page stays: every site has one. */
async function deletePage(env: Env, site: SiteRow, slug: string) {
  if (slug === 'home') return json({ error: ({ th: 'ลบหน้าแรกไม่ได้', de: 'Die Startseite kann nicht gelöscht werden.', en: 'The home page cannot be deleted.' })[officeText(site).lang] }, 400)
  await rememberPage(env, site.id, slug)
  const result = await env.DB.prepare('DELETE FROM pages WHERE site_id = ? AND slug = ?').bind(site.id, slug).run()
  return result.meta.changes ? json({ ok: true }) : json({ error: 'not found' }, 404)
}

async function changeOrder(request: Request, env: Env, site: SiteRow, desk: Desk) {
  if (!allows(desk, 'orders')) return json({ error: 'You may not change orders.' }, 403)
  const body = (await request.json().catch((): null => null)) as { id?: unknown; status?: unknown } | null
  const id = typeof body?.id === 'number' && Number.isInteger(body.id) ? body.id : 0
  const status = typeof body?.status === 'string' && orderStatuses.includes(body.status) ? body.status : ''
  if (!id || !status) return json({ error: 'not found' }, 400)
  const result = await setOrderStatus(env, site.id, id, status, { actor: desk.staff ? 'staff' : 'owner', origin: new URL(request.url).origin, staff: desk.staff })
  if (result === 'missing') return json({ error: 'not found' }, 404)
  if (result === 'no-stock') return json({ error: officeText(site).noStock }, 409)
  return json({ ok: true })
}

async function publishNow(env: Env, site: SiteRow, desk: Desk) {
  if (!allows(desk, 'publish') || desk.draft) return json({ error: inGerman(site, 'Sie dürfen nicht veröffentlichen.', 'You may not publish.') }, 403)
  const published = await publishVersion(env, site, ({ th: 'เผยแพร่จากตัวแก้เว็บ', de: 'Im Editor veröffentlicht', en: 'Published from the editor' })[officeText(site).lang])
  return published.error ? json({ error: published.error }, 409) : json({ ok: true, version: published.id })
}

// ---- History: the page's saved copies and the site's published versions, shown and put back from the editors --

async function pageHistory(env: Env, site: SiteRow, desk: Desk, slug: string) {
  const live = await findLivePage(env, site, slug)
  const current = await env.DB.prepare('SELECT blocks, updated_at FROM pages WHERE site_id = ? AND slug = ?').bind(site.id, slug).first<{ blocks: string; updated_at: string }>()
  const liveBlocks = live?.blocks ?? null
  const canPublish = allows(desk, 'publish')
  return {
    canPublish,
    current: { at: current?.updated_at ?? null, live: Boolean(current && liveBlocks !== null && current.blocks === liveBlocks) },
    pages: await pageHistoryList(env, site.id, slug, liveBlocks, current?.blocks ?? null),
    site: canPublish ? { live: site.live_version ?? null, versions: await listVersions(env, site.id) } : null,
  }
}

// A saved copy drawn as visitors would see it, inside the History panel's frame. Nothing in it runs or can be used:
// the page allows no scripts, and links and forms are switched off.
async function showRevision(env: Env, site: SiteRow, slug: string, id: number) {
  const revision = await pageRevision(env, site.id, slug, id)
  if (!revision) return notFound()
  const blocks = JSON.parse(revision.blocks) as Block[]
  const items = isCopyPage(blocks) ? new Map() : await loadItems(env, site.id, blocks, null)
  const page = { blocks, description: revision.description, slug, title: revision.title }
  const still = '<style>a,button,input,select,textarea,label,form,summary{pointer-events:none!important}</style>'
  const body = renderPage(site, page, { canonical: '/', customer: null, items })
    .replace(/<iframe class="custom-html"[^>]*><\/iframe>/g, '')
    .replace('</head>', `<meta name="robots" content="noindex">${still}</head>`)
  const headers = isCopyPage(blocks) ? { ...privateHeaders, 'Content-Security-Policy': copyEditorHeaders['Content-Security-Policy'].replace("script-src 'self'", "script-src 'none'") } : privateHeaders
  return html(body, 200, { ...headers, 'Cache-Control': 'no-store' })
}

async function restoreFromHistory(request: Request, env: Env, site: SiteRow, desk: Desk, slug: string) {
  const body = (await request.json().catch((): null => null)) as { id?: unknown; site?: unknown } | null
  const id = typeof body?.id === 'number' && Number.isInteger(body.id) && body.id > 0 ? body.id : null
  if (!id) return json({ error: inGerman(site, 'Wählen Sie eine Version.', 'Choose a version.') }, 400)
  if (body?.site === true) {
    // The whole site back to a published version: the live site changes at once, so only those who may publish.
    if (!allows(desk, 'publish')) return json({ error: inGerman(site, 'Sie dürfen nicht veröffentlichen.', 'You may not publish.') }, 403)
    return (await restoreVersion(env, site, id)) ? json({ ok: true }) : json({ error: ({ th: 'ย้อนกลับไม่ได้ ลองโหลดหน้าใหม่แล้วลองอีกครั้ง', de: 'Diese Version konnte nicht wiederhergestellt werden. Laden Sie die Seite neu und versuchen Sie es noch einmal.', en: 'That version could not be restored. Reload and try again.' })[officeText(site).lang] }, 409)
  }
  // One page back to a saved copy. The page as it is now is kept first, so this can be undone the same way.
  return (await restorePageRevision(env, site.id, slug, id)) ? json({ ok: true }) : notFound()
}

async function uploadImage(request: Request, env: Env, site: SiteRow) {
  const file = (await request.formData().catch((): null => null))?.get('file')
  if (!(file instanceof File) || !file.size) return json({ error: officeText(site).chooseImage }, 400)
  const stored = await saveImage(env, site.id, file)
  return stored.error ? json({ error: stored.error }, 400) : json({ url: stored.url })
}

// ---- Files somebody brings in (files-page.ts is where they drop them, upload.ts reads them) ----

async function addFile(request: Request, env: Env, site: SiteRow) {
  const file = (await request.formData().catch((): null => null))?.get('file')
  if (!(file instanceof File) || !file.size) return json({ error: 'empty' }, 400)
  const stored = await saveUploadedFile(env, site, file)
  return stored.error ? json({ error: stored.error }, 400) : json({ url: stored.url })
}

async function addUploadedPage(request: Request, env: Env, site: SiteRow, slug: string) {
  const parsed = uploadSchema.safeParse(await request.json().catch((): null => null))
  if (!parsed.success) return json({ error: firstProblem(parsed.error) }, 400)
  if (parsed.data.slug !== slug) return json({ error: 'not found' }, 404)
  const count = await env.DB.prepare('SELECT COUNT(*) AS total FROM pages WHERE site_id = ? AND slug != ?').bind(site.id, slug).first<{ total: number }>()
  if ((count?.total ?? 0) >= maxPagesPerSite) return json({ error: 'too many pages' }, 400)
  const saved = await saveUpload(env, site, parsed.data)
  return 'error' in saved ? json({ error: saved.error }, 400) : json({ ok: true, ...saved })
}

/**
 * /editor/<page>, and POST to it to save; POST /editor/<page>/image to upload a photo.
 * GET /editor/<page>/media/<id> shows an uploaded photo, which visitors can't see before the first publish.
 */
export async function handleEditor(request: Request, env: Env, site: SiteRow, desk: Desk, slug: string | undefined, action: string | undefined, extra: string | undefined) {
  const page = slug && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) ? slug : null
  if (!page) return notFound()
  if (request.method === 'GET' && action === 'media' && /^\d{1,12}$/.test(extra ?? '')) {
    const image = await showImage(env, site.id, extra!, request.headers.get('range'))
    if (!image) return notFound()
    const headers = new Headers(image.headers)
    headers.set('Cache-Control', 'private, max-age=3600')
    headers.set('Referrer-Policy', 'no-referrer')
    return new Response(image.body, { headers, status: image.status })
  }
  if (request.method === 'GET' && action === 'mix' && extra && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(extra)) return mixView(env, site, extra)
  if (extra) return notFound()
  if (request.method === 'GET' && !action) return editorPage(env, site, desk, page)
  // The site doctor: what it finds (GET), and its fixes (POST with an optional code and page).
  if (action === 'history' && request.method === 'GET') {
    const shown = new URL(request.url).searchParams.get('show') ?? ''
    if (/^\d{1,12}$/.test(shown)) return showRevision(env, site, page, Number(shown))
    return json(await pageHistory(env, site, desk, page))
  }
  if (action === 'mix' && request.method === 'GET') return json({ canAdd: desk.accountOwner, pages: await mixSources(env, site, page), ...(desk.accountOwner ? { slugs: await pageSlugs(env, site) } : {}) })
  if (action === 'doctor' && request.method === 'GET') return json(await examineSite(env, site, await findProblems(env, site)))
  if (action === 'doctor' && request.method === 'POST') {
    const body = (await request.json().catch((): null => null)) as { code?: unknown; page?: unknown } | null
    const code = typeof body?.code === 'string' && ['files', 'alt', 'links', 'description'].includes(body.code) ? body.code : undefined
    const target = typeof body?.page === 'string' && /^[a-z0-9-]{1,60}$/.test(body.page) ? body.page : undefined
    const done = await fixSite(env, site, { code, page: target })
    return json({ ...done, ...(await examineSite(env, site, await findProblems(env, site))) })
  }
  if (request.method !== 'POST') return notFound()
  if (!action) return savePage(request, env, site, page)
  if (action === 'add-file') return desk.accountOwner ? addFile(request, env, site) : notFound()
  if (action === 'add-page') return desk.accountOwner ? addUploadedPage(request, env, site, page) : notFound()
  // A draft has no shop and no settings of its own yet.
  if (desk.draft && ['order', 'product', 'settings', 'shopify'].includes(action)) return notFound()
  if (action === 'image') return uploadImage(request, env, site)
  if (action === 'video') {
    const taken = await takeVideoPart(request, env, site)
    return json(taken, 'error' in taken ? 400 : 200)
  }
  if (action === 'copy') return saveCopy(request, env, site, page)
  if (action === 'mix') return mixPart(request, env, site, page)
  if (action === 'panel') return json(await panelData(env, site, desk))
  if (action === 'settings') return saveSettings(request, env, site, desk)
  if (action === 'product') return saveProduct(request, env, site, desk)
  if (action === 'shopify') return pullShopify(request, env, site, desk)
  if (action === 'new-page') return newPage(request, env, site, desk)
  if (action === 'delete-page') return deletePage(env, site, page)
  if (action === 'publish') return publishNow(env, site, desk)
  if (action === 'order') return changeOrder(request, env, site, desk)
  if (action === 'restore') return restoreFromHistory(request, env, site, desk, page)
  return notFound()
}
