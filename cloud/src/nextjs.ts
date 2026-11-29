import { isCopyPage, renderCopy } from './copying'
import { loadPageRecords } from './data'
import { loadItems } from './items'
import { extraLanguages, localizePage, mainLanguage } from './languages'
import { renderLayout, renderPage } from './render'
import { loadTableBlocks } from './table-block'
import { version } from './version'
import { liveSite } from './versions'
import type { Block, Env, Settings, SiteRow } from './types'

/**
 * A Next.js project of the site visitors see: every published page as a React file, the shared header and footer
 * as components, the site's own CSS and fonts, and its photos. It is made from the same HTML the site serves,
 * so the project looks like the site. What needs this site's back end (shop, accounts, forms, tables) keeps
 * pointing here and is listed as work to do.
 */

type PageRow = { blocks: string; description: string; published: number; slug: string; title: string; translations: string }
type Element = { attrs: [string, string | true][]; children: (Element | string)[]; raw?: string; tag: string }
export type NextFile = { bytes?: Uint8Array; path: string; text?: string }

const extensions: Record<string, string> = { 'image/gif': 'gif', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/svg+xml': 'svg', 'image/webp': 'webp' }
const voids = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr'])
const rawText = new Set(['script', 'style', 'textarea'])
// HTML attribute names that React spells differently. Names with a hyphen (stroke-width) are handled by a rule below.
const renamed: Record<string, string> = { allowfullscreen: 'allowFullScreen', autocomplete: 'autoComplete', autofocus: 'autoFocus', autoplay: 'autoPlay', class: 'className', colspan: 'colSpan', crossorigin: 'crossOrigin', datetime: 'dateTime', enctype: 'encType', enterkeyhint: 'enterKeyHint', fetchpriority: 'fetchPriority', for: 'htmlFor', frameborder: 'frameBorder', hreflang: 'hrefLang', inputmode: 'inputMode', maxlength: 'maxLength', minlength: 'minLength', novalidate: 'noValidate', playsinline: 'playsInline', readonly: 'readOnly', referrerpolicy: 'referrerPolicy', rowspan: 'rowSpan', srcdoc: 'srcDoc', srcset: 'srcSet', tabindex: 'tabIndex' }
const entities: Record<string, string> = { amp: '&', apos: "'", copy: '©', euro: '€', gt: '>', hellip: '…', larr: '←', lt: '<', mdash: '—', middot: '·', nbsp: ' ', ndash: '–', quot: '"', rarr: '→', times: '×' }

const decode = (text: string) =>
  text.replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|[a-z]{2,8});/gi, (whole, code: string) => {
    if (code[0] !== '#') return entities[code] ?? whole
    const point = code[1].toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : Number(code.slice(1))
    return point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : whole
  })

