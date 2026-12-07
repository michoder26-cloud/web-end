// Tests the Worker of drafts (src/draft.ts). Start it with
//   node_modules/.bin/wrangler dev -c wrangler.test-drafts.jsonc --local --port 8798
// then: node tests/drafts.mjs
import http from 'node:http'

const port = Number(process.env.PORT || 8798)
const key = 'test-only-draft-key-0123456789abcdef'
let failed = 0
const check = (ok, name, detail = '') => { console.log(`${ok ? 'ok  ' : 'FAIL'}  ${name}${ok || !detail ? '' : `: ${detail}`}`); if (!ok) failed++ }
// Each draft has a host of its own, which fetch() would not let us choose.
const ask = (host, path, { method = 'GET', headers = {}, body } = {}) =>
  new Promise((yes, no) => {
    const request = http.request({ host: '127.0.0.1', port, path, method, headers: { Host: `${host}:${port}`, ...(body ? { 'Content-Length': Buffer.byteLength(body) } : {}), ...headers } }, (answer) => {
      let text = ''
      answer.on('data', (part) => (text += part))
      answer.on('end', () => yes({ headers: answer.headers, status: answer.statusCode, text }))
    })
    request.on('error', no)
    request.end(body)
  })
const manage = (path, body, given = key) => ask('new-try.localhost', path, { method: 'POST', headers: { Authorization: `Bearer ${given}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body) })

check((await manage('/create', {}, 'wrong')).status === 404 && (await ask('new-try.localhost', '/create')).status === 404, 'only tktf.at can make a draft')
const one = JSON.parse((await manage('/create', { language: 'th' })).text)
const two = JSON.parse((await manage('/create', {})).text)
check(/^[a-z0-9]{28}$/.test(one.id) && one.id !== two.id && one.until > Date.now() + 6 * 86_400_000, 'a draft has its own address and lasts a week', JSON.stringify(one))
const host = `${one.id}-try.localhost`
const owner = `/owner/${one.code}`
check((await ask(host, owner)).status === 200 && (await ask(host, `${owner}/files`)).text.includes('id="we-files"'), 'its private link opens the editor and the drop page')
check((await ask(`${two.id}-try.localhost`, owner)).status === 404, "a draft's link opens no other draft")
for (const path of ['/', '/setup', '/robots.txt', '/mcp/x', '/admin', '/api/x', '/login', `${owner}/dashboard`, `${owner}/settings`, `${owner}/automations`, `${owner}/news`, `/mcp/${one.code}`]) {
  const answer = await ask(host, path, { method: path === '/setup' ? 'POST' : 'GET' })
  check(answer.status === 404, `a draft shows nothing at ${path.replace(one.code, 'CODE')}`, `${answer.status}`)
}
check((await ask(`${'a'.repeat(28)}-try.localhost`, owner)).status === 404 && (await ask('skin-de.localhost', '/')).status === 404, 'made-up addresses and other sites are not drafts')
const send = (path, body) => ask(host, `${owner}/editor/${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
const page = await send('home/add-page', { html: '<!doctype html><title>Try</title><body><h1>Hello draft</h1><script>1</script></body>', path: 'index.html', slug: 'home' })
check(page.status === 200 && (await ask(host, owner)).text.includes('Hello draft'), 'a dropped page opens in its editor', page.text)
check((await ask(host, owner)).text.includes('id="we-edit-publish"') === false && (await send('home/publish', {})).status === 403, 'a draft cannot be published')
check((await send('home/shopify', { shop: 'x.myshopify.com' })).status === 404, 'a draft fetches no shop')
// A page with its own code is previewed where the code runs: an address without the owner's secret, in the live page's cage.
const preview = await ask(host, `${owner}/preview`)
const lookPath = (preview.headers.location ?? '').replace(/^https?:\/\/[^/]+/, '')
check(preview.status === 303 && /^\/look\/[0-9a-z]+-[0-9a-f]{32}$/.test(lookPath) && !lookPath.includes(one.code), 'a page with its own code is previewed at an address without the secret', `${preview.status} ${lookPath}`)
const look = await ask(host, lookPath)
check(look.status === 200 && look.text.includes('Hello draft') && look.text.includes('<script>1</script>') && !look.text.includes(one.code), 'there its code runs, and the secret is nowhere on the page', `${look.status}`)
check((look.headers['content-security-policy'] ?? '').startsWith('sandbox allow-scripts') && look.headers['referrer-policy'] === 'no-referrer' && look.headers['x-robots-tag'] === 'noindex', 'it runs in the same cage as a live page, and stays private')
const badPass = lookPath.replace(/[0-9a-f]{4}$/, (end) => (end === '0000' ? '1111' : '0000'))
const oldPass = `/look/1-${lookPath.split('-').pop()}`
const otherDraft = (await ask(`${two.id}-try.localhost`, lookPath)).status
check((await ask(host, badPass)).status === 404 && (await ask(host, oldPass)).status === 404 && otherDraft === 404 && (await ask(host, `${lookPath}/nothing-here`)).status === 404, "a wrong or old preview address, or another draft's, shows nothing")
check((await ask(host, '/home')).status === 404 && (await ask(host, '/')).status === 404, 'visitors still see nothing')
check((await ask(host, `${owner}/download`)).status === 403, 'a draft is downloaded only once it is kept')
check((await ask(host, `${owner}/shopify?page=home`)).text.includes('"keep"'), 'a draft goes to Shopify only once it is kept')
check((await manage('/keep', { id: one.id })).text.includes('true') && (await ask(host, owner)).status === 200, 'a draft can be kept')
check((await ask(host, `${owner}/download`)).headers['content-type'] === 'application/zip', 'a kept draft can be downloaded')
check(JSON.parse((await ask(host, `${owner}/shopify?page=home`)).text || '{}').code?.includes('Hello draft'), 'a kept draft gives its page as Shopify code')
check((await manage('/erase', { id: 'b'.repeat(28) })).status === 400, 'only a real draft can be erased')
check((await manage('/erase', { id: one.id })).text.includes('true'), 'a draft can be erased')
const after = [await ask(host, owner), await ask(host, owner), await ask(host, '/media/1')]
check(after.every((answer) => answer.status === 410), 'an erased draft is gone, and stays gone', after.map((answer) => `${answer.status} ${answer.text.slice(0, 80)}`).join(' | '))
check((await ask(`${two.id}-try.localhost`, `/owner/${two.code}`)).status === 200, 'the other draft is untouched')

console.log(failed ? `\n${failed} checks failed.` : '\nAll checks passed.')
process.exit(failed ? 1 : 0)
