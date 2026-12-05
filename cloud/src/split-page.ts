// Cutting a page into the header, middle and footer of a Shopify store's theme. No imports, so tests can load it.
const attribute = (text: string) => text.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/'/g, '&#39;')

/** A page in its own frame that grows to its height. A header or footer frame measures only that part, and a header
 * frame covers the window while a menu of it that covers the screen is open. */
export function framed(html: string, title: string, part: 'header' | 'main' | 'footer') {
  // The frame is set to the window's height before each measure, so parts as tall as the screen do not keep growing it.
  const measure = part === 'main'
    ? 'Math.max(d.documentElement.scrollHeight,d.body.scrollHeight)'
    : `(function(){var k=d.querySelector('[data-we-${part}]');if(!k)return d.documentElement.scrollHeight;var m=parseFloat(getComputedStyle(k).marginBottom)||0;return Math.ceil(k.getBoundingClientRect().bottom-d.documentElement.getBoundingClientRect().top+m)})()`
  const cover = part === 'header'
    ? `var o=false;try{var w=d.defaultView;d.querySelectorAll('body *').forEach(function(e){if(o)return;var c=w.getComputedStyle(e);if(c.position==='fixed'&&c.display!=='none'&&c.visibility!=='hidden'&&!e.hasAttribute('data-we-header')){var r=e.getBoundingClientRect();if(r.height>h+20&&r.right>1&&r.left<w.innerWidth-1&&r.bottom>1&&parseFloat(c.opacity)>0.05)o=true}})}catch(e){}if(o){f.style.position='fixed';f.style.top='0';f.style.left='0';f.style.marginLeft='0';f.style.zIndex='2147483000';f.style.height=innerHeight+'px';return}f.style.position='';f.style.zIndex='';`
    : ''
  const fit = `<script>(function(f){function s(){try{f.style.position='';f.style.marginLeft='0';f.style.width=document.documentElement.clientWidth+'px';f.style.marginLeft=-f.getBoundingClientRect().left+'px';var d=f.contentDocument;if(!d||!d.body)return;f.style.height=innerHeight+'px';var h=${measure};${cover}f.style.height=h+'px'}catch(e){}}f.addEventListener('load',function(){s();setTimeout(s,800);setTimeout(s,2500);try{var d=f.contentDocument;d.addEventListener('click',function(){setTimeout(s,60);setTimeout(s,400)});d.addEventListener('keyup',function(){setTimeout(s,60)})}catch(e){}});s();addEventListener('resize',s)})(document.currentScript.previousElementSibling)</script>`
  const start = part === 'main' ? 'height:100vh' : 'height:0'
  return `<iframe title="${attribute(title)}" srcdoc="${attribute(html)}" style="display:block;width:100vw;max-width:100vw;margin-left:calc(50% - 50vw);${start};border:0" loading="eager"></iframe>${fit}`
}

const rawText = new Set(['script', 'style', 'textarea', 'template', 'title', 'noscript'])
const nested = new Set(['main', 'article', 'section', 'aside', 'header', 'footer', 'nav', 'form', 'dialog'])
const voidTags = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr'])

/** Cuts a whole page into its header (with what comes before it, such as a notice bar), its middle, and its footer
 * (with what comes after it). Each part keeps the page's head, so it looks the same, and the page's scripts, so menus
 * still open. Elements around the cut are closed and opened again. Null when the page has no header and footer of its
 * own at its top level. */
