// node --experimental-strip-types tests/split-page.mjs
import assert from 'node:assert/strict'
import { splitPage } from '../src/split-page.ts'

const page = `<!doctype html><html><head><title>Gyeol</title><style>body{min-height:100vh}</style></head><body class="x">
<div class="bar">Shipped from inside the EU.</div>
<div id="wrap"><header class="top"><nav><a href="/">Gyeol</a><button id="menu">Menu</button></nav></header>
<main><article><header><h2>Card title</h2></header><p>Hello</p><footer>card foot</footer></article><img src="a.jpg"><br></main>
<footer class="end"><p>© Gyeol</p></footer></div>
<script>document.getElementById('menu')&&document.getElementById('menu').addEventListener('click',()=>{})</script>
</body></html>`
const cut = splitPage(page)
assert.ok(cut, 'a page with a header and footer is cut')
// Header: the notice bar and the header, the page's head with the fitting style, the wrapper closed, scripts kept.
assert.match(cut.header, /Shipped from inside the EU/)
assert.match(cut.header, /<header data-we-header class="top">/)
assert.match(cut.header, /<\/header><\/div><script>/)
assert.match(cut.header, /min-height:0!important/)
assert.doesNotMatch(cut.header, /Hello|© Gyeol/)
// Middle: the content only, its own article header and footer stay, the wrapper opened and closed again.
assert.match(cut.main, /<div id="wrap">\s*<main>/)
assert.match(cut.main, /Card title[\s\S]*card foot[\s\S]*<\/main>\s*<\/div>/)
assert.doesNotMatch(cut.main, /Shipped from|© Gyeol|data-we-/)
assert.match(cut.main, /<script>document\.getElementById/)
// Footer: the wrapper opened, the footer marked, nothing else.
assert.match(cut.footer, /<body class="x"><div id="wrap"><footer data-we-footer class="end">/)
assert.doesNotMatch(cut.footer, /Hello|Shipped from/)
// Every part is a whole page with balanced divs.
for (const part of Object.values(cut)) {
  assert.match(part, /^<!doctype html>[\s\S]*<\/html>$/)
  assert.equal((part.match(/<div\b/g) || []).length, (part.match(/<\/div>/g) || []).length)
}
// Pages without a header or a footer of their own are not cut.
assert.equal(splitPage('<html><body><main>x</main><footer>f</footer></body></html>'), null)
assert.equal(splitPage('<html><body><article><header>h</header><footer>f</footer></article></body></html>'), null)
assert.equal(splitPage('<div>no body</div>'), null)
// Script text that looks like tags does not confuse it.
const tricky = splitPage('<html><head></head><body><header>H<script>var s="</header><footer>"</script></header><main>M</main><footer>F</footer></body></html>')
assert.match(tricky.main, /<main>M<\/main>/)
assert.match(tricky.footer, /<footer data-we-footer>F<\/footer>/)
console.log('split-page: all checks passed')
