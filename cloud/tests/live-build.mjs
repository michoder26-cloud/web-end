// Checks the build side of live React pages: build-room.js turns a tiny Vite + React project with react-router-dom into
// pages whose router starts at window.__weRoute, and the draw room gives the drawn page data-we-k keys.
// Needs network (esm.sh, jsdelivr) and Chrome. Usage: node tests/live-build.mjs
import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { build } from 'esbuild'

const puppeteer = (await import('file:///C:/Users/TKTF/Desktop/web-end/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js')).default
const chrome = process.env.CHROME || `${homedir()}/AppData/Local/ms-playwright/chromium-1254/chrome-win64/chrome.exe`

// The draw room as the server makes it.
const bundled = await build({ entryPoints: ['src/files-page.ts'], bundle: true, format: 'esm', platform: 'node', external: ['cloudflare:*'], write: false, logLevel: 'silent' })
const { drawRoom } = await import(`data:text/javascript;base64,${Buffer.from(bundled.outputFiles[0].text).toString('base64')}`)
const drawHtml = await drawRoom().text()

const files = {
  'package.json': JSON.stringify({ dependencies: { react: '18.3.1', 'react-dom': '18.3.1', 'react-router-dom': '6.26.2' } }),
  'index.html': '<!doctype html><html><head><meta charset="utf-8"><title>T</title></head><body><div id="root"></div><script type="module" src="/src/main.jsx"></script></body></html>',
  'src/main.jsx': `import React from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Routes, Route, Link } from 'react-router-dom'
const Home = () => <h1 id="page">Home page</h1>
const About = () => <h1 id="page">About page</h1>
createRoot(document.getElementById('root')).render(<BrowserRouter><nav><Link to="/">Home</Link> <Link to="/about">About</Link></nav><main><Routes><Route path="/" element={<Home />} /><Route path="/about" element={<About />} /></Routes></main></BrowserRouter>)`,
}

let served = {}
const server = createServer((request, response) => {
  const path = new URL(request.url, 'http://x').pathname
  const body = path === '/build-room.js' ? readFileSync('public/build-room.js', 'utf8') : path === '/draw-room' ? drawHtml : served[path]
  if (body === undefined) return response.writeHead(404).end()
  response.writeHead(200, { 'Content-Type': path.endsWith('.js') ? 'text/javascript' : 'text/html; charset=utf-8' }).end(body)
}).listen(0)
const base = `http://localhost:${server.address().port}`
served['/room'] = '<!doctype html><script src="/build-room.js"></script>'

let failed = 0
const check = (ok, what) => { if (!ok) failed++; console.log(`${ok ? 'ok  ' : 'FAIL'}  ${what}`) }

const browser = await puppeteer.launch({ executablePath: chrome, headless: true })
try {
  const page = await browser.newPage()
  await page.goto(`${base}/room`)
  // The room answers its parent; here it is the top page, so it is its own parent.
  const made = await page.evaluate((files) => new Promise((yes) => {
    addEventListener('message', (event) => { if (event.data?.type === 'we-built') yes(event.data) })
    postMessage({ type: 'we-build', files, names: Object.keys(files) }, '*')
  }), files)
  check(!made.error && made.pages?.length === 2, `built ${made.pages?.length ?? 0} pages ${made.error ? `(${made.error} ${made.text ?? ''})` : ''}`)
  const about = made.pages?.find((one) => one.route === '/about')
  check(Boolean(about), 'there is an /about page')
  check(/MemoryRouter/.test(about?.html ?? '') && /__weRoute/.test(about?.html ?? ''), 'the bundle has the memory-router wrapper')

  // The built page, run where its address is not its route, shows the route named by window.__weRoute.
  served['/run'] = about.html.replace(/<head>/i, '<head><script>window.__weRoute="/about"</script>')
  served['/plain'] = about.html
  await page.goto(`${base}/run`)
  const shown = await page.waitForFunction(() => document.getElementById('page')?.textContent, { timeout: 30000 }).then((one) => one.jsonValue()).catch(() => null)
  check(shown === 'About page', `with __weRoute='/about' it shows "${shown}"`)
  await page.goto(`${base}/plain`)
  const plain = await page.waitForFunction(() => document.getElementById('page')?.textContent ?? (document.getElementById('root')?.children.length ? 'none' : ''), { timeout: 30000 }).then((one) => one.jsonValue()).catch(() => null)
  check(plain === 'none', `without __weRoute at /plain no route matches (${plain})`)
  served['/'] = about.html
  await page.goto(`${base}/`)
  const home = await page.waitForFunction(() => document.getElementById('page')?.textContent, { timeout: 30000 }).then((one) => one.jsonValue()).catch(() => null)
  check(home === 'Home page', `without __weRoute at / it shows "${home}"`)

  // The draw room: draws the page at its route and gives every element a key.
  served['/parent'] = '<!doctype html><body></body>'
  await page.goto(`${base}/parent`)
  const drawn = await page.evaluate((html) => new Promise((yes) => {
    const frame = document.createElement('iframe')
    frame.src = '/draw-room'
    addEventListener('message', (event) => { if (event.data?.type === 'we-drawn') yes(event.data) })
    frame.addEventListener('load', () => frame.contentWindow.postMessage({ type: 'we-draw', html, url: '/about' }, '*'), { once: true })
    document.body.append(frame)
    setTimeout(() => yes(null), 40000)
  }), about.html)
  check(Boolean(drawn), 'the draw room answered')
  const doc = drawn?.html ?? ''
  check(/About page/.test(doc), 'the draw room drew the /about route')
  check(/<div[^>]*id="root"[^>]*data-we-k="0"|<div[^>]*data-we-k="0"[^>]*id="root"/.test(doc), 'the root box has key "0"')
  check(/<h1[^>]*data-we-k="0\.1\.0"/.test(doc), 'the heading has key "0.1.0"')
  check(!/<script[^>]*data-we-k/.test(doc), 'scripts get no key')
} finally {
  await browser.close()
  server.close()
}
console.log(failed ? `\n${failed} checks failed.` : '\nAll checks passed.')
process.exit(failed ? 1 : 0)
