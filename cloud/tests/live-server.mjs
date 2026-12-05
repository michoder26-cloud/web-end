// Tests the server half of live React pages: a page dropped with its app keeps it, the editor never runs it, and
// the code made from the page carries it with we-live.js. Start the Worker of drafts with
//   node_modules/.bin/wrangler dev -c wrangler.test-drafts.jsonc --local --port 8833
// then: PORT=8833 node tests/live-server.mjs
import http from 'node:http'

const port = Number(process.env.PORT || 8833)
const key = 'test-only-draft-key-0123456789abcdef'
let failed = 0
const check = (ok, name, detail = '') => { console.log(`${ok ? 'ok  ' : 'FAIL'}  ${name}${ok || !detail ? '' : `: ${detail}`}`); if (!ok) failed++ }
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
const manage = (path, body) => ask('new-try.localhost', path, { method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body) })

const draft = JSON.parse((await manage('/create', {})).text)
const host = `${draft.id}-try.localhost`
const owner = `/owner/${draft.code}`
const send = (path, body) => ask(host, `${owner}/editor/${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
// In the Shopify code the page sits in a srcdoc attribute, so its quotes are written as &quot;.
const plain = (text) => text.replaceAll('&quot;', '"').replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&amp;', '&')
const shopify = async () => plain(JSON.parse((await ask(host, `${owner}/shopify?page=home`)).text || '{}').code ?? '')

const app = '<!doctype html><html><head><script type="module">document.body.innerHTML = "<div id=root><h1>Live counter</h1></div>"</script></head><body><div id="root"></div></body></html>'
const html = '<!doctype html><title>Live</title><body><div data-we-k="0"><h1 data-we-k="0.0">Live counter</h1><button data-we-k="0.1" data-we-selected>0</button></div></body>'

check((await send('home/add-page', { html, path: 'index.html', slug: 'home', app, route: '/../x?' })).status === 400, 'a route with a query is refused')
check((await send('home/add-page', { html, path: 'index.html', slug: 'home', app: 'x'.repeat(1_200_001) })).status === 400, 'an app over 1,200,000 characters is refused')
const added = await send('home/add-page', { html, path: 'index.html', slug: 'home', app, route: '/about' })
check(added.status === 200 && JSON.parse(added.text).live === true, 'a page is added with its app', added.text)

const editor = (await ask(host, owner)).text
check(editor.includes('Live counter') && editor.includes('data-we-k="0.1"'), 'the editor shows the page with its keys')
check(!editor.includes('we-app') && !editor.includes('we-live.js'), 'the editor carries no app and no we-live.js')
check(!editor.includes('data-we-selected'), "the editor's own marks are not kept from the files")

check((await manage('/keep', { id: draft.id })).text.includes('true'), 'the draft is kept')
let code = await shopify()
check(code.includes('id="we-app"') && code.includes('data-route="/about"') && code.includes('<script src="/we-live.js"></script>'), 'the Shopify code has the app and we-live.js')
check(code.includes('\\u003cdiv id=root>') && !code.includes('<div id=root>'), "the app's \"<\" are written as \\u003c")
check(code.indexOf('localStorage') < code.indexOf('id="we-app"') && code.indexOf('id="we-app"') < code.indexOf('/we-live.js'), 'the cage comes first, then the app, then we-live.js')

// The editor saves the whole page as the owner arranged it, the way public/copy-editor.js does. Here the owner
// changed the words and duplicated the button: the copy must not take the original's key.
const saved = await send('home/copy', { html: '<div data-we-k="0"><h1 data-we-k="0.0">Owner words</h1><button data-we-k="0.1">0</button><button data-we-k="0.1">0</button><p>New</p></div>' })
check(saved.status === 200 && !JSON.parse(saved.text).still, 'the editor saves the page', saved.text)
code = await shopify()
check(code.includes('Owner words') && code.includes('id="we-app"') && code.includes('data-route="/about"'), 'saving in the editor keeps the app and its route')
check(code.includes('<h1 data-we-k="0.0">') && code.includes('<button data-we-k="0.1">0</button><button>0</button>'), 'saving keeps the keys, and a duplicate gets none')

const zip = await ask(host, `${owner}/download`)
check(zip.headers['content-type'] === 'application/zip', 'the kept draft downloads')

const runtime = await ask(host, '/we-live.js')
console.log(`info  the draft host answers /we-live.js with ${runtime.status}${runtime.status === 200 ? '' : ' (public/we-live.js not built into .open-next/assets yet)'}`)
check([200, 404].includes(runtime.status) && runtime.status !== 410, 'the draft host lets /we-live.js through to the static files')

await manage('/erase', { id: draft.id })
console.log(failed ? `\n${failed} checks failed.` : '\nAll checks passed.')
process.exit(failed ? 1 : 0)
