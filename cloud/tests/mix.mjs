// "Mix websites": a part dragged from one page into another brings the rules it uses, tied to its own class, and
// nothing that could restyle the page it lands on.
// Run: node tests/mix.mjs
import assert from 'node:assert/strict'
import { build } from 'esbuild'

// mix.ts uses css.ts, so it is bundled first: Node's type stripping does not follow imports without ".ts".
const built = await build({ bundle: true, entryPoints: [new URL('../src/mix.ts', import.meta.url).pathname.replace(/^\/(\w:)/, '$1')], format: 'esm', write: false })
const { hasMix, markMix, maxMixGone, mixCss, mixedIn, pageOf, scopeSelector, settleMix, usedBy } = await import(`data:text/javascript;base64,${Buffer.from(built.outputFiles[0].text).toString('base64')}`)

const S = '.wemx-abc12345'
const scoped = (selector, page) => scopeSelector(selector, S, page)?.selector ?? null

// ---- Selectors ----
assert.equal(scoped('.card'), `${S} .card,.card${S}`)
assert.equal(scoped('.card:hover > a'), `${S} .card:hover > a,.card${S}:hover > a`)
assert.equal(scoped('section.hero h1'), `${S} section.hero h1,section.hero${S} h1`)
assert.equal(scoped('*'), `${S} *,${S}`)
assert.equal(scoped('*::before'), `${S} *::before,${S}::before`)
assert.equal(scoped('::selection'), `${S} ::selection,${S}::selection`)
assert.equal(scoped('.md\\:flex'), `${S} .md\\:flex,.md\\:flex${S}`)
assert.equal(scoped('a:not(.x):hover'), `${S} a:not(.x):hover,a${S}:not(.x):hover`)
assert.equal(scoped('a[href^="http:"]:hover'), `${S} a[href^="http:"]:hover,a[href^="http:"]${S}:hover`)
// CSS.escape writes "2xl:flex" as "\32 xl\:flex": the space ends the code, not the compound.
assert.equal(scoped('.\\32 xl\\:flex'), `${S} .\\32 xl\\:flex,.\\32 xl\\:flex${S}`)
assert.deepEqual(scopeSelector(':root', S), { page: true, root: true, selector: S })
assert.deepEqual(scopeSelector('html body', S), { page: true, root: true, selector: S })
assert.deepEqual(scopeSelector('body', S), { page: true, root: false, selector: S })
assert.equal(scoped('html body .card'), `${S} .card,.card${S}`)
assert.equal(scoped('body > .wrap'), `${S} > .wrap,.wrap${S}`)
assert.equal(scoped('body > *'), `${S} > *,${S}`)
console.log('ok  selectors are tied to the part')

// What follows the part's outer element on its new page is never reached.
assert.equal(scoped('* + *'), `${S} * + *`)
assert.equal(scoped('.card + .card'), `${S} .card + .card`)
assert.equal(scoped('h2 ~ p'), `${S} h2 ~ p`)
assert.equal(scoped('body > * + *'), `${S} > * + *`)
assert.equal(scoped('body + div'), null)
assert.equal(scoped('> .x'), null)
for (const one of ['* + *', '.card + .card', 'section + section', 'h2 ~ p', 'body > * + *', '.a + .b .c']) {
  for (const part of scoped(one).split(',')) assert.ok(part.startsWith(`${S} `), `"${one}" would reach the next part of the page: ${part}`)
}
console.log('ok  rules for what follows a part do not leak')

