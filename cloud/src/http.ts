import { fitMovedHash } from './fit-moved'

export const securityHeaders = {
  'Content-Security-Policy':
    "default-src 'self'; img-src 'self' https: data:; media-src 'self' https:; style-src 'self' 'unsafe-inline'; font-src 'self'; script-src 'none'; frame-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Content-Type-Options': 'nosniff',
}

// A page moved with its own look may still load fonts and photos from the old site until they are copied. Scripts stay off.
// Its only script is the one that keeps parts the owner moved on screen (fit-moved.ts).
export const copyHeaders = { ...securityHeaders, 'Content-Security-Policy': securityHeaders['Content-Security-Policy'].replace("font-src 'self'", "font-src 'self' https: data:").replace("script-src 'none'", `script-src ${fitMovedHash}`) }

// A page with its own code, brought in as files. The sandbox gives it an empty origin: its code runs, but it is a stranger
// to this site, so it can't read the back office, use anyone's login, or see cookies.
export const cagedHeaders = { ...securityHeaders, 'Content-Security-Policy': "sandbox allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox allow-modals allow-downloads; default-src https: data: blob: 'self' 'unsafe-inline' 'unsafe-eval'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'" }

// Owner links hold a secret, so they must not leak to other sites or search engines.
export const privateHeaders = { ...securityHeaders, 'Referrer-Policy': 'no-referrer', 'X-Robots-Tag': 'noindex' }

export const html = (body: string, status = 200, headers: Record<string, string> = securityHeaders) =>
  new Response(body, {
    headers: { ...headers, 'Cache-Control': 'no-store', 'Content-Type': 'text/html; charset=utf-8' },
    status,
  })

export const notFound = () => html('<!doctype html><meta charset="utf-8"><title>Not found</title><h1>Page not found</h1>', 404)

export const see = (url: URL, path: string, cookie?: string) =>
  new Response(null, {
    headers: { 'Cache-Control': 'no-store', Location: `${url.origin}${path}`, ...(cookie ? { 'Set-Cookie': cookie } : {}) },
    status: 303,
  })

export const escapeHtml = (value: unknown) =>
  String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