/** Reads the HTML this site writes into a tree. It is not a general HTML reader: the site's own pages are always well formed. */
export function readHtml(html: string): (Element | string)[] {
  const root: Element = { attrs: [], children: [], tag: '' }
  const open = [root]
  const tags = /<!--[\s\S]*?-->|<\/([a-zA-Z][\w:-]*)\s*>|<([a-zA-Z][\w:-]*)((?:"[^"]*"|'[^']*'|[^'">])*)>/g
  let at = 0
  const text = (until: number) => {
    if (until > at) open[open.length - 1].children.push(decode(html.slice(at, until)))
  }
  for (let match = tags.exec(html); match; match = tags.exec(html)) {
    text(match.index)
    at = tags.lastIndex
    if (match[1]) {
      const name = match[1].toLowerCase()
      const index = open.map((one) => one.tag).lastIndexOf(name)
      if (index > 0) open.length = index
      continue
    }
    if (!match[2]) continue
    const tag = /^[a-z0-9]+$/i.test(match[2]) ? match[2].toLowerCase() : match[2]
    const attrs: [string, string | true][] = []
    for (const one of match[3].matchAll(/([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g)) {
      const value = one[2] ?? one[3] ?? one[4]
      attrs.push([one[1], value === undefined ? true : decode(value)])
    }
    const element: Element = { attrs, children: [], tag }
    open[open.length - 1].children.push(element)
    if (voids.has(tag) || match[3].trimEnd().endsWith('/')) continue
    if (rawText.has(tag)) {
      const end = html.toLowerCase().indexOf(`</${tag}`, at)
      const stop = end === -1 ? html.length : end
      element.raw = tag === 'textarea' ? decode(html.slice(at, stop)) : html.slice(at, stop)
      const close = html.indexOf('>', stop)
      at = tags.lastIndex = close === -1 ? html.length : close + 1
      continue
    }
    open.push(element)
  }
  text(html.length)
  return root.children
}

const get = (element: Element, name: string) => {
  const value = element.attrs.find(([key]) => key.toLowerCase() === name)?.[1]
  return typeof value === 'string' ? value : undefined
}
const set = (element: Element, name: string, value: string) => {
  const found = element.attrs.find(([key]) => key.toLowerCase() === name)
  if (found) found[1] = value
  else element.attrs.push([name, value])
}
const walk = (nodes: (Element | string)[], visit: (element: Element) => void) => {
  for (const node of nodes) {
    if (typeof node === 'string') continue
    visit(node)
    walk(node.children, visit)
  }
}

const camel = (name: string) => name.replace(/[-:]([a-z])/g, (_, letter: string) => letter.toUpperCase())
const quoted = (value: string) => (/^[^"&\n\r]*$/.test(value) ? `"${value}"` : `{${JSON.stringify(value)}}`)

/** A style attribute as the object React wants. Custom properties (--accent) keep their names. */
const styleObject = (css: string) => {
  const pairs: string[] = []
  // Split on the semicolons between declarations, not the ones inside url(...) or quotes.
  for (const part of css.match(/(?:[^;"'(]|"[^"]*"|'[^']*'|\([^)]*\))+/g) ?? []) {
    const colon = part.indexOf(':')
    if (colon === -1) continue
    const name = part.slice(0, colon).trim()
    const value = part.slice(colon + 1).trim()
    if (!name || !value) continue
    // React writes vendor prefixes with a capital (WebkitLineClamp), except -ms-.
    const key = name.startsWith('--') ? JSON.stringify(name) : name.startsWith('-ms-') ? camel(name.slice(1)) : name.startsWith('-') ? camel(name.slice(1)).replace(/^[a-z]/, (letter) => letter.toUpperCase()) : camel(name)
    pairs.push(`${key}: ${JSON.stringify(value)}`)
  }
  return `{ ${pairs.join(', ')} }`
}

type Printed = { link: boolean; style: boolean }

const printAttrs = (element: Element, used: Printed) => {
  const type = (get(element, 'type') ?? 'text').toLowerCase()
  const parts: string[] = []
  for (const [name, value] of element.attrs) {
    const lower = name.toLowerCase()
    // Nothing on these pages runs code, and React would not accept a handler written as text.
    if (lower.startsWith('on')) continue
    if (lower === 'style') {
      if (typeof value === 'string' && value.trim()) {
        used.style = true
        parts.push(`style={${styleObject(value)} as CSSProperties}`)
      }
      continue
    }
    let key = renamed[lower] ?? ((name.includes('-') && !/^(data|aria)-/.test(lower)) || name.includes(':') ? camel(name) : name)
    // A box the visitor types in starts with its value and stays theirs to change.
    if (element.tag === 'input' && lower === 'value' && !['button', 'checkbox', 'hidden', 'image', 'radio', 'reset', 'submit'].includes(type)) key = 'defaultValue'
    if (element.tag === 'input' && lower === 'checked') key = 'defaultChecked'
    if (element.tag === 'option' && lower === 'selected') continue
    if (value === true) parts.push(key)
    else if (/^(height|width|rows|cols|size|span|colSpan|rowSpan|tabIndex|maxLength|minLength)$/.test(key) && /^-?\d+$/.test(value)) parts.push(`${key}={${value}}`)
    else parts.push(`${key}=${quoted(value)}`)
  }
  return parts.length ? ` ${parts.join(' ')}` : ''
}

const printText = (text: string) => {
  if (!text.trim()) return text.includes('\n') || !text ? '' : "{' '}"
  return /^[^{}<>&\n\r]*$/.test(text) && text === text.trim() ? text : `{${JSON.stringify(text)}}`
}

/** Writes the tree as JSX. `internal` says which links stay inside the project and become next/link. */
function printJsx(nodes: (Element | string)[], depth: number, internal: (href: string) => boolean, used: Printed): string {
  const pad = '  '.repeat(depth)
  const lines: string[] = []
  for (const node of nodes) {
    if (typeof node === 'string') {
      const text = printText(node)
      if (text) lines.push(`${pad}${text}`)
      continue
    }
    const href = get(node, 'href')
    const link = node.tag === 'a' && href !== undefined && internal(href) && !get(node, 'target')
    if (link) used.link = true
    const tag = link ? 'Link' : node.tag
    // A select shows its chosen option through defaultValue in React.
    if (node.tag === 'select' && !get(node, 'defaultvalue')) {
      const chosen = node.children.find((child): child is Element => typeof child !== 'string' && child.tag === 'option' && child.attrs.some(([name]) => name.toLowerCase() === 'selected'))
      if (chosen) node.attrs.push(['defaultValue', get(chosen, 'value') ?? ''])
    }
    const attrs = printAttrs(node, used)
    if (node.raw !== undefined) {
      if (node.tag === 'textarea') lines.push(`${pad}<textarea${attrs}${node.raw ? ` defaultValue={${JSON.stringify(node.raw)}}` : ''} />`)
      else if (node.raw.trim()) lines.push(`${pad}<${tag}${attrs} dangerouslySetInnerHTML={{ __html: ${JSON.stringify(node.raw)} }} />`)
      continue
    }
    if (voids.has(node.tag) || !node.children.length) {
      lines.push(`${pad}<${tag}${attrs} />`)
      continue
    }
    const only = node.children.length === 1 && typeof node.children[0] === 'string' ? printText(node.children[0]) : null
    if (only !== null && only.length + attrs.length < 140) {
      lines.push(`${pad}<${tag}${attrs}>${only}</${tag}>`)
      continue
    }
    lines.push(`${pad}<${tag}${attrs}>`, printJsx(node.children, depth + 1, internal, used), `${pad}</${tag}>`)
  }
  return lines.filter(Boolean).join('\n')
}

const literal = (value: unknown) => JSON.stringify(value)
const folderName = (name: unknown) => String(name ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'site'

/** Everything the project is made of, and what is left to do by hand. */
export async function nextjsPlan(env: Env, site: SiteRow, origin: string, withFiles = true) {
  const live = liveSite(site)
  const settings = JSON.parse(live.settings) as Settings
  const pageQuery = live.live_version
    ? env.DB.prepare("SELECT slug, title, description, published, blocks, translations FROM version_pages WHERE version_id = ? AND published = 1 ORDER BY slug = 'home' DESC, slug").bind(live.live_version)
    : env.DB.prepare("SELECT slug, title, description, published, blocks, translations FROM pages WHERE site_id = ? AND published = 1 ORDER BY slug = 'home' DESC, slug").bind(site.id)
  const [pages, media, redirects] = await Promise.all([
    pageQuery.all<PageRow>(),
    env.DB.prepare('SELECT id, type FROM media WHERE site_id = ?').bind(site.id).all<{ id: number; type: string }>(),
    env.DB.prepare('SELECT from_path, to_path FROM redirects WHERE site_id = ? ORDER BY from_path').bind(site.id).all<{ from_path: string; to_path: string }>(),
  ])
  const slugs = new Set(pages.results.map((page) => page.slug))
  const typeOf = new Map(media.results.map((row) => [row.id, row.type]))
  const photos = new Set<number>()
  const starters = new Set<string>()
  const todo: string[] = []
  const note = (line: string) => {
    if (!todo.includes(line)) todo.push(line)
  }
  let leavesProject = false

  const photoPath = (id: string) => {
    photos.add(Number(id))
    return `/media/${id}.${extensions[typeOf.get(Number(id)) ?? ''] ?? 'jpg'}`
  }
  const withPhotos = (text: string) => text.replace(/\/media\/(\d+)(?:\.[a-z]{3,4})?(?![\w.])/g, (_, id: string) => photoPath(id))
  const internal = (href: string) => {
    if (!href.startsWith('/') || href.startsWith('//')) return false
    const first = href.split(/[?#]/)[0].split('/').filter(Boolean)
    return first.length === 0 || (first.length === 1 && slugs.has(first[0]) && first[0] !== 'home')
  }
  /** Addresses inside a page: photos move into the project, pages of the project stay, and everything else this site serves keeps pointing at it. */
  const address = (value: string, kind: 'file' | 'link') => {
    if (/^\/media\/\d+/.test(value)) return withPhotos(value)
    if (/^\/templates\/[a-z0-9-]+\.jpg$/.test(value)) {
      starters.add(value)
      return value
    }
    if (!value.startsWith('/') || value.startsWith('//')) return value
    if (kind === 'link' && internal(value)) return value
    leavesProject = true
    return `${origin}${value}`
  }
  const settle = (nodes: (Element | string)[], blocks: Block[]) =>
    walk(nodes, (element) => {
      for (const name of ['href', 'action']) {
        const value = get(element, name)
        if (value !== undefined) set(element, name, address(value, 'link'))
      }
      for (const name of ['src', 'poster']) {
        const value = get(element, name)
        if (value === undefined) continue
        // Custom code is shown in its own frame. The project carries the code itself, so the frame needs nothing from this site.
        const frame = /^\/frame\/[a-z0-9-]+\/(\d+)$/.exec(value)
        const code = frame && blocks[Number(frame[1])]?.type === 'html' ? String(blocks[Number(frame[1])].code ?? '') : null
        if (element.tag === 'iframe' && code !== null) {
          element.attrs = element.attrs.filter(([key]) => key.toLowerCase() !== 'src')
          element.attrs.push(['srcdoc', code])
        } else set(element, name, address(value, 'file'))
      }
      const style = get(element, 'style')
      if (style) set(element, 'style', withPhotos(style))
      const srcset = get(element, 'srcset')
      if (srcset) set(element, 'srcset', withPhotos(srcset))
    })

  const files: NextFile[] = []
  const add = (path: string, text: string) => files.push({ path, text: text.endsWith('\n') ? text : `${text}\n` })
  const imports = (used: Printed) => [used.link ? "import Link from 'next/link'" : '', used.style ? "import type { CSSProperties } from 'react'" : ''].filter(Boolean)
  const folder = (slug: string) => (slug === 'home' ? 'app' : `app/${slug}`)
  const path = (slug: string) => (slug === 'home' ? '/' : `/${slug}`)
  const fullTitle = (page: { slug: string; title: string }) => (page.slug === 'home' || page.title.includes(settings.name) ? page.title : `${page.title} | ${settings.name}`)

  // The frame every page shares: what comes before <main> is the header, what comes after is the footer.
  const frame = renderLayout(live, { canonical: `${origin}/`, customer: null, description: '', isHome: false, main: '', title: '' })
  const body = /<body([^>]*)>([\s\S]*)<\/body>/.exec(frame)
  const [before, after] = (body?.[2] ?? '').split('<main></main>')
  const bodyTag = readHtml(`<body${body?.[1] ?? ''}>`)[0] as Element
  const htmlLang = /<html lang="([^"]+)"/.exec(frame)?.[1] ?? 'en'
  for (const [name, source] of [['SiteHeader', before], ['SiteFooter', after]] as const) {
    const nodes = readHtml(source ?? '')
    settle(nodes, [])
    const used: Printed = { link: false, style: false }
    const jsx = printJsx(nodes, 3, internal, used)
    add(
      `components/${name}.tsx`,
      `${imports(used).length ? `${imports(used).join('\n')}\n\n` : ''}/** ${name === 'SiteHeader' ? 'The name and the menu at the top of every page.' : 'The foot of every page.'} */
export function ${name}() {
  return (
    <>
${jsx}
    </>
  )
}`,
    )
  }

  const made: { copied: boolean; slug: string; title: string }[] = []
  for (const row of pages.results) {
    const page = localizePage({ ...row, blocks: JSON.parse(row.blocks) as Block[] }, null)
    const blocks = page.blocks
    const up = row.slug === 'home' ? '..' : '../..'
    if (isCopyPage(blocks)) {
      // A page moved with its old look is a whole document of its own, so it is served as it is.
      const html = withPhotos(renderCopy(live, page, blocks[0], `${origin}${path(row.slug)}`))
      add(`content/copied/${row.slug}.ts`, `// The page "${row.slug}" as it was moved from its old site: one whole HTML document with its own look.\nconst html = ${literal(html)}\n\nexport default html`)
      add(
        `${folder(row.slug)}/route.ts`,
        `import html from '${up}/content/copied/${row.slug}'

// This page was moved here with the look of its old site, so it is sent as that one document.
// To rebuild it with React, delete this file and add a page.tsx next to it.
export const dynamic = 'force-static'

export function GET() {
  return new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8' } })
}`,
      )
      made.push({ copied: true, slug: row.slug, title: page.title })
      note(`Page "${row.slug}" was moved from another site with its old look. It is kept as one HTML document (content/copied/${row.slug}.ts), not as React parts.`)
      continue
    }
    const actor = { admin: false, customer: null }
    const [items, records] = await Promise.all([loadItems(env, site.id, blocks, null), loadPageRecords(env, site.id, blocks, actor).then((loaded) => loadTableBlocks(env, site.id, blocks, actor, new URLSearchParams(), loaded))])
    const html = renderPage(live, { ...page, blocks }, { canonical: `${origin}${path(row.slug)}`, customer: null, items, records })
    const main = readHtml(/<main>([\s\S]*)<\/main>/.exec(html)?.[1] ?? '')
    settle(main, blocks)
    const used: Printed = { link: false, style: false }
    const jsx = printJsx(main, 3, internal, used)
    add(
      `${folder(row.slug)}/page.tsx`,
      `${["import type { Metadata } from 'next'", ...imports(used), `import { siteName, siteUrl } from '${up}/lib/site'`].join('\n')}

const title = ${literal(fullTitle(page))}
const description = ${literal(page.description)}

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: ${literal(path(row.slug))} },
  openGraph: { title, description },
}

// What search engines read about this page.
const jsonLd = {
  '@context': 'https://schema.org',
  '@type': 'WebPage',
  description,
  isPartOf: { '@type': 'WebSite', name: siteName },
  name: ${literal(page.title)},
  url: \`\${siteUrl}${path(row.slug)}\`,
}

export default function Page() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\\\u003c') }} />
${jsx}
    </>
  )
}`,
    )
    made.push({ copied: false, slug: row.slug, title: page.title })
    for (const block of blocks) {
      const named = block.heading ? `"${String(block.heading)}"` : `a ${block.type} section`
      if (block.type === 'form') note(`Page "${row.slug}": the form ${named} still sends its entries to ${origin}, where they show in the back office. Keep this site running, or give the form its own handler.`)
      if (['records', 'table', 'record-form', 'record'].includes(block.type)) note(`Page "${row.slug}": ${named} shows the table "${String(block.table)}" as it was when this project was made. To keep it current, read it from this site's API or move the data.`)
      if (block.type === 'collection') note(`Page "${row.slug}": ${named} lists what was in "${String(block.collection)}" when this project was made. Product pages and buy buttons still open ${origin}.`)
    }
  }

  if (!made.length) note('There are no published pages to export. Publish the pages you want, then download the project again.')
  if (made.length && !slugs.has('home')) note('There is no published home page, so the project has no page at "/". Add app/page.tsx.')
  if (settings.cart) note(`The cart, the checkout and orders are not in the project. Their links open ${origin}, which keeps taking orders.`)
  if (settings.accounts) note(`Customer accounts are not in the project. Log in and account links open ${origin}.`)
  if (extraLanguages(settings).length) note(`Only the main language (${mainLanguage(settings)}) is in the project. The other languages stay on ${origin}.`)

  // The look: the fonts this site uses, the site's stylesheet, and any CSS the owner added.
  const asset = async (file: string) => {
    const response = await env.ASSETS.fetch(new Request(new URL(file, origin)))
    return response.ok ? response : null
  }
  const [fontCss, siteCss] = await Promise.all([asset('/fonts/fonts.css').then((found) => found?.text() ?? ''), asset('/site.css').then((found) => found?.text() ?? '')])
  const style = get(bodyTag, 'data-style') ?? 'studio'
  const look = get(bodyTag, 'style') ?? ''
  // A style names its fonts where it sets --display and --body. Only those families are carried along.
  const naming = [look, ...[...siteCss.matchAll(/([^{}]*)\{([^{}]*--(?:display|body):[^{}]*)\}/g)].filter((rule) => !rule[1].includes('data-style') || rule[1].includes(`data-style='${style}'`) || rule[1].includes(`data-style="${style}"`)).map((rule) => rule[2])].join(' ')
  const families = new Set([...naming.matchAll(/'([^']+)'/g)].map((match) => match[1]))
  const faces = (fontCss.match(/@font-face\s*\{[^}]*\}/g) ?? []).filter((face) => families.has(/font-family:\s*'([^']+)'/.exec(face)?.[1] ?? ''))
  const fontFiles = [...new Set(faces.flatMap((face) => [...face.matchAll(/url\((\/fonts\/[^)]+)\)/g)].map((match) => match[1])))].slice(0, 30)
  const customCss = settings.customCss ? `\n/* CSS the owner added in the settings. */\n${settings.customCss}\n` : ''
  // The stylesheet is served as a plain file, so no build tool rewrites it and the project looks exactly like the site.
  add('public/site.css', `/* The fonts of this site. Their files are in public/fonts. */\n${faces.join('\n')}\n\n/* The site's stylesheet, as web-end ${version} wrote it. The look in use is "${style}" (see data-style on <body> in app/layout.tsx). */\n${siteCss}${customCss}`)

  const binary = async (file: string) => {
    const response = await asset(file)
    if (response) files.push({ bytes: new Uint8Array(await response.arrayBuffer()), path: `public${file}` })
  }
  if (withFiles) await Promise.all([...fontFiles, ...[...starters].slice(0, 12)].map(binary))
  const wanted = [...photos].filter((id) => typeOf.has(id))
  for (let start = 0; withFiles && start < wanted.length; start += 20) {
    const part = wanted.slice(start, start + 20)
    const { results } = await env.DB.prepare(`SELECT id, type, bytes FROM media WHERE site_id = ? AND id IN (${part.map(() => '?').join(',')})`).bind(site.id, ...part).all<{ bytes: number[]; id: number; type: string }>()
    for (const row of results) files.push({ bytes: new Uint8Array(row.bytes), path: `public/media/${row.id}.${extensions[row.type] ?? 'jpg'}` })
  }

  const bodyClass = get(bodyTag, 'class')
  add(
    'app/layout.tsx',
    `import type { Metadata } from 'next'
import type { CSSProperties, ReactNode } from 'react'
import { SiteFooter } from '../components/SiteFooter'
import { SiteHeader } from '../components/SiteHeader'
import { siteName, siteUrl } from '../lib/site'

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  openGraph: { siteName, type: 'website' },
}

// The colours and fonts of the whole site. Change one here and every page follows.
const look = ${styleObject(look)} as CSSProperties

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang=${quoted(htmlLang)}>
      <head>
        <link rel="stylesheet" href="/site.css" />
      </head>
      <body${bodyClass ? ` className=${quoted(bodyClass)}` : ''} data-style=${quoted(style)} style={look}>
        <SiteHeader />
        <main>{children}</main>
        <SiteFooter />
      </body>
    </html>
  )
}`,
  )
  add('lib/site.ts', `export const siteName = ${literal(settings.name ?? '')}\n\n// The address this project will be served at. Set NEXT_PUBLIC_SITE_URL when it moves to its own domain.\nexport const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL ?? ${literal(origin)}).replace(/\\/$/, '')`)
  add(
    'app/sitemap.ts',
    `import type { MetadataRoute } from 'next'
import { siteUrl } from '../lib/site'

const pages = ${literal(made.map((page) => path(page.slug)))}

export default function sitemap(): MetadataRoute.Sitemap {
  return pages.map((page) => ({ url: \`\${siteUrl}\${page}\` }))
}`,
  )
  add(
    'app/robots.ts',
    `import type { MetadataRoute } from 'next'
import { siteUrl } from '../lib/site'

export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: '*', allow: '/' }, sitemap: \`\${siteUrl}/sitemap.xml\` }
}`,
  )
  // Old addresses keep working. The characters Next.js reads as patterns are written out plainly.
  const plain = (text: string) => text.replace(/[(){}:*+?]/g, '\\$&')
  const moved = redirects.results.filter((row) => row.from_path.startsWith('/') && !row.from_path.includes('?')).map((row) => ({ destination: address(row.to_path, 'link'), permanent: true, source: plain(row.from_path) }))
  add(
    'next.config.mjs',
    `/** @type {import('next').NextConfig} */
const nextConfig = {${
      moved.length
        ? `
  // Old addresses of the site, so links and search results keep working.
  async redirects() {
    return ${JSON.stringify(moved, null, 2).replaceAll('\n', '\n    ')}
  },
`
        : ''
    }}

export default nextConfig`,
  )
  add('package.json', JSON.stringify({ name: folderName(settings.name), version: '1.0.0', private: true, scripts: { dev: 'next dev', build: 'next build', start: 'next start' }, dependencies: { next: '^16.0.0', react: '^19.0.0', 'react-dom': '^19.0.0' }, devDependencies: { '@types/node': '^22.0.0', '@types/react': '^19.0.0', '@types/react-dom': '^19.0.0', typescript: '^5.6.0' } }, null, 2))
  add('tsconfig.json', JSON.stringify({ compilerOptions: { target: 'ES2022', lib: ['dom', 'dom.iterable', 'esnext'], allowJs: true, skipLibCheck: true, strict: true, noEmit: true, esModuleInterop: true, module: 'esnext', moduleResolution: 'bundler', resolveJsonModule: true, isolatedModules: true, jsx: 'react-jsx', incremental: true, plugins: [{ name: 'next' }] }, include: ['next-env.d.ts', '**/*.ts', '**/*.tsx', '.next/types/**/*.ts', '.next/dev/types/**/*.ts'], exclude: ['node_modules'] }, null, 2))
  add('.gitignore', 'node_modules\n.next\nout\nnext-env.d.ts\n*.tsbuildinfo\n.env*.local')
  if (leavesProject) note(`Some links, buttons or forms need this site's back end, so they open ${origin}. Search the project for that address to find them.`)
  add(
    'README.md',
    `# ${settings.name ?? 'Website'}

This is the website ${origin} as a Next.js project (React, TypeScript, App Router). It was made by web-end ${version} from the pages visitors see, so it looks the same.

## Start

\`\`\`
npm install
npm run dev
\`\`\`

Then open http://localhost:3000. \`npm run build\` makes the version to put online. Any host that runs Next.js works.

## What is where

| Folder | What it holds |
| --- | --- |
| \`app/\` | One folder per page with its \`page.tsx\`. \`app/page.tsx\` is the home page. \`layout.tsx\` holds the colours and fonts. |
| \`components/\` | The header and the footer every page shares. |
| \`public/site.css\` | The whole look of the site. |
| \`public/media/\` | The photos the pages use. |
| \`public/fonts/\` | The fonts. |
| \`lib/site.ts\` | The site's name and address. |

## Pages

${made.map((page) => `- \`${path(page.slug)}\` ${page.title}${page.copied ? ' (kept as one HTML document)' : ''}`).join('\n') || 'None yet.'}

## Still to do

${todo.length ? todo.map((line) => `- ${line}`).join('\n') : 'Nothing. Every page is in the project as it is on the site.'}
`,
  )
  return { files, origin, pages: made, photos: wanted.length + starters.size, settings, todo }
}

/** What the project holds, for the back office and for Claude. Never drafts, orders or secrets. */
export async function nextjsReport(env: Env, site: SiteRow, origin: string) {
  const plan = await nextjsPlan(env, site, origin, false)
  return {
    format: 'web-end-nextjs-report-1',
    generated_at: new Date().toISOString(),
    readiness: plan.todo.length ? 'needs_review' : 'ready',
    summary: { attention: plan.todo.length, pages: plan.pages.length, photos: plan.photos },
    pages: plan.pages.map((page) => ({ file: `${page.slug === 'home' ? 'app' : `app/${page.slug}`}/${page.copied ? 'route.ts' : 'page.tsx'}`, kept_as_html: page.copied, slug: page.slug, title: page.title })),
    attention: plan.todo,
  }
}

const crcTable = (() => {
  const table = new Uint32Array(256)
  for (let index = 0; index < 256; index++) {
    let value = index
    for (let bit = 0; bit < 8; bit++) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1
    table[index] = value >>> 0
  }
  return table
})()
const crc32 = (bytes: Uint8Array) => {
  let crc = 0xffffffff
  for (let index = 0; index < bytes.length; index++) crc = crcTable[(crc ^ bytes[index]) & 0xff] ^ (crc >>> 8)
  return (crc ^ 0xffffffff) >>> 0
}

/** A zip file with nothing compressed. Photos and fonts are compressed already, and the text is small. */
export function zip(files: { bytes: Uint8Array; path: string }[], when = new Date()) {
  const encoder = new TextEncoder()
  const time = (when.getUTCHours() << 11) | (when.getUTCMinutes() << 5) | (when.getUTCSeconds() >> 1)
  const date = ((Math.max(when.getUTCFullYear(), 1980) - 1980) << 9) | ((when.getUTCMonth() + 1) << 5) | when.getUTCDate()
  const parts: Uint8Array[] = []
  const central: Uint8Array[] = []
  let offset = 0
  for (const file of files) {
    const name = encoder.encode(file.path)
    const crc = crc32(file.bytes)
    // The fields a file's own header and its line in the list at the end share: version 2.0, names in UTF-8, stored.
    const common = (view: DataView, at: number) => {
      view.setUint16(at, 20, true)
      view.setUint16(at + 2, 0x0800, true)
      view.setUint16(at + 4, 0, true)
      view.setUint16(at + 6, time, true)
      view.setUint16(at + 8, date, true)
      view.setUint32(at + 10, crc, true)
      view.setUint32(at + 14, file.bytes.length, true)
      view.setUint32(at + 18, file.bytes.length, true)
      view.setUint16(at + 22, name.length, true)
    }
    const local = new DataView(new ArrayBuffer(30))
    local.setUint32(0, 0x04034b50, true)
    common(local, 4)
    const listed = new DataView(new ArrayBuffer(46))
    listed.setUint32(0, 0x02014b50, true)
    listed.setUint16(4, 20, true)
    common(listed, 6)
    listed.setUint32(42, offset, true)
    central.push(new Uint8Array(listed.buffer), name)
    parts.push(new Uint8Array(local.buffer), name, file.bytes)
    offset += 30 + name.length + file.bytes.length
  }
  const size = central.reduce((sum, part) => sum + part.length, 0)
  const end = new DataView(new ArrayBuffer(22))
  end.setUint32(0, 0x06054b50, true)
  end.setUint16(8, files.length, true)
  end.setUint16(10, files.length, true)
  end.setUint32(12, size, true)
  end.setUint32(16, offset, true)
  const all = [...parts, ...central, new Uint8Array(end.buffer)]
  const out = new Uint8Array(all.reduce((sum, part) => sum + part.length, 0))
  let at = 0
  for (const part of all) {
    out.set(part, at)
    at += part.length
  }
  return out
}

/** The whole project as one zip file, in a folder named after the site. */
export async function nextjsZip(env: Env, site: SiteRow, origin: string) {
  const plan = await nextjsPlan(env, site, origin)
  const encoder = new TextEncoder()
  const name = folderName(plan.settings.name)
  return { bytes: zip(plan.files.map((file) => ({ bytes: file.bytes ?? encoder.encode(file.text ?? ''), path: `${name}-nextjs/${file.path}` }))), name: `${name}-nextjs.zip` }
}