// ---- The page the part lived in ----
const dark = pageOf({ htmlAttrs: { class: 'dark', 'data-theme': 'night', lang: 'en' }, bodyAttrs: { class: '__className_x bg-background antialiased', id: 'top' } })
const light = pageOf({ htmlAttrs: { 'data-theme': 'day' }, bodyAttrs: {} })
assert.deepEqual(scopeSelector('.dark', S, dark), { page: true, root: false, selector: S })
assert.deepEqual(scopeSelector('.__className_x', S, dark), { page: true, root: false, selector: S })
assert.deepEqual(scopeSelector('#top', S, dark), { page: true, root: false, selector: S })
assert.equal(scoped('.dark .card', dark), `${S} .card,.card${S}`)
assert.equal(scoped('.dark .card', light), `${S} .dark .card,.dark${S} .card`, 'not a page class there: an ordinary element')
assert.equal(scoped('html.dark body .card', dark), `${S} .card,.card${S}`)
assert.equal(scoped('html.dark .card', light), null, 'the page was not dark: the rule never applied')
assert.equal(scoped('html[data-theme=night] .card', dark), `${S} .card,.card${S}`)
assert.equal(scoped('[data-theme="night"] .card', dark), `${S} .card,.card${S}`)
assert.equal(scoped('html[data-theme=night]', light), null)
assert.equal(scoped('html[data-theme=night] .card', light), null)
assert.equal(scoped('html:not(.dark) .card', dark), null)
assert.equal(scoped('html:not(.dark) .card', light), `${S} .card,.card${S}`)
// A state the page is in only now and then would hold for ever on the part.
assert.equal(scoped(':root:has(.x) .card', light), null)
assert.equal(scoped('html:has(dialog[open]) .card', light), null)
assert.equal(scoped('body:hover .card', light), null)
assert.equal(scoped(':root:lang(en) .card', light), `${S} .card,.card${S}`)
// Tailwind's dark mode asks the page; it is answered once, here.
assert.equal(scoped('.dark\\:bg-black:where(.dark, .dark *)', dark), `${S} .dark\\:bg-black,.dark\\:bg-black${S}`)
assert.equal(scoped('.x:is(html.dark *)', light), null)
// A drawn piece of the page is not the page.
assert.equal(scoped('body::before', light), null)
assert.equal(scoped('body::selection', light), null)
assert.equal(scoped('html::-webkit-scrollbar-thumb', light), null)
assert.equal(scoped('.dark::after', dark), null)
console.log('ok  what the old page switched on is read from that page')

