// The site as plain files: one HTML file per page with its photos and fonts, in a ZIP. It opens by double-click and can
// be put on any web host. It is made from the working copy, so it holds what the owner last saved. The page's own code,
// if it was brought in as files, is in it as it was.
import { siteShop } from './shopify-link'
import { isCopyPage, renderCopy } from './copying'
import { loadPageRecords } from './data'
import { loadItems } from './items'
import { localizePage, localizeSite } from './languages'
import { fontsInUse, zip } from './nextjs'
import { officeText } from './office-words'
import { renderPage } from './render'
import { loadTableBlocks } from './table-block'
import type { Block, Env, PageRow, Settings, SiteRow } from './types'
import { mediaBytes } from './video'
import { framed, shopLinks, shopOrigin, splitPage } from './split-page'

export { shopLinks, shopOrigin } from './split-page'

const maxBytes = 40_000_000
const endings: Record<string, string> = { 'font/otf': 'otf', 'font/ttf': 'ttf', 'font/woff': 'woff', 'font/woff2': 'woff2', 'video/mp4': 'mp4', 'video/webm': 'webm', 'image/gif': 'gif', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/svg+xml': 'svg', 'image/webp': 'webp' }
// These show what the server knows at that moment, so in a file they stand still.
const live = new Set(['collection', 'form', 'html', 'record', 'records', 'table'])

const words = {
  en: { open: 'Open index.html with a double-click, or put all these files on any web host.', pages: 'Pages:', still: 'These pages have parts that need a server (forms, products, members, custom code). In these files they only show how they looked:' },
  th: { open: 'ดับเบิลคลิก index.html เพื่อเปิด หรือเอาไฟล์ทั้งหมดไปวางบนโฮสต์ไหนก็ได้', pages: 'หน้า:', still: 'หน้าต่อไปนี้มีส่วนที่ต้องใช้เซิร์ฟเวอร์ (ฟอร์ม สินค้า สมาชิก โค้ดพิเศษ) ในไฟล์เหล่านี้จะเห็นแค่หน้าตา:' },
  de: { open: 'Öffnen Sie index.html mit einem Doppelklick, oder laden Sie alle Dateien auf einen beliebigen Webspace.', pages: 'Seiten:', still: 'Diese Seiten haben Teile, die einen Server brauchen (Formulare, Produkte, Mitglieder, eigener Code). In diesen Dateien sieht man nur ihr Aussehen:' },
}

export async function staticZip(env: Env, working: SiteRow, origin: string, draft = false) {
  const site = localizeSite(working, null)
  const settings = JSON.parse(site.settings) as Settings
  const [{ results: rows }, { results: media }] = await Promise.all([
    env.DB.prepare("SELECT slug, title, description, published, blocks, translations FROM pages WHERE site_id = ? AND published = 1 ORDER BY slug = 'home' DESC, slug").bind(site.id).all<PageRow>(),
    env.DB.prepare("SELECT id, type, size + CASE WHEN type LIKE 'video/%' THEN COALESCE((SELECT SUM(p.size) FROM media p WHERE p.site_id = media.site_id AND p.source LIKE 'part:' || media.id || ':%'), 0) ELSE 0 END AS size FROM media WHERE site_id = ? AND type != 'video/part'").bind(site.id).all<{ id: number; size: number; type: string }>(),
  ])
  if (!rows.length) return { error: 'empty' as const }
  const typeOf = new Map(media.map((row) => [row.id, row]))
  const slugs = new Set(rows.map((row) => row.slug))
  // A page brought in as a file keeps that file's name, which its code may lead to.
  const names = new Map<string, string>()
  for (const row of rows) {
    const blocks = JSON.parse(row.blocks) as Block[]
    const file = row.slug === 'home' ? 'index.html' : isCopyPage(blocks) && /^[\w.-]{1,80}\.html?$/.test(blocks[0].file ?? '') ? blocks[0].file! : `${row.slug}.html`
    names.set(row.slug, [...names.values()].includes(file) ? `${row.slug}.html` : file)
  }
  const fileOf = (slug: string) => names.get(slug) ?? `${slug}.html`
  const used = new Set<number>()
  const templates = new Set<string>()
  let ownLook = false

  // An address that starts at the site's root would lead nowhere in a file on somebody's computer.
  const address = (value: string) => {
    const [path, rest] = [/^[^?#]*/.exec(value)![0], value.replace(/^[^?#]*/, '')]
    const slug = path === '/' ? 'home' : path.slice(1).replace(/\/$/, '')
    if (slugs.has(slug)) return `${fileOf(slug)}${rest}`
    if (/^\/(media|templates)\//.test(path) || value.startsWith('//')) return value
    // The cart, logins and the like are only on the site itself.
    return draft ? '#' : `${origin}${value}`
  }
  const sheetName = (name: string) => {
    ownLook = true
    return name === 'site' ? 'site.css' : 'fonts.css'
  }
  // Scripts stay exactly as they are, apart from where their photos are.
  const outsideScripts = (html: string, change: (text: string) => string) =>
    html.split(/(<script\b[\s\S]*?<\/script\s*>)/i).map((part, index) => (index % 2 ? part : change(part))).join('')
  const settle = (html: string) =>
    outsideScripts(html, (text) =>
      text
        .replace(/<link rel="canonical"[^>]*>\n?/g, '')
        .replace(/<link rel="alternate" hreflang[^>]*>\n?/g, '')
        .replace(/<link rel="stylesheet" href="\/(fonts\/fonts|site)\.css">/g, (_, name: string) => `<link rel="stylesheet" href="${sheetName(name)}">`)
        .replace(/@import url\("\/(fonts\/fonts|site)\.css"\);/g, (_, name: string) => `@import url("${sheetName(name)}");`)
        .replace(/(\s(?:href|action)=")(\/[^"]*)"/gi, (_, before: string, value: string) => `${before}${address(value)}"`),
    )
      .replace(/\/media\/(\d+)(?:\.[a-z0-9]{3,5})?(?![\w.])/g, (all, id: string) => {
        const row = typeOf.get(Number(id))
        if (!row) return all
        used.add(row.id)
        return `media/${id}.${endings[row.type] ?? 'bin'}`
      })
      .replace(/\/(templates\/[a-z0-9-]+\.jpg)/g, (_, file: string) => {
        templates.add(file)
        return file
      })

  const encoder = new TextEncoder()
  const files: { bytes: Uint8Array; path: string }[] = []
  const still: string[] = []
  const bodyTags: string[] = []
  let runsApp = false
  for (const row of rows) {
    const page = localizePage({ ...row, blocks: JSON.parse(row.blocks) as Block[] }, null)
    const blocks = page.blocks
    let html: string
    if (isCopyPage(blocks)) {
      html = renderCopy(site, page, blocks[0], '/', true)
      // A React page's app runs with we-live.js, which comes along in the files.
      if (blocks[0].app) {
        html = html.replace('<script src="/we-live.js"></script>', '<script src="we-live.js"></script>')
        runsApp = true
      }
    } else {
      const actor = { admin: false, customer: null }
      const [items, records] = await Promise.all([loadItems(env, site.id, blocks, null), loadPageRecords(env, site.id, blocks, actor).then((loaded) => loadTableBlocks(env, site.id, blocks, actor, new URLSearchParams(), loaded))])
      html = renderPage(site, page, { canonical: '/', customer: null, items, records }).replace(/<iframe class="custom-html"[^>]*><\/iframe>/g, '')
      if (blocks.some((block) => live.has(String(block.type)))) still.push(fileOf(row.slug))
    }
    bodyTags.push(/<body\b[^>]*>/.exec(html)?.[0] ?? '')
    files.push({ bytes: encoder.encode(settle(html)), path: fileOf(row.slug) })
  }

  const asset = async (path: string) => {
    const response = await env.ASSETS.fetch(new Request(new URL(path, origin)))
    return response.ok ? response : null
  }
  if (ownLook) {
    const [fontCss, siteCss] = await Promise.all(['/fonts/fonts.css', '/site.css'].map((path) => asset(path).then((found) => found?.text() ?? '')))
    const faces = fontsInUse(fontCss, siteCss, bodyTags)
    const names = [...new Set(faces.flatMap((face) => [...face.matchAll(/url\(\/(fonts\/[^)]+)\)/g)].map((match) => match[1])))].slice(0, 24)
    files.push({ bytes: encoder.encode(faces.join('\n').replaceAll('url(/fonts/', 'url(fonts/')), path: 'fonts.css' }, { bytes: encoder.encode(siteCss), path: 'site.css' })
    for (const name of names) {
      const found = await asset(`/${name}`)
      if (found) files.push({ bytes: new Uint8Array(await found.arrayBuffer()), path: name })
    }
  }
  if (runsApp) {
    const found = await asset('/we-live.js')
    if (found) files.push({ bytes: new Uint8Array(await found.arrayBuffer()), path: 'we-live.js' })
  }
  for (const path of [...templates].slice(0, 12)) {
    const found = await asset(`/${path}`)
    if (found) files.push({ bytes: new Uint8Array(await found.arrayBuffer()), path })
  }
  // A Worker has little memory, so a very large site is refused rather than cut short.
  if ([...used].reduce((sum, id) => sum + (typeOf.get(id)?.size ?? 0), 0) > maxBytes) return { error: 'large' as const }
  for (const id of used) {
    const bytes = await mediaBytes(env, site.id, id)
    if (bytes) files.push({ bytes, path: `media/${id}.${endings[typeOf.get(id)!.type] ?? 'bin'}` })
  }
  const say = words[officeText(working).lang as keyof typeof words] ?? words.en
  const readme = [settings.name, '', say.open, '', say.pages, ...rows.map((row) => fileOf(row.slug)), ...(still.length ? ['', say.still, ...still] : []), '']
  files.push({ bytes: encoder.encode(`﻿${readme.join('\r\n')}`), path: 'README.txt' })
  const name = settings.name.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'website'
  return { bytes: zip(files), name: `${name}.zip` }
}

const attribute = (text: string) => text.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/'/g, '&#39;')

/** One page as code for a Shopify page (Online Store, Pages, the <> button). The page sits in its own frame, so the
 * shop's theme and the page do not change each other's look. Photos, videos and fonts stay on this site, and links
 * open in the whole window. The frame grows to the page's height. */
export async function shopifyCode(env: Env, working: SiteRow, origin: string, slug: string, known?: string[]) {
  const site = localizeSite(working, null)
  const [row, slugs] = await Promise.all([
    env.DB.prepare('SELECT slug, title, description, published, blocks, translations FROM pages WHERE site_id = ? AND slug = ?').bind(site.id, slug).first<PageRow>(),
    known ?? env.DB.prepare('SELECT slug FROM pages WHERE site_id = ?').bind(site.id).all<{ slug: string }>().then(({ results }) => results.map((one) => one.slug)),
  ])
  if (!row) return { error: 'empty' as const }
  const page = localizePage({ ...row, blocks: JSON.parse(row.blocks) as Block[] }, null)
  const blocks = page.blocks
  let html: string
  // Inside the shop, its buy buttons use the shop's own cart (public/we-shop.js); tktf.at fills in the stand-in address.
  if (isCopyPage(blocks)) html = renderCopy(site, page, blocks[0], '/', true, false, (await siteShop(env, working)) || shopOrigin)
  else {
    const actor = { admin: false, customer: null }
    const [items, records] = await Promise.all([loadItems(env, site.id, blocks, null), loadPageRecords(env, site.id, blocks, actor).then((loaded) => loadTableBlocks(env, site.id, blocks, actor, new URLSearchParams(), loaded))])
    html = renderPage(site, page, { canonical: '/', customer: null, items, records })
  }
  // Links to the site's own pages lead to the same pages in the shop. Other addresses that start at the root lead to
  // this site; links leave the frame.
  html = shopLinks(html, slugs)
  const base = `<base href="${origin}/" target="_top">`
  html = /<head\b[^>]*>/i.test(html) ? html.replace(/<head\b[^>]*>/i, (head) => `${head}${base}`) : `${base}${html}`
  const title = page.title || 'Page'
  // The page's address in the shop: its own, or for the front page one made from its title.
  const named = (page.title || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60)
  // For the shop's own header, middle and footer: the page cut in three, when it has a header and a footer of its own.
  const cut = splitPage(html)
  const parts = cut ? { header: framed(cut.header, title, 'header'), main: framed(cut.main, title, 'main'), footer: framed(cut.footer, title, 'footer') } : undefined
  return { code: framed(html, title, 'main'), handle: slug === 'home' ? named || 'start' : slug.toLowerCase(), parts, title: page.title || slug }
}

/** Every page as Shopify code, the front page first, for sending the whole site at once. A page hidden here comes
 * with hidden: true, so it can stay hidden in the shop too. New pages start hidden, and leaving them out sent only
 * the front page. */
export async function shopifyPages(env: Env, working: SiteRow, origin: string) {
  const { results } = await env.DB.prepare('SELECT slug, published FROM pages WHERE site_id = ?').bind(working.id).all<{ slug: string; published: number }>()
  const slugs = results.map((one) => one.slug)
  const hidden = new Set(results.filter((one) => !one.published).map((one) => one.slug))
  const chosen = [...slugs].sort((a, b) => Number(b === 'home') - Number(a === 'home') || Number(hidden.has(a)) - Number(hidden.has(b)) || (a < b ? -1 : a > b ? 1 : 0)).slice(0, 30)
  if (!chosen.length) return { error: 'empty' as const }
  const pages = []
  // One after another, so a Worker's little memory holds one page at a time while it is made.
  for (const slug of chosen) {
    const made = await shopifyCode(env, working, origin, slug, slugs)
    if (!('error' in made)) pages.push({ slug, ...made, hidden: hidden.has(slug) })
  }
  return pages.length ? { pages } : { error: 'empty' as const }
}
