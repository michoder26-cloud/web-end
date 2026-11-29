import { sha256 } from './auth'
import { frameStore } from './frame-store'
import { outline } from './html-tree'
import type { PageFrame, PageSection } from './render'
import { sectionTools } from './render'
import type { Env, SiteRow } from './types'
import { version } from './version'

/**
 * Hands a page the site has loaded and written to the Next.js app, so React draws it, and keeps what React drew.
 * Used by the pages of the site (index.ts) and by the shop, account and newsletter pages, which are wrapped by viaReact.
 */

const keepQuery = "INSERT INTO react_pages (site_id, path, hash, html) VALUES (?, ?, ?, ?) ON CONFLICT (site_id, path) DO UPDATE SET hash = excluded.hash, html = excluded.html, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')"

/**
 * React's drawing of a page, or null when there is no Next.js app or it could not draw. `rendered` is the page as the
 * site wrote it, used to fall back on, to compare against in tests and to know when a kept page is still right.
 */
export async function drawWithReact(env: Env, request: Request, url: URL, site: SiteRow, rendered: string, page: { frame?: PageFrame; sections: PageSection[] }, headers: HeadersInit, key: string) {
  if (!env.reactPage || request.method !== 'GET') return null
  // The hash covers everything this visitor's page shows (the published version, cart, login, messages) and the
  // release and build of the Next.js app, so a kept page is only ever sent to someone whose page would come out the same.
  const hash = await sha256(`${version}\n${env.reactBuild ?? ''}\n${rendered}`)
  // Tests compare the two ways of drawing: ?__draw=html makes React draw every part from the site's own HTML.
  // Only with the test-only switch on; a live site ignores it.
  const fromHtml = env.WEBHOOK_ALLOW_HTTP === '1' && url.searchParams.get('__draw') === 'html'
  const kept = fromHtml ? null : await env.DB.prepare('SELECT html FROM react_pages WHERE site_id = ? AND path = ? AND hash = ?').bind(site.id, key, hash).first<{ html: string }>().catch((): null => null)
  if (kept) return new Response(kept.html, { headers })
  // A visitor with a cookie (a cart, a login) usually gets a page of their own, which can't be kept, and drawing one
  // with Next.js takes more processing time than Cloudflare's free plan gives a request. Such a visitor gets the page
  // as the site wrote it, the same page without React. A test server draws it with React anyway, to compare the two.
  if (request.headers.get('cookie') && env.WEBHOOK_ALLOW_HTTP !== '1') return null
  const ask = () => new Request(url, { headers: { accept: 'text/html' } })
  const drawn = await env.reactPage(ask(), rendered, fromHtml ? undefined : { frame: page.frame, sections: page.sections, tools: sectionTools }).catch((error: unknown) => {
    console.error('React could not draw the page', error)
    return null
  })
  if (drawn?.status !== 200) return null
  if (!fromHtml && env.WEBHOOK_ALLOW_HTTP === '1') {
    // On a test server every page drawn by the React components is also drawn from the site's HTML and compared,
    // so every page the tests open checks that both ways show the same. A difference is logged for the tests to find.
    const [react, own] = [outline(await drawn.clone().text()), outline(await env.reactPage(ask(), rendered).then((response) => response.text()).catch(() => ''))]
    const at = react.findIndex((part, index) => part !== own[index])
    if (at !== -1 || react.length !== own.length) console.error(`REACT PARITY ${url.pathname}${url.search} at ${at}: react ${JSON.stringify(react.slice(Math.max(0, at - 1), at + 2))} html ${JSON.stringify(own.slice(Math.max(0, at - 1), at + 2))}`)
  }
  // These pages have nothing for a browser to run: React drew them here, on the server. So the scripts Next.js
  // adds to wake a page up in the browser are left out, and the page stays as light and as locked down as before.
  const body = (await drawn.text()).replace(/<script(?![^>]*type="application\/ld\+json")[^>]*>[\s\S]*?<\/script>/g, '').replace(/<link rel="preload" as="script"[^>]*>/g, '')
  // One page is kept per address: the one every visitor without a cart, login or message gets.
  if (!url.search && !request.headers.get('cookie')) {
    const keep = env.DB.prepare(keepQuery).bind(site.id, key, hash, body).run().then(() => undefined, (error: unknown) => console.error('The drawn page could not be kept', error))
    if (env.defer) env.defer(keep)
    else await keep
  }
  return new Response(body, { headers })
}

/**
 * Runs a handler that answers with a page made by renderLayout (shop, account, newsletter), then lets React draw
 * that page: the header and footer from what renderLayout worked out, and the page's own part from its HTML.
 * Anything else the handler answers (a redirect, a download, an error) goes out as it was, with its headers and cookies.
 */
export async function viaReact(env: Env, request: Request, url: URL, site: SiteRow, key: string, handler: () => Promise<Response>) {
  if (!env.reactPage || request.method !== 'GET') return handler()
  const store: { frame?: PageFrame } = {}
  const response = await frameStore.run(store, handler)
  if (response.status !== 200 || !store.frame || !(response.headers.get('content-type') ?? '').startsWith('text/html')) return response
  const rendered = await response.text()
  const main = /<main>([\s\S]*)<\/main>/.exec(rendered)?.[1]
  if (main === undefined) return new Response(rendered, response)
  const drawn = await drawWithReact(env, request, url, site, rendered, { frame: store.frame, sections: [{ html: main, isMainHeading: false }] }, response.headers, key)
  return drawn ?? new Response(rendered, response)
}
