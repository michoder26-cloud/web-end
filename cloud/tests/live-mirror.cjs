// Tests public/we-live.js in a real Chrome: a saved (owner-edited) page whose React app runs in a hidden twin.
//   node tests/live-mirror.cjs
// Needs puppeteer-core (../node_modules) and Chrome from Playwright (or CHROME=path). No network: React comes
// from tests/fixtures/live/vendor, served the way esm.sh would serve it.
const http = require('node:http')
const fs = require('node:fs')
const path = require('node:path')

const root = path.join(__dirname, '..')
const fixtures = path.join(__dirname, 'fixtures', 'live')
const puppeteer = require(path.join(root, '..', 'node_modules', 'puppeteer-core'))

let failed = 0
const check = (ok, name, detail = '') => { console.log(`${ok ? 'ok  ' : 'FAIL'}  ${name}${ok || !detail ? '' : `: ${detail}`}`); if (!ok) failed++ }
const pause = (ms) => new Promise((done) => setTimeout(done, ms))

// Same header as cagedHeaders in src/http.ts (checked below so the two do not drift apart).
const caged = "sandbox allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox allow-modals allow-downloads; default-src https: data: blob: 'self' 'unsafe-inline' 'unsafe-eval'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'"
const httpTs = fs.readFileSync(path.join(root, 'src', 'http.ts'), 'utf8')
check(httpTs.includes(caged), 'the test uses the same sandbox header as src/http.ts')
const cageStart = (fs.readFileSync(path.join(root, 'src', 'copying.ts'), 'utf8').match(/export const cageStart = `([^`]*)`/) || [])[1] || ''
check(cageStart.length > 100, 'cageStart is read from src/copying.ts')

// The key rule from the contract, word for word: it marks the page as the draw room saves it.
function weKeys(doc) {
  const skip = /^(script|style|link|meta|noscript|template|base|title)$/i
  const walk = (parent, prefix) => {
    let i = 0
    for (const child of parent.children) {
      if (skip.test(child.tagName) || child.hasAttribute('data-we-skip')) continue
      const key = prefix === '' ? String(i) : `${prefix}.${i}`
      child.setAttribute('data-we-k', key)
      walk(child, key)
      i++
    }
  }
  walk(doc.body, '')
}

const app = fs.readFileSync(path.join(fixtures, 'app.html'), 'utf8')
const badApp = fs.readFileSync(path.join(fixtures, 'bad-app.html'), 'utf8')
const otherApp = '<!doctype html><html><head><title>Other</title></head><body><main><p>Another page</p></main></body></html>'
const lt = String.fromCharCode(92) + 'u003c'
const pages = {}
// The public page as renderCopy makes it: the saved body, then #we-app and /we-live.js at the end.
const publicPage = (saved, appHtml, route = '/') => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Bakery</title>
<script>window.__errs=[];addEventListener('error',function(e){__errs.push(String(e.message))});addEventListener('unhandledrejection',function(e){__errs.push('rejection '+e.reason)})</script>
<script>${cageStart}</script><style>${saved.css}</style></head><body>${saved.body}
<script type="application/json" id="we-app" data-route="${route}">${JSON.stringify(appHtml).split('<').join(lt)}</script>
<script src="/we-live.js"></script></body></html>`

const types = { '.js': 'text/javascript; charset=utf-8', '.html': 'text/html; charset=utf-8' }
const server = http.createServer((ask, answer) => {
  const url = new URL(ask.url, 'http://x')
  const send = (status, body, headers = {}) => { answer.writeHead(status, { 'Cache-Control': 'no-store', ...headers }); answer.end(body) }
  if (url.pathname === '/draw') return send(200, app, { 'Content-Type': types['.html'] })
  if (url.pathname === '/about') return send(200, '<!doctype html><title>About</title><h1>About page</h1>', { 'Content-Type': types['.html'], 'Content-Security-Policy': caged })
  if (pages[url.pathname]) return send(200, pages[url.pathname], { 'Content-Type': types['.html'], 'Content-Security-Policy': caged })
  const file = url.pathname === '/we-live.js' ? path.join(root, 'public', 'we-live.js') : /^\/(esm|vendor)\/[\w.-]+\.js$/.test(url.pathname) ? path.join(fixtures, url.pathname) : ''
  // The sandboxed page has an empty origin, so module scripts need CORS, as esm.sh gives.
  if (file && fs.existsSync(file)) return send(200, fs.readFileSync(file), { 'Content-Type': types['.js'], 'Access-Control-Allow-Origin': '*' })
  send(404, 'not found')
})

