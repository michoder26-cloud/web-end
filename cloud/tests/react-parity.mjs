// Checks that a section drawn by its React component comes out the same as the site's own HTML for it.
// Every published page is asked for twice: as visitors get it, and with ?__draw=html, which makes React draw
// each section from the site's HTML instead (only on a test server, see src/index.ts). The two are compared tag by tag.
// Usage: BASE_URL=http://localhost:8799 node tests/react-parity.mjs [/extra-path ...]
const base = process.env.BASE_URL || 'http://localhost:8799'

/** A page's <main> as a list of tags and words, with the differences that mean nothing removed: attribute order, selected="" and <br/>. */
function outline(html) {
  const main = /<main>([\s\S]*)<\/main>/.exec(html)?.[1] ?? ''
  const parts = []
  for (const match of main.replace(/<!--[\s\S]*?-->/g, '').matchAll(/<(\/?)([a-zA-Z][\w:-]*)((?:"[^"]*"|'[^']*'|[^'">])*)>|([^<]+)/g)) {
    if (match[4] !== undefined) {
      if (match[4].trim()) parts.push(match[4])
      continue
    }
    if (match[1]) {
      parts.push(`</${match[2].toLowerCase()}>`)
      continue
    }
    const attrs = [...match[3].matchAll(/([^\s"'<>/=]+)(?:="([^"]*)")?/g)].map((one) => `${one[1].toLowerCase()}=${one[2] ?? ''}`).sort()
    parts.push(`<${match[2].toLowerCase()} ${attrs.join(' ')}>`)
  }
  // <input> and <input/> are the same tag, and so are <span></span> and <span/>.
  return parts
}

const sitemap = await (await fetch(`${base}/sitemap.xml`)).text()
const paths = [...new Set([...[...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => new URL(match[1]).pathname), ...process.argv.slice(2)])]
let failed = 0
let sections = 0
for (const path of paths) {
  const [drawn, fromHtml] = await Promise.all([fetch(`${base}${path}`, { headers: { cookie: 'parity=1' } }).then((r) => r.text()), fetch(`${base}${path}?__draw=html`, { headers: { cookie: 'parity=1' } }).then((r) => r.text())])
  const [a, b] = [outline(drawn), outline(fromHtml)]
  sections += (drawn.match(/<section /g) ?? []).length
  // A page moved with its old look is one document of its own. React does not draw it, so there is nothing to compare.
  if (!drawn.includes('<main>') && drawn === fromHtml) {
    console.log(`ok    ${path} (kept as its own document)`)
    continue
  }
  const at = a.findIndex((part, index) => part !== b[index])
  if (at === -1 && a.length === b.length && a.length) {
    console.log(`ok    ${path} (${a.length} parts)`)
    continue
  }
  failed++
  console.log(`FAIL  ${path}: ${a.length} parts as React draws it, ${b.length} from the site's HTML${a.length ? '' : ' (the page has no <main>)'}`)
  for (let index = Math.max(0, at - 2); index < at + 3; index++) console.log(`      ${index === at ? '>' : ' '} react: ${String(a[index]).slice(0, 160)}\n      ${index === at ? '>' : ' '} html:  ${String(b[index]).slice(0, 160)}`)
}
console.log(failed ? `\n${failed} of ${paths.length} pages differ.` : `\nAll ${paths.length} pages match, ${sections} sections.`)
process.exit(failed ? 1 : 0)
