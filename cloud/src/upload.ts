// A website somebody made elsewhere (often with an AI), brought in as files: each HTML file becomes a page for the free
// drag editor. Its words and look are kept as they are, and its own code is kept beside the page: the code never runs
// in the editor or the back office, only on the public page, caged (see cagedHeaders in http.ts).
import { z } from 'zod'
import { copier, decodeEntities, maxCopyBytes, readSheet, withoutConsentBoxes, type CopyBlock, type PageScript } from './copying'
import { saveCopiedFile } from './items'
import { pageSlugSchema } from './mcp'
import { defaultSiteNames } from './owner'
import { rememberPage } from './page-history'
import type { Env, Settings, SiteRow } from './types'

const path = z.string().min(1).max(300)
const texts = z.record(path, z.string().max(1_500_000))
export const uploadSchema = z.object({
  // A page of a React project: the built app, which runs in a hidden twin of the public page (public/we-live.js), and its route.
  app: z.string().max(1_200_000).optional(),
  assets: z.record(path, z.string().regex(/^\/media\/\d{1,12}$/)).default({}),
  css: texts.default({}),
  // The style rules the page's own code wrote when the browser ran it (Tailwind's, for example), so the editor shows its look.
  drawnCss: z.string().max(1_000_000).default(''),
  // A page nobody visits: "Mix websites" keeps it only to take parts from (public/mix.js).
  hidden: z.boolean().optional(),
  html: z.string().min(1).max(1_500_000),
  js: texts.default({}),
  pages: z.record(path, pageSlugSchema).default({}),
  path,
  route: z.string().max(200).regex(/^\/[\w\-./]*$/).optional(),
  slug: pageSlugSchema,
})
export type Upload = z.infer<typeof uploadSchema>

