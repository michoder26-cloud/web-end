import { AsyncLocalStorage } from 'node:async_hooks'
import { get, readHtml, stylePairs, type Element } from '../../src/html-tree'
import type { Block, Context, PageFrame, Tools } from '../sections/types'

/**
 * What one request's page is made of. The Worker loads the page the way it always has (the published version,
 * its products and records, the visitor's cart and login) and hands the result here; the Next.js app turns it
 * into React. The Worker and the Next.js server are bundled apart, so they meet through one global store.
 */
export type PageStore = { document?: PageDocument; frame?: PageFrame; html: string; sections?: { block?: Block; context?: Context; html: string; isMainHeading: boolean }[]; tools?: Tools }

const key = Symbol.for('web-end.page')
const holder = globalThis as unknown as Record<symbol, AsyncLocalStorage<PageStore> | undefined>
export const pageStore: AsyncLocalStorage<PageStore> = (holder[key] ??= new AsyncLocalStorage<PageStore>())

export type PageDocument = {
  after: (Element | string)[]
  before: (Element | string)[]
  body: { className?: string; look: Record<string, string>; style?: string }
  head: (Element | string)[]
  lang: string
  main: (Element | string)[]
  /** The page section by section, when the Worker sent them: each with what it was made from, and its HTML to fall back on. */
  sections?: PageStore['sections']
  frame?: PageFrame
  tools?: Tools
}

/** Takes the page apart once per request: what goes in the head, on <body>, before <main>, in it and after it. */
function read(html: string): PageDocument {
  const head = /<head>([\s\S]*?)<\/head>/.exec(html)?.[1] ?? ''
  const body = /<body([^>]*)>([\s\S]*)<\/body>/.exec(html)
  const inner = body?.[2] ?? ''
  const start = inner.indexOf('<main>')
  const end = inner.lastIndexOf('</main>')
  const bodyTag = readHtml(`<body${body?.[1] ?? ''}>`)[0] as Element
  // Next.js writes the character set and the viewport itself. Everything else in the head is the site's own:
  // the title, the description, the canonical address, the other languages, the stylesheets and the JSON-LD.
  const own = (node: Element | string) => typeof node !== 'string' && !(node.tag === 'meta' && (node.attrs.some(([name]) => name.toLowerCase() === 'charset') || get(node, 'name') === 'viewport'))
  return {
    after: readHtml(start === -1 ? '' : inner.slice(end + 7)),
    before: readHtml(start === -1 ? '' : inner.slice(0, start)),
    body: { className: get(bodyTag, 'class') || undefined, look: Object.fromEntries(stylePairs(get(bodyTag, 'style') ?? '')), style: get(bodyTag, 'data-style') },
    head: readHtml(head).filter(own),
    lang: /<html lang="([^"]+)"/.exec(html)?.[1] ?? 'en',
    main: readHtml(start === -1 ? '' : inner.slice(start + 6, end)),
  }
}

/** The page of the request being answered, or null when Next.js was reached some other way. */
export function currentPage(): null | PageDocument {
  const store = pageStore.getStore()
  if (!store) return null
  return (store.document ??= { ...read(store.html), frame: store.frame, sections: store.sections, tools: store.tools })
}