// ---- A whole part ----
const source = {
  htmlAttrs: { class: 'dark' },
  bodyAttrs: { class: 'font-sans' },
  css: `@import url(https://evil.example/x.css);@layer base,utilities;
:root{--ink:#111;--paper:#fafafa}
.dark{--ink:#eee;--paper:#000}
html{font-size:62.5%;scroll-behavior:smooth}
html,body{margin:0;min-height:100vh;display:flex;color:var(--ink);background:var(--paper)}
.font-sans{font-family:Inter,sans-serif}
body::before{content:"";position:fixed;inset:0;background:url(/media/3)}
*,::before,::after{box-sizing:border-box}
* + *{margin-top:1.5em}
@layer utilities{.p-6{padding:24px}}
@layer base{h3{margin:0}}
.card{padding:24px;border-radius:12px;background:url(/media/7) center/cover}
.card h3{font:700 22px/1.2 Fraunces,serif}
.card:hover{transform:translateY(-2px);animation:lift .2s ease-out, fade 1s}
.card + .card{margin-left:20px}
.unused{color:red}
.dark .card{border:1px solid #333}
html:not(.dark) .card{border:1px solid #ddd}
#buy{background:var(--ink)}
@media (max-width:600px){.card{padding:12px}.unused{display:none}}
@font-face{font-family:Fraunces;src:url(/media/9)}
@font-face{font-family:Nope;src:url(/media/10)}
@keyframes lift{to{transform:none}}
@keyframes fade{from{opacity:0}}
@keyframes other{to{opacity:0}}`,
}
const part = '<div class="card p-6"><h3>Cake</h3><a id="buy" href="/x">Buy</a></div>'
const css = mixCss(source, part, 'abc12345')
assert.ok(css.includes(`${S}{--ink:#111;--paper:#fafafa}`), 'the page variables come along')
assert.ok(css.includes(`${S}{--ink:#eee;--paper:#000}`), 'and those its dark mode set')
assert.ok(css.indexOf('--ink:#111') < css.indexOf('--ink:#eee'), 'in their order')
assert.ok(css.includes(`${S}{color:var(--ink);background:var(--paper)}`), 'what a part inherits comes along')
assert.ok(css.includes(`${S}{font-family:Inter,sans-serif}`), 'also from a class of <body>')
assert.ok(!/min-height|display:flex|margin:0;|62\.5%|scroll-behavior|position:fixed|media\/3/.test(css), 'the page layout, its rem size and its drawn pieces do not')
assert.ok(css.includes(`${S} .card,.card${S}{padding:24px`), 'the part keeps its own rules')
assert.ok(css.includes(`${S} .card h3,.card${S} h3{`))
assert.ok(css.includes(`@media (max-width:600px){${S} .card,.card${S}{padding:12px}}`), 'also on small screens')
assert.ok(css.includes(`${S} .card,.card${S}{border:1px solid #333}`), 'what the old page switched on stays on')
assert.ok(!css.includes('#ddd'), 'what it had switched off stays off')
assert.ok(css.includes(`${S} #buy,#buy${S}`))
assert.ok(css.includes('font-family:Fraunces') && !css.includes('Nope'), 'only the fonts it uses')
// Layers are written out plain, later layers after earlier ones, so the new page's plain rules do not beat them all.
assert.ok(!css.includes('@layer'), 'no layers')
assert.ok(css.includes('{margin:0}') && css.indexOf('{margin:0}') < css.indexOf('{padding:24px}') && css.indexOf('{padding:24px}') < css.indexOf('--ink:#111'), 'in layer order, plain rules last')
// Animations get names of their own, so they cannot replace the new page's.
assert.ok(css.includes('@keyframes lift-wemxabc12345{') && css.includes('@keyframes fade-wemxabc12345{') && !css.includes('other'), 'only the animations it uses, renamed')
assert.ok(css.includes('animation:lift-wemxabc12345 .2s ease-out,fade-wemxabc12345 1s'), 'and its rules ask for them by the new name')
assert.ok(!/@keyframes (lift|fade)\{/.test(css))
assert.ok(!css.includes('unused') && !css.includes('@import'), 'nothing else')
// Every rule is tied to the part, and none reaches past it.
const rules = css.replace(/@(font-face|keyframes)[^{]*\{(?:[^{}]|\{[^{}]*\})*\}/g, '').match(/[^{}]+\{[^{}]*\}/g) ?? []
assert.ok(rules.length > 8)
for (const rule of rules) {
  const selector = rule.slice(0, rule.indexOf('{')).replace(/^@media[^{]*\{/, '')
  for (const one of selector.split(',')) {
    assert.ok(one.includes(S), `not tied to the part: ${one}`)
    const afterOwn = one.slice(one.lastIndexOf(S) + S.length)
    assert.ok(one.startsWith(`${S} `) || one === S || !/[+~]/.test(afterOwn), `reaches past the part: ${one}`)
  }
}
console.log('ok  a part brings its own look and nothing else')

assert.throws(() => mixCss(source, part, 'x'), 'the id is checked')
assert.throws(() => mixCss(source, part, 'a}b{c:d!'), 'the id is checked')
// What the browser sends can only choose among the page's own rules.
const hostile = mixCss(source, '<div class="card" style="background:url(javascript:alert(1))"><style>*{display:none}</style></div>', 'abc12345')
assert.ok(!hostile.includes('javascript') && !hostile.includes('display:none'))
assert.deepEqual([...usedBy('<a class="a b" id=\'x\'>', [{ class: 'dark', id: 'top' }]).classes].sort(), ['a', 'b', 'dark'])
assert.equal(mixCss({ css: '' }, part, 'abc12345'), '')
assert.equal(mixCss({}, part, 'abc12345'), '')
// Broken CSS in the source never throws.
assert.doesNotThrow(() => mixCss({ css: '.card{color:red}}}.card{{{ @media (x){.card{' }, part, 'abc12345'))
console.log('ok  nothing the browser sends reaches the style sheet')

// ---- A part's look on its page ----
// The page's own CSS is never rewritten: it may be broken, and what is in it stays byte for byte.
const own = `.a{color:red}}\n.b{content:", "; color:blue}/* a note */.mx-gutter{margin:0}.c{content:"/*"}`
const lookA = markMix('aaaaaaa1', css)
const lookB = markMix('bbbbbbb2', '.wemx-bbbbbbb2{color:blue}')
const page = own + lookA + lookB
assert.ok(hasMix(page, 'aaaaaaa1') && !hasMix(page, 'ccccccc3'))
assert.deepEqual([...mixedIn('<div class="card wemx-aaaaaaa1"></div><p class="wemx-bbbbbbb2x mx-auto wemx-short"></p>')], ['aaaaaaa1'])
const both = settleMix(page, '<div class="wemx-aaaaaaa1"></div><i class="wemx-bbbbbbb2"></i>')
assert.equal(both.css, page, 'parts that are on the page keep their look')
assert.deepEqual(both.gone, {})
const one = settleMix(page, '<i class="x wemx-bbbbbbb2"></i>')
assert.equal(one.css, own + lookB, 'the look of a part that is gone is cut out, and nothing else changes')
assert.deepEqual(Object.keys(one.gone), ['aaaaaaa1'])
// Undo brings the part back, even in a later sitting: its look comes back with it.
const back = settleMix(one.css, '<div class="wemx-aaaaaaa1"></div><i class="wemx-bbbbbbb2"></i>', one.gone)
assert.equal(back.css, own + lookB + lookA)
assert.deepEqual(back.gone, {})
// A page with no mixed-in parts is left exactly as it is.
assert.deepEqual(settleMix(own, '<p class="mx-auto mx-gutter"></p>'), { css: own, gone: {} })
// What is put aside has a limit; the oldest go first.
const big = 'x'.repeat(maxMixGone / 2 + 10)
let kept = settleMix(markMix('aaaaaaa1', big), '<p></p>')
kept = settleMix(kept.css + markMix('bbbbbbb2', big), '<p></p>', kept.gone)
assert.deepEqual(Object.keys(kept.gone), ['bbbbbbb2'])
// A look cannot close its own mark.
assert.equal(markMix('aaaaaaa1', 'a{}/*:mx*/b{}*/'), '/*mx:aaaaaaa1*/a{}/\\*:mx*\\/b{}*\\//*:mx*/')
// ...and what it holds still means the same: an escaped "/" or "*" in a string or an address is that character.
assert.equal(markMix('aaaaaaa1', 'a{background:url(https://x.y/a/*/b.png)}'), '/*mx:aaaaaaa1*/a{background:url(https://x.y/a/\\*\\/b.png)}/*:mx*/')
// The page's own CSS may hold something that looks like the start of a mark: nothing of its own is cut.
const tricky = '.a{content:"/*mx:zzzzzzz9*/"}.keep{color:red}'
assert.equal(settleMix(tricky + lookA, '<p></p>').css, tricky)
assert.equal(settleMix(tricky + lookA, '<p class="wemx-aaaaaaa1"></p>').css, tricky + lookA)
console.log('ok  looks are added and cut out as text, and come back on undo')

// ---- What the second review found ----
const cssOf = (css, html = '<div class="card"><h3>x</h3></div>', place) => mixCss({ css }, html, 'abc12345', place)
// Rules that ask for something around the part: it was around it on its old page.
const around = [{ tag: 'div', classes: ['grid'] }, { tag: 'section', classes: ['features'], id: 'pricing' }, { tag: 'main' }]
const outer = cssOf('.features .card{color:red}.grid>.card{gap:1px}#pricing .card h3{margin:0}main h3{top:0}section .card{left:0}.other .card{right:0}.features + .card{bottom:0}', undefined, { around })
assert.ok(outer.includes(`${S} .card,.card${S},${S} .features .card,.features${S} .card{color:red}`), outer)
assert.ok(outer.includes(`.card${S}`) && outer.includes('{gap:1px}') && outer.includes('{margin:0}'))
assert.ok(outer.includes(`${S} h3,h3${S},${S} main h3,main${S} h3{top:0}`))
assert.ok(outer.includes('{left:0}') && !outer.includes('right:0') && outer.includes(`${S} .features + .card{bottom:0}`), 'only what really was around it, and never what comes after the part')
assert.equal(cssOf('.features .card{color:red}'), '', 'without the old place, such a rule is not taken')
// A part taken out of a part that was itself mixed in keeps its look.
const again = cssOf('.wemx-old00001 .card,.card.wemx-old00001{color:red}', undefined, { around: [{ tag: 'section', classes: ['wemx-old00001'] }] })
assert.ok(again.includes(`${S} .card,.card${S}`) && again.includes('color:red'), again)
// Tailwind's names with brackets are names.
const tw = cssOf('.w-\\[200px\\]{width:200px}.bg-\\[\\#fff\\]{background:#fff}.h-\\[calc\\(100\\%-2rem\\)\\]{height:1px}.md\\:grid-cols-\\[1fr_2fr\\]{display:grid}.w-\\[9px\\]{width:9px}', '<div class="w-[200px] bg-[#fff] h-[calc(100%-2rem)] md:grid-cols-[1fr_2fr]"></div>')
assert.ok(tw.includes('width:200px') && tw.includes('background:#fff') && tw.includes('height:1px') && tw.includes('display:grid') && !tw.includes('9px'), tw)
// An animation asked for through a variable (Tailwind v4), in quotes, and one named like a keyword.
const spin = cssOf(':root{--animate-spin:spin 1s linear infinite}.card{animation:var(--animate-spin)}@keyframes spin{to{rotate:1turn}}')
assert.ok(spin.includes('--animate-spin:spin-wemxabc12345 1s linear infinite') && spin.includes('@keyframes spin-wemxabc12345{'), spin)
const odd = cssOf('.card{animation:ease 1s ease infinite, "pop" 2s;animation-name:ease}h3{animation:var(--a,pop) 1s}@keyframes ease{to{opacity:0}}@keyframes pop{to{opacity:1}}')
assert.ok(odd.includes('animation-name:ease-wemxabc12345') && odd.includes('"pop-wemxabc12345" 2s') && odd.includes('var(--a,pop-wemxabc12345)'), odd)
assert.ok(!odd.includes('infinite-wemx') && !/ease-wemxabc12345 1s ease-wemx/.test(odd), odd)
// rem meant something else on the old page.
const rem = cssOf('html{font-size:62.5%}body{font-size:1.6rem}.card{padding:2.4rem 1rem;margin:calc(1rem + 2px)}', undefined, { rem: 0.625 })
assert.ok(rem.includes('font-size:1rem') && rem.includes('padding:1.5rem 0.625rem') && rem.includes('calc(0.625rem + 2px)'), rem)
assert.ok(cssOf('.card{padding:2rem}', undefined, { rem: 1 }).includes('padding:2rem') && cssOf('.card{padding:2rem}', undefined, { rem: 99 }).includes('padding:2rem'))
// What the page said for everything does not beat the part's own rules; @property stays behind.
const must = cssOf('body{color:red!important}.card{color:blue}@property --angle{syntax:"<angle>";inherits:false;initial-value:0deg}')
assert.ok(must.includes(`${S}{color:red}`) && !must.includes('!important') && !must.includes('@property'), must)
console.log('ok  what the second review found stays fixed')