/** Where a reference in one of the files leads: a path among the files, or null for anything outside. */
export function fileAt(from: string, reference: string) {
  const value = reference.trim()
  if (!value || /^([a-z][a-z0-9+.-]*:|\/\/|#)/i.test(value)) return null
  try {
    return decodeURIComponent(new URL(value, `http://files.invalid/${from.split('/').map(encodeURIComponent).join('/')}`).pathname.slice(1))
  } catch {
    return null
  }
}

const removed = new Set(['noscript', 'iframe', 'object', 'embed', 'applet', 'base', 'frame', 'frameset', 'template', 'portal', 'meta', 'title'])
const rootAttribute = /^(class|style|dir|lang|id|data-[\w:.-]+)$/i

export async function readUpload(env: Env, siteId: number, upload: Upload) {
  const { assets, css, js, pages } = upload
  const missing = new Set<string>()
  const notKept = new Set<string>()
  const asset = (from: string, reference: string) => {
    const at = fileAt(from, reference)
    if (at === null) return reference
    if (assets[at]) return assets[at]
    missing.add(at)
    return reference
  }
  const styleUrls = (from: string, text: string) =>
    text.replace(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^"')]*))\s*\)/gi, (all, a?: string, b?: string, c?: string) => {
      const value = a ?? b ?? c ?? ''
      return fileAt(from, value) === null ? all : `url("${asset(from, value)}")`
    })
  const work = copier(env, siteId)
  const sheet = async (from: string, text: string, depth = 0): Promise<string> => {
    const imports: string[] = []
    const own = text.replace(/@import\s+(?:url\(\s*)?["']?([^"')\s;]+)["']?\s*\)?\s*([^;]*);/gi, (_, address: string) => {
      imports.push(address)
      return ''
    })
    let before = ''
    for (const address of depth < 5 ? imports : []) before += `${await linked(from, address, depth + 1)}\n`
    return before + styleUrls(from, own)
  }
  const linked = async (from: string, address: string, depth = 0): Promise<string> => {
    const at = fileAt(from, address)
    if (at !== null) {
      if (css[at] !== undefined) return sheet(at, css[at], depth)
      missing.add(at)
      return ''
    }
    const url = address.startsWith('//') ? `https:${address}` : address
    if (!/^https:/i.test(url)) return ''
    const fetched = await work.fetchText(url)
    if (fetched) return readSheet(work, fetched, url)
    missing.add(url)
    return ''
  }

  const sheets: { href?: string; media: string; text: string }[] = []
  const scripts: (PageScript & { inline: boolean })[] = []
  const htmlAttrs: Record<string, string> = {}
  const bodyAttrs: Record<string, string> = {}
  let title = ''
  let titles = 0
  let description = ''
  let handlers = false
  const out = await new HTMLRewriter()
    .on('*', {
      element(element) {
        const tag = element.tagName.toLowerCase()
        if (tag === 'link') {
          const href = element.getAttribute('href')
          if (href && /(^|\s)stylesheet(\s|$)/i.test(element.getAttribute('rel') ?? '')) sheets.push({ href, media: element.getAttribute('media') ?? '', text: '' })
          element.remove()
          return
        }
        if (tag === 'style') {
          sheets.push({ media: element.getAttribute('media') ?? '', text: '' })
          element.setAttribute('data-we-cut', '')
          return
        }
        if (tag === 'script') {
          const type = (element.getAttribute('type') ?? '').toLowerCase()
          const src = element.getAttribute('src')
          const one: PageScript & { inline: boolean } = { inline: !src, ...(type && type !== 'text/javascript' ? { type } : {}) }
          const at = src ? fileAt(upload.path, src) : null
          if (src && at === null) one.src = src.startsWith('//') ? `https:${src}` : src
          else if (at !== null) {
            one.text = js[at] ?? ''
            if (js[at] === undefined) missing.add(at)
          } else one.text = ''
          scripts.push(one)
          element.setAttribute('data-we-cut', '')
          return
        }
        if (tag === 'meta' && (element.getAttribute('name') ?? '').toLowerCase() === 'description') description = element.getAttribute('content') ?? ''
        if (tag === 'title') titles++
        if (removed.has(tag)) {
          if (!['meta', 'title', 'noscript', 'base'].includes(tag)) notKept.add(tag)
          // A title inside a drawing (SVG) is not the page's title; the page's own is read below before it goes.
          element.remove()
          return
        }
        for (const [raw, value] of [...element.attributes]) {
          const name = raw.toLowerCase()
          if (['srcdoc', 'formaction', 'nonce', 'integrity', 'ping', 'srcset', 'sizes'].includes(name) || (name.startsWith('data-we-') && name !== 'data-we-k')) element.removeAttribute(raw)
          else if (name.startsWith('on')) {
            handlers = true
            if (tag === 'html' || tag === 'body') notKept.add(`${tag} ${name}`)
          } else if (name === 'style') element.setAttribute(raw, styleUrls(upload.path, value))
          else if (['href', 'src', 'xlink:href', 'poster', 'background'].includes(name)) {
            if (/^\s*(javascript|vbscript|data:text)/i.test(value)) element.setAttribute(raw, '#')
            else if (name === 'href' && (tag === 'a' || tag === 'area')) {
              const at = fileAt(upload.path, value)
              if (at === null) continue
              const folder = at.replace(/\/$/, '')
              const slug = pages[at] ?? pages[folder ? `${folder}/index.html` : 'index.html'] ?? pages[`${folder}.html`]
              const hash = /[?#].*$/.exec(value)?.[0] ?? ''
              if (slug) element.setAttribute(raw, slug === upload.slug && hash.startsWith('#') ? hash : `/${slug === 'home' ? '' : slug}${hash}`)
              else if (assets[at]) element.setAttribute(raw, assets[at])
            } else if (!value.trim().startsWith('#')) element.setAttribute(raw, asset(upload.path, value))
          } else if (name === 'action' && /^\s*(javascript|vbscript|data:)/i.test(value)) element.setAttribute(raw, '#')
        }
        if (tag === 'html' || tag === 'body') {
          const into = tag === 'html' ? htmlAttrs : bodyAttrs
          for (const [name, value] of element.attributes) if (rootAttribute.test(name)) into[name.toLowerCase()] = decodeEntities(value)
        }
      },
    })
    .on('style', {
      text(chunk) {
        const last = sheets.at(-1)
        if (last && !last.href) last.text += chunk.text
      },
    })
    .on('script', {
      text(chunk) {
        const last = scripts.at(-1)
        if (last?.inline) last.text += chunk.text
      },
    })
    .on('title', {
      text(chunk) {
        if (titles === 1) title += chunk.text
      },
    })
    .transform(new Response(upload.html, { headers: { 'Content-Type': 'text/html; charset=utf-8' } }))
    .text()

  const cut = out.replace(/<(style|script)\b[^>]*\bdata-we-cut\b[^>]*>[\s\S]*?<\/\1\s*>/gi, '')
  const opened = /<body\b[^>]*>/i.exec(cut)
  const body = (opened ? cut.slice(opened.index + opened[0].length) : cut.replace(/^[\s\S]*?<\/head\s*>/i, '').replace(/<!doctype[^>]*>|<\/?html[^>]*>/gi, ''))
    .replace(/<\/body\s*>[\s\S]*$/i, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .trim()

  let styles = ''
  for (const one of sheets) {
    if (/^\s*print\s*$/i.test(one.media)) continue
    const text = one.href ? await linked(upload.path, one.href) : await sheet(upload.path, one.text)
    styles += one.media && !/^\s*(all|screen)\s*$/i.test(one.media) ? `@media ${one.media}{${text}}\n` : `${text}\n`
  }
  // In the browser these come after the page's own styles, so they do here.
  if (upload.drawnCss) styles += styleUrls(upload.path, upload.drawnCss)

  // Files the code names in quotes, such as 'img/a.png', are where this site keeps them now.
  const known = Object.entries(assets)
  const kept = scripts
    .filter((one) => one.src || one.text?.trim())
    .map(({ inline: _, ...one }): PageScript => {
      if (one.text === undefined) return one
      let text = one.text
      for (const [from, to] of known) for (const quote of ['"', "'", '`']) for (const start of ['', './', '/']) text = text.split(`${quote}${start}${from}${quote}`).join(`${quote}${to}${quote}`)
      if (/(^|[;\n])\s*import\s[^(]*["']\.{1,2}\//.test(text)) notKept.add('script modules in several files')
      return { ...one, text }
    })
  const block: CopyBlock = { type: 'copy', html: withoutConsentBoxes(body), css: styles, source: 'upload', htmlAttrs, bodyAttrs, ...(kept.length || handlers ? { scripts: kept } : {}), ...(upload.path.includes('/') ? {} : { file: upload.path }), ...(upload.app ? { app: upload.app, route: upload.route ?? '/' } : {}) }
  return { block, description: decodeEntities(description).trim(), missing: [...missing].slice(0, 40), notKept: [...notKept], title: decodeEntities(title).replace(/\s+/g, ' ').trim() }
}

/** Saves one uploaded HTML file as a page. A page that was there before stays in its history. */
export async function saveUpload(env: Env, site: SiteRow, upload: Upload) {
  const read = await readUpload(env, site.id, upload)
  if (!read.block.html) return { error: 'empty' as const }
  const size = (block: CopyBlock) => new TextEncoder().encode(JSON.stringify([block])).length
  // The app and the page share one row. When both don't fit, the page is kept and stays still.
  if (read.block.app && size(read.block) > maxCopyBytes) {
    const { app: _, route: __, ...still } = read.block
    read.block = still
  }
  const blocks = JSON.stringify([read.block])
  if (size(read.block) > maxCopyBytes) return { error: 'large' as const }
  const settings = JSON.parse(site.settings) as Settings
  const title = (read.title || (upload.slug === 'home' ? settings.name : upload.slug.replace(/-/g, ' '))).slice(0, 120)
  await rememberPage(env, site.id, upload.slug)
  await env.DB.prepare(
    `INSERT INTO pages (site_id, slug, title, description, published, blocks) VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT (site_id, slug) DO UPDATE SET title = excluded.title, description = excluded.description, blocks = excluded.blocks, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`,
  )
    .bind(site.id, upload.slug, title, (read.description || title).slice(0, 300), upload.hidden ? 0 : 1, blocks)
    .run()
  if (upload.slug === 'home' && read.title && defaultSiteNames.includes(settings.name)) {
    await env.DB.prepare("UPDATE sites SET settings = json_set(settings, '$.name', ?) WHERE id = ?").bind(title.slice(0, 80), site.id).run()
  }
  return { code: Boolean(read.block.scripts), live: Boolean(read.block.app), missing: read.missing, notKept: read.notKept, slug: upload.slug, title }
}

/** One photo, drawing or font of the uploaded files. */
export const saveUploadedFile = async (env: Env, site: SiteRow, file: File) => saveCopiedFile(env, site.id, new Uint8Array(await file.arrayBuffer()), file.name, `upload:${file.name}`)
