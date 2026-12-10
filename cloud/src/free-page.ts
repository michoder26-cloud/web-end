// Every page opens in the free drag editor: a page made of plain sections is drawn once with the site's look and
// kept as a page of its own (the same kind as a page moved from another website), so each part can be dragged
// anywhere, resized and styled. Sections that show live data (products, forms, members' records, custom code)
// need the server each time, so a page with one of them keeps its sections.
import { decodeEntities, type CopyBlock } from './copying'
import { rememberPage } from './page-history'
import { renderPage, type PageFrame } from './render'
import type { Block, Env, Settings, SiteRow } from './types'

/** Sections that look the same for every visitor, so they can be drawn once. */
export const plainSections = new Set(['hero', 'statement', 'index', 'text', 'split', 'features', 'steps', 'stats', 'pricing', 'testimonials', 'team', 'gallery', 'info', 'faq', 'links', 'cta'])

/** Whether a page can become a free drag page. */
export function canFreePage(blocks: Block[], translations?: string | null) {
  const translated = Boolean(translations && translations !== '{}' && translations !== 'null')
  return !translated && blocks.every((block) => plainSections.has(String(block.type)))
}

/** What a new website's first page starts with, in the owner's language. */
export function firstSections(settings: Settings): Block[] {
  const th = settings.language === 'th'
  const de = !th && (settings.language?.toLowerCase() ?? '').startsWith('de')
  const say = (thai: string, german: string, english: string) => (th ? thai : de ? german : english)
  return [
    { type: 'hero', eyebrow: say('คำโปรยสั้น ๆ', 'Eine kurze Zeile', 'A short line'), heading: say('หัวข้อหลัก', 'Ihre Hauptüberschrift', 'Your main heading'), text: say('อธิบายสั้น ๆ ว่าคุณทำอะไร', 'Sagen Sie in einem Satz, was Sie machen.', 'Say in a sentence what you do.'), buttonLabel: say('ติดต่อเรา', 'Kontakt aufnehmen', 'Contact us'), buttonHref: '#contact' },
    { type: 'features', heading: say('สิ่งที่เรามีให้', 'Unser Angebot', 'What we offer'), items: [1, 2, 3].map((n) => ({ title: say(`บริการที่ ${n}`, `Angebot ${n}`, `Offer ${n}`), text: say('คำอธิบายสั้น ๆ', 'Eine kurze Beschreibung.', 'A short description.') })) },
    { type: 'text', id: 'contact', heading: say('ติดต่อเรา', 'Kontakt', 'Contact'), body: say('บอกลูกค้าว่าติดต่อคุณได้อย่างไร', 'Sagen Sie Ihren Kunden, wie sie Sie erreichen.', 'Tell people how to reach you.') },
  ]
}

const attributesOf = (tag: string) =>
  Object.fromEntries([...tag.matchAll(/\s([a-zA-Z][\w:.-]*)="([^"]*)"/g)].map(([, name, value]) => [name, decodeEntities(value)]).filter(([, value]) => value !== ''))

/** The page drawn once, as a free drag page. */
export function drawFreePage(site: SiteRow, page: { blocks: Block[]; description: string; slug: string; title: string }): CopyBlock {
  let frame: PageFrame | undefined
  const drawn = renderPage(site, page, { canonical: '/', customer: null, items: new Map(), collectFrame: (made) => { frame = made } })
  const head = drawn.slice(0, drawn.indexOf('</head>'))
  const sheets = [...head.matchAll(/<link rel="stylesheet" href="([^"]+)">/g)].map(([, href]) => `@import url("${href}");`)
  const styles = [...head.matchAll(/<style>([\s\S]*?)<\/style>/g)].map(([, css]) => css)
  const bodyTag = drawn.match(/<body\b[^>]*>/)?.[0] ?? '<body>'
  const htmlTag = drawn.match(/<html\b[^>]*>/)?.[0] ?? '<html>'
  const body = drawn
    .slice(drawn.indexOf(bodyTag) + bodyTag.length, drawn.lastIndexOf('</body>'))
    .replace(/<script\b[\s\S]*?<\/script\s*>/gi, '')
    .trim()
  return {
    type: 'copy',
    html: body,
    css: [...sheets, ...styles].join('\n'),
    source: 'web-end',
    htmlAttrs: attributesOf(htmlTag),
    bodyAttrs: attributesOf(bodyTag),
    ...(frame?.links.length ? { menu: frame.links } : {}),
  }
}

/**
 * Makes the page a free drag page and saves it, keeping the page as it was in its history.
 * Returns the free drag page, or null when the page shows live data and keeps its sections.
 */
export async function makeFreePage(env: Env, site: SiteRow, slug: string, found: { blocks: string; description?: string; title: string; translations?: string | null } | null) {
  const settings = JSON.parse(site.settings) as Settings
  const stored = found ? (JSON.parse(found.blocks) as Block[]) : []
  if (found && !canFreePage(stored, found.translations)) return null
  if (!found && slug !== 'home') return null
  const blocks = stored.length ? stored : firstSections(settings)
  const title = found?.title ?? settings.name
  const description = found?.description || settings.tagline || settings.name
  const block = drawFreePage(site, { blocks, description, slug, title })
  // A new website's first page is only shown; it is saved with the owner's first change, so the site stays empty
  // (and starters ask nothing) until then.
  if (found) {
    await rememberPage(env, site.id, slug)
    await env.DB.prepare("UPDATE pages SET blocks = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE site_id = ? AND slug = ?").bind(JSON.stringify([block]), site.id, slug).run()
  }
  return block
}

/** A new website's first page, drawn as a free drag page, for its first save. */
export function firstFreePage(site: SiteRow) {
  const settings = JSON.parse(site.settings) as Settings
  return { block: drawFreePage(site, { blocks: firstSections(settings), description: settings.tagline || settings.name, slug: 'home', title: settings.name }), description: (settings.tagline || settings.name).slice(0, 300), title: settings.name }
}