const findChrome = () => {
  if (process.env.CHROME) return process.env.CHROME
  const base = path.join(process.env.LOCALAPPDATA || '', 'ms-playwright')
  for (const dir of fs.existsSync(base) ? fs.readdirSync(base).filter((d) => /^chromium-\d+$/.test(d)).sort().reverse() : []) {
    for (const sub of ['chrome-win64', 'chrome-win']) { const exe = path.join(base, dir, sub, 'chrome.exe'); if (fs.existsSync(exe)) return exe }
  }
  throw new Error('Chrome not found; set CHROME=path')
}

const main = async () => {
  await new Promise((done) => server.listen(0, '127.0.0.1', done))
  const origin = `http://127.0.0.1:${server.address().port}`
  const browser = await puppeteer.launch({ executablePath: findChrome(), headless: true, args: ['--no-first-run'] })
  try {
    const tab = await browser.newPage()
    const pageErrors = []
    tab.on('pageerror', (e) => pageErrors.push(e.message))
    const said = []
    tab.on('console', (m) => said.push(m.text()))

    // 1. Draw: the app's first render gets its keys, then the owner edits the saved copy.
    await tab.goto(`${origin}/draw`)
    await tab.waitForSelector('#count', { timeout: 10000 })
    const saved = await tab.evaluate((keys) => {
      new Function('doc', `(${keys})(doc)`)(document)
      const page = document.body.cloneNode(true)
      page.querySelectorAll('script').forEach((s) => s.remove())
      page.querySelector('#title').textContent = "Anna's bakery"
      const badge = page.querySelector('#badge')
      badge.style.position = 'relative'
      badge.style.left = '30px'
      badge.style.top = '6px'
      badge.style.color = 'rgb(200, 0, 0)'
      page.querySelector('#gone').remove()
      const note = document.createElement('p')
      note.id = 'owner-note'
      note.textContent = 'Order by phone'
      page.querySelector('#plus').before(note)
      const top = document.createElement('span')
      top.id = 'top'
      page.prepend(top)
      return { body: page.innerHTML, css: [...document.querySelectorAll('head style')].map((s) => s.textContent).join('\n') }
    }, weKeys.toString())
    check(/data-we-k="0\.0\.0\.0"/.test(saved.body) && saved.body.includes('id="owner-note"') && !saved.body.includes('id="gone"'), 'the saved page carries keys and the owner edits')
    pages['/page'] = publicPage(saved, app)
    pages['/bad'] = publicPage(saved, badApp)
    pages['/other'] = publicPage(saved, otherApp)

    // 2. The public page with the twin.
    const waitLive = async (timeout = 25000) => {
      const end = Date.now() + timeout
      while (Date.now() < end) { const state = await tab.evaluate(() => document.documentElement.getAttribute('data-we-live')); if (state) return state; await pause(100) }
      return null
    }
    const text = (sel) => tab.evaluate((s) => { const n = document.querySelector(s); return n ? n.textContent : null }, sel)
    const cls = (sel) => tab.evaluate((s) => { const n = document.querySelector(s); return n ? n.className : null }, sel)
    const click = async (sel) => { await tab.click(sel); await pause(250) }

    const began = Date.now()
    await tab.goto(`${origin}/page`)
    const state = await waitLive()
    check(state === 'on', 'the twin starts and its parts match the saved page', `${state} after ${Date.now() - began} ms`)
    console.log(`      (twin ready after ${Date.now() - began} ms)`)
    const frame = await tab.evaluate(() => { const f = document.querySelector('iframe[data-we-skip]'); let doc = 'none'; try { doc = f.contentDocument === null ? 'null' : 'readable' } catch (e) { doc = 'throws' } return { has: !!f, doc, hidden: f && getComputedStyle(f).visibility } })
    check(frame.has && frame.hidden === 'hidden', 'the twin is a hidden frame')
    console.log(`      (twin document from the page: ${frame.doc}; the sandbox gives the srcdoc frame its own origin)`)

    await click('#menu')
    check((await text('#menu')) === 'Close' && (await tab.$$eval('#menu-list li', (l) => l.length)) === 2, 'the menu opens on the visible page')
    check(/\bopen\b/.test(await cls('header')) && /\bon\b/.test(await cls('#menu')), "React's class changes reach the visible page")
    const menuLook = await tab.evaluate(() => ({ css: (document.getElementById('we-live-css') || {}).textContent || '', bg: getComputedStyle(document.getElementById('menu-list')).backgroundColor }))
    check(menuLook.css.includes('.menu') && menuLook.bg === 'rgb(1, 2, 3)', 'CSS the app makes while running is copied too', JSON.stringify(menuLook))
    await click('#menu')
    check((await text('#menu')) === 'Menu' && !(await tab.$('#menu-list')) && !/\bopen\b/.test(await cls('header')), 'the menu closes again')

    await click('#plus')
    check((await text('#count')) === 'Clicked 1 times', 'the counter counts', await text('#count'))
    check((await text('#title')) === "Anna's bakery", "the owner's heading stays although the app changed it", await text('#title'))
    const badge = await tab.evaluate(() => { const b = document.getElementById('badge'); return { cls: b.className, left: b.style.left, top: b.style.top, color: b.style.color, opacity: b.style.opacity, position: b.style.position } })
    check(/\bodd\b/.test(badge.cls) && !/\beven\b/.test(badge.cls), "React's class change applies to the moved part", badge.cls)
    check(badge.left === '30px' && badge.top === '6px' && badge.position === 'relative' && badge.color === 'rgb(200, 0, 0)', 'the moved part keeps the place and colour the owner gave it', JSON.stringify(badge))
    check(badge.opacity === '0.5', "the app's own style change still applies to it", JSON.stringify(badge))
    const note = await tab.evaluate(() => { const n = document.getElementById('owner-note'); return n && { text: n.textContent, before: n.previousElementSibling && n.previousElementSibling.id, after: n.nextElementSibling && n.nextElementSibling.id } })
    check(note && note.text === 'Order by phone' && note.before === 'count' && note.after === 'plus', 'the part the owner added stays as it was', JSON.stringify(note))
    check(!(await tab.$('#gone')), 'the part the owner deleted stays deleted')
    await click('#plus')
    check((await text('#count')) === 'Clicked 2 times' && /\beven\b/.test(await cls('#badge')), 'it keeps counting', await text('#count'))

    await click('#tab-prices')
    check((await text('#panel')) === 'Bread 3 EUR' + 'Cake 4 EUR' && /\bactive\b/.test(await cls('#tab-prices')) && !/\bactive\b/.test(await cls('#tab-hours')), 'the tabs switch', await text('#panel'))
    await click('#tab-hours')
    check((await text('#panel')) === 'Open 7 to 18', 'and switch back', await text('#panel'))

    await tab.click('#name')
    await tab.type('#name', 'Anna', { delay: 30 })
    await pause(250)
    check((await text('#echo')) === 'Hello, Anna', 'typing is echoed by the app', await text('#echo'))
    check((await tab.$eval('#name', (n) => n.value)) === 'Anna', 'the field keeps what was typed')

    const here = tab.url()
    await click('#top-link')
    check(tab.url().split('#')[0] === here.split('#')[0] && (await text('#menu')) === 'Menu', 'a #link on the page does not leave it')
    await click('#menu')
    check((await text('#menu')) === 'Close', 'the app still works after that')

    check((await tab.evaluate(() => window.__errs)).length === 0 && pageErrors.length === 0, 'nothing went wrong on the page', JSON.stringify([await tab.evaluate(() => window.__errs), pageErrors]))

    check(!said.some((m) => m.includes('[we-live]')), 'it writes nothing in the console', said.join(' | '))

    await Promise.all([tab.waitForNavigation({ timeout: 10000 }), tab.click('#about-link')])
    check(new URL(tab.url()).pathname === '/about' && (await text('h1')) === 'About page', 'a link to another page goes there as usual', tab.url())

    // 3. An app that breaks: the page stays as saved, quietly.
    pageErrors.length = 0
    await tab.goto(`${origin}/bad`)
    const bad = await waitLive()
    check(bad === 'off', 'a broken app leaves the page still', String(bad))
    await click('#menu')
    check((await text('#menu')) === 'Menu' && !(await tab.$('#menu-list')) && (await text('#count')) === 'Clicked 0 times', 'its parts stay as saved')
    check(!(await tab.$('iframe')), 'the twin is taken away')
    check((await tab.evaluate(() => window.__errs)).length === 0 && pageErrors.length === 0, 'and no error reaches the page', JSON.stringify([await tab.evaluate(() => window.__errs), pageErrors]))

    // 4. An app whose parts are not the saved page's parts.
    await tab.goto(`${origin}/other`)
    check((await waitLive()) === 'off' && (await text('#count')) === 'Clicked 0 times', 'an app that does not match the page leaves it still')

    // 5. ?we-debug tells what happens.
    said.length = 0
    await tab.goto(`${origin}/page?we-debug`)
    await waitLive()
    await pause(200)
    check(said.some((m) => m.includes('[we-live] parts matched')), '?we-debug writes what it does in the console', said.join(' | '))
  } finally {
    await browser.close()
    server.close()
  }
}

main().then(() => {
  console.log(failed ? `\n${failed} failed` : '\nall passed')
  process.exit(failed ? 1 : 0)
}, (e) => {
  console.log('FAIL  the test could not run:', e && e.stack)
  process.exit(1)
})