export function splitPage(html: string) {
  const bodyOpen = /<body\b[^>]*>/i.exec(html)
  const bodyClose = html.search(/<\/body\s*>/i)
  if (!bodyOpen || bodyClose < 0) return null
  const from = bodyOpen.index + bodyOpen[0].length
  const body = html.slice(from, bodyClose)
  const head = html.slice(0, from)
  const end = html.slice(bodyClose)
  type Open = { tag: string; text: string }
  const stack: Open[] = []
  const scripts: { at: number; text: string }[] = []
  let header: { start: number; end: number; around: Open[] } | null = null
  let footer: { start: number; end: number; around: Open[] } | null = null
  let opened: { tag: string; start: number; depth: number } | null = null
  const token = /<!--[\s\S]*?-->|<(script|style|textarea|template|title|noscript)\b[^>]*>[\s\S]*?<\/\1\s*>|<\/?([a-zA-Z][\w-]*)\b(?:"[^"]*"|'[^']*'|[^'">])*>/gi
  for (let found = token.exec(body); found; found = token.exec(body)) {
    const text = found[0]
    if (text.startsWith('<!--')) continue
    if (found[1]) {
      if (found[1].toLowerCase() === 'script') scripts.push({ at: found.index, text })
      continue
    }
    const tag = found[2].toLowerCase()
    if (rawText.has(tag)) continue
    if (text.startsWith('</')) {
      const at = stack.map((open) => open.tag).lastIndexOf(tag)
      if (at < 0) continue
      stack.length = at
      if (opened && stack.length === opened.depth && tag === opened.tag) {
        const part = { start: opened.start, end: found.index + text.length, around: stack.slice() }
        if (tag === 'header' && !header) header = part
        if (tag === 'footer') footer = part
        opened = null
      }
      continue
    }
    if (voidTags.has(tag) || text.endsWith('/>')) continue
    // A header or footer counts only outside the page's content, not one inside an article or a card.
    if (!opened && (tag === 'header' || tag === 'footer') && !stack.some((open) => nested.has(open.tag))) {
      if (tag === 'footer' || !header) opened = { depth: stack.length, start: found.index, tag }
    }
    stack.push({ tag, text })
  }
  if (!header || !footer || footer.start < header.end) return null
  const mark = (open: string, name: string) => open.replace(/^<(header|footer)\b/i, `<$1 data-we-${name}`)
  const closes = (around: Open[]) => around.slice().reverse().map((open) => `</${open.tag}>`).join('')
  const opens = (around: Open[]) => around.map((open) => open.text).join('')
  const others = (from: number, to: number) => scripts.filter((script) => script.at < from || script.at >= to).map((script) => script.text).join('')
  const markAt = (text: string, at: number, name: string) => {
    const open = /^<(header|footer)\b[^>]*>/i.exec(text.slice(at))
    return open ? `${text.slice(0, at)}${mark(open[0], name)}${text.slice(at + open[0].length)}` : text
  }
  // Header and footer frames are as tall as their part, even when the page stretches to the window, and a header that
  // sticks to the top of the window sits in place inside its own frame.
  const fitted = '<style>html,body{min-height:0!important;height:auto!important}[data-we-header],[data-we-footer]{position:relative!important;top:auto!important;bottom:auto!important}</style>'
  const withStyle = (text: string) => text.replace(/<\/head\s*>/i, (close) => `${fitted}${close}`)
  const headerPart = markAt(body.slice(0, header.end), header.start, 'header')
  const footerPart = markAt(body.slice(footer.start), 0, 'footer')
  return {
    footer: `${withStyle(head)}${opens(footer.around)}${footerPart}${others(footer.start, body.length)}${end}`,
    header: `${withStyle(head)}${headerPart}${closes(header.around)}${others(0, header.end)}${end}`,
    main: `${head}${opens(header.around)}${body.slice(header.end, footer.start)}${closes(footer.around)}${others(header.end, footer.start)}${end}`,
  }
}

/** The shop's address in the code; tktf.at puts the store's real address in its place before it saves. */
export const shopOrigin = 'https://tktf-shop.invalid'

/** Links to the site's own pages lead to the same pages in the shop: home to the shop's front page, the others to
 * /pages/<handle>. Addresses after ? and # stay. Scripts are left as they are, and so are photos and other addresses. */
export function shopLinks(html: string, slugs: Iterable<string>) {
  const known = new Set(slugs)
  const lead = (value: string) => {
    const path = /^[^?#]*/.exec(value)![0]
    const rest = value.slice(path.length)
    const slug = path === '/' ? 'home' : path.slice(1).replace(/\/$/, '')
    if (!known.has(slug) && path !== '/') return null
    return slug === 'home' ? `${shopOrigin}/${rest}` : `${shopOrigin}/pages/${slug.toLowerCase()}${rest}`
  }
  return html.split(/(<script\b[\s\S]*?<\/script\s*>)/i).map((part, index) => (index % 2 ? part : part.replace(/(\shref\s*=\s*)(["'])(\/(?!\/)[^"']*)\2/gi, (all, before: string, quote: string, value: string) => {
    const to = lead(value)
    return to ? `${before}${quote}${to}${quote}` : all
  }))).join('')
}
