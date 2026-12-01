import { createElement, type CSSProperties } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import site from './src/index'
import { get, readHtml, stylePairs, type Element } from './src/html-tree'
import type { Env } from './src/types'
import { toReact } from './app/lib/elements'
import { pageStore, type PageStore } from './app/lib/page-store'
// @ts-expect-error Made by `opennextjs-cloudflare build`.
import next from './.open-next/worker.js'
// @ts-expect-error A text file Next.js writes on every build. Kept pages are thrown away when it changes.
import build from './.next/BUILD_ID'

// A hosted site's data, when it is kept in a Durable Object (src/site-data.ts). tktf.at runs it in a Worker of its own
// (data-worker.ts) for all the sites it hosts; a test server runs it in this one.
export { SiteData } from './src/site-data'

/**
 * React draws a whole page here, without the Next.js app: the back office, which is the owner's own and never the
 * same twice, so it can't be kept, and going through Next.js would take more processing time than Cloudflare's
 * free plan gives a request. The same React draws it, from the page the back office wrote.
 */
function reactDirect(html: string) {
  const head = /<head>([\s\S]*?)<\/head>/.exec(html)?.[1] ?? ''
  const body = /<body([^>]*)>([\s\S]*)<\/body>/.exec(html)
  const bodyTag = readHtml(`<body${body?.[1] ?? ''}>`)[0] as Element
  const style = get(bodyTag, 'style')
  const page = createElement(
    'html',
    { lang: /<html lang="([^"]+)"/.exec(html)?.[1] ?? 'en' },
    createElement('head', null, ...toReact(readHtml(head))),
    createElement('body', { className: get(bodyTag, 'class'), 'data-style': get(bodyTag, 'data-style'), style: style ? (Object.fromEntries(stylePairs(style)) as CSSProperties) : undefined }, ...toReact(readHtml(body?.[2] ?? ''))),
  )
  return `<!doctype html>\n${renderToStaticMarkup(page)}`
}

/**
 * The Worker that Cloudflare runs. Everything the site does stays where it was (src/index.ts): the back office,
 * Claude's tools, the shop, the API. Public pages are loaded there too, then handed to the Next.js app, which
 * draws them with React. If React can't answer, the site answers with its own HTML as before.
 */
export default {
  fetch(request: Request, env: Env, context: ExecutionContext) {
    const reactPage = (pageRequest: Request, html: string, page?: { frame?: unknown; sections: unknown[]; tools: unknown }): Promise<Response> =>
      pageStore.run({ frame: page?.frame as PageStore['frame'], html, sections: page?.sections as PageStore['sections'], tools: page?.tools as PageStore['tools'] }, () => next.fetch(pageRequest, env, context))
    return site.fetch(request, { ...env, reactBuild: String(build).trim(), reactDirect, reactPage }, context)
  },
  scheduled: site.scheduled,
} satisfies ExportedHandler<Env>
