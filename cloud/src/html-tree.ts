/**
 * Reads the HTML this site writes into a small tree, and knows how React spells HTML's names.
 * Two things use it: the Next.js project download (nextjs.ts) writes the tree as JSX, and the Next.js app
 * (app/) turns it into React elements. It imports nothing, so both can carry it cheaply.
 */

export type Element = { attrs: [string, string | true][]; children: (Element | string)[]; raw?: string; tag: string }

export const voids = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr'])
// The inside of an <svg>, such as a QR code, is kept exactly as written and put back unchanged.
const rawText = new Set(['script', 'style', 'svg', 'textarea'])
// HTML attribute names that React spells differently. Names with a hyphen (stroke-width) are handled by reactName.
export const renamed: Record<string, string> = { allowfullscreen: 'allowFullScreen', autocomplete: 'autoComplete', autofocus: 'autoFocus', autoplay: 'autoPlay', class: 'className', colspan: 'colSpan', crossorigin: 'crossOrigin', datetime: 'dateTime', enctype: 'encType', enterkeyhint: 'enterKeyHint', fetchpriority: 'fetchPriority', for: 'htmlFor', frameborder: 'frameBorder', hreflang: 'hrefLang', inputmode: 'inputMode', maxlength: 'maxLength', minlength: 'minLength', novalidate: 'noValidate', playsinline: 'playsInline', readonly: 'readOnly', referrerpolicy: 'referrerPolicy', rowspan: 'rowSpan', srcdoc: 'srcDoc', srcset: 'srcSet', tabindex: 'tabIndex' }
const entities: Record<string, string> = { amp: '&', apos: "'", copy: '©', euro: '€', gt: '>', hellip: '…', larr: '←', lt: '<', mdash: '—', middot: '·', nbsp: ' ', ndash: '–', quot: '"', rarr: '→', times: '×' }

export const decode = (text: string) =>
  text.replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|[a-z]{2,8});/gi, (whole, code: string) => {
    if (code[0] !== '#') return entities[code] ?? whole
    const point = code[1].toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : Number(code.slice(1))
    return point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : whole
  })

/** Reads the HTML this site writes into a tree. It is not a general HTML reader: the site's own pages are always well formed. */
export function readHtml(html: string): (Element | string)[] {
  const root: Element = { attrs: [], children: [], tag: '' }
  const open = [root]
  const tags = /<!--[\s\S]*?-->|<\/([a-zA-Z][\w:-]*)\s*>|<([a-zA-Z][\w:-]*)((?:"[^"]*"|'[^']*'|[^'">])*)>/g
  let at = 0
  const text = (until: number) => {
    if (until > at) open[open.length - 1].children.push(decode(html.slice(at, until)))
  }
  for (let match = tags.exec(html); match; match = tags.exec(html)) {
    text(match.index)
    at = tags.lastIndex
    if (match[1]) {
      const name = match[1].toLowerCase()
      const index = open.map((one) => one.tag).lastIndexOf(name)
      if (index > 0) open.length = index
      continue
    }
    if (!match[2]) continue
    const tag = /^[a-z0-9]+$/i.test(match[2]) ? match[2].toLowerCase() : match[2]
    const attrs: [string, string | true][] = []
    for (const one of match[3].matchAll(/([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g)) {
      const value = one[2] ?? one[3] ?? one[4]
      attrs.push([one[1], value === undefined ? true : decode(value)])
    }
    const element: Element = { attrs, children: [], tag }
    open[open.length - 1].children.push(element)
    if (voids.has(tag) || match[3].trimEnd().endsWith('/')) continue
    if (rawText.has(tag)) {
      const end = html.toLowerCase().indexOf(`</${tag}`, at)
      const stop = end === -1 ? html.length : end
      element.raw = tag === 'textarea' ? decode(html.slice(at, stop)) : html.slice(at, stop)
      const close = html.indexOf('>', stop)
      at = tags.lastIndex = close === -1 ? html.length : close + 1
      continue
    }
    open.push(element)
  }
  text(html.length)
  return root.children
}

export const get = (element: Element, name: string) => {
  const value = element.attrs.find(([key]) => key.toLowerCase() === name)?.[1]
  return typeof value === 'string' ? value : undefined
}

export const camel = (name: string) => name.replace(/[-:]([a-z])/g, (_, letter: string) => letter.toUpperCase())

/** An attribute's name as React wants it, or null for one React must not get (an event handler written as text). */
export function reactName(element: Element, name: string) {
  const lower = name.toLowerCase()
  if (lower.startsWith('on')) return null
  const type = (get(element, 'type') ?? 'text').toLowerCase()
  // A box the visitor types in starts with its value and stays theirs to change.
  if (element.tag === 'input' && lower === 'value' && !['button', 'checkbox', 'hidden', 'image', 'radio', 'reset', 'submit'].includes(type)) return 'defaultValue'
  if (element.tag === 'input' && lower === 'checked') return 'defaultChecked'
  // A select shows its chosen option through defaultValue.
  if (element.tag === 'option' && lower === 'selected') return null
  return renamed[lower] ?? ((name.includes('-') && !/^(data|aria)-/.test(lower)) || name.includes(':') ? camel(name) : name)
}

/** The declarations of a style attribute, named as React wants them. Custom properties (--accent) keep their names. */
export function stylePairs(css: string): [string, string][] {
  const pairs: [string, string][] = []
  // Split on the semicolons between declarations, not the ones inside url(...) or quotes.
  for (const part of css.match(/(?:[^;"'(]|"[^"]*"|'[^']*'|\([^)]*\))+/g) ?? []) {
    const colon = part.indexOf(':')
    if (colon === -1) continue
    const name = part.slice(0, colon).trim()
    const value = part.slice(colon + 1).trim()
    if (!name || !value) continue
    // React writes vendor prefixes with a capital (WebkitLineClamp), except -ms-.
    const key = name.startsWith('--') ? name : name.startsWith('-ms-') ? camel(name.slice(1)) : name.startsWith('-') ? camel(name.slice(1)).replace(/^[a-z]/, (letter) => letter.toUpperCase()) : camel(name)
    pairs.push([key, value])
  }
  return pairs
}

/** The option a select starts on, if one is marked. */
export const chosenOption = (select: Element) => {
  const chosen = select.children.find((child): child is Element => typeof child !== 'string' && child.tag === 'option' && child.attrs.some(([name]) => name.toLowerCase() === 'selected'))
  // An option without a value attribute has its words as its value.
  const words = (node: Element): string => node.children.map((child) => (typeof child === 'string' ? child : words(child))).join('')
  return chosen ? (get(chosen, 'value') ?? words(chosen).trim()) : undefined
}

/**
 * A page's <body> as a list of tags and words, with the differences that mean nothing taken out: attribute order,
 * selected="" against selected, <input/> against <input>, &#39; against &#x27;, and the empty comments React puts between words.
 * Two pages with the same outline show the same thing. Tests use it to compare React's drawing with the site's own.
 */
export function outline(html: string) {
  const main = /<body[^>]*>([\s\S]*)<\/body>/.exec(html)?.[1] ?? /<main>([\s\S]*)<\/main>/.exec(html)?.[1] ?? ''
  const parts: string[] = []
  let words = ''
  for (const match of main.replace(/<!--[\s\S]*?-->/g, '').replace(/<script(?![^>]*application\/ld\+json)[^>]*>[\s\S]*?<\/script>/g, '').matchAll(/<(\/?)([a-zA-Z][\w:-]*)((?:"[^"]*"|'[^']*'|[^'">])*)>|([^<]+)/g)) {
    if (match[4] !== undefined) {
      words += match[4]
      continue
    }
    if (words.trim()) parts.push(decode(words))
    words = ''
    if (match[1]) {
      parts.push(`</${match[2].toLowerCase()}>`)
      continue
    }
    const attrs = [...match[3].matchAll(/([^\s"'<>/=]+)(?:="([^"]*)")?/g)].map((one) => `${one[1].toLowerCase()}=${decode(one[2] ?? '')}`).sort()
    parts.push(`<${match[2].toLowerCase()} ${attrs.join(' ')}>`)
    // A tag with nothing inside it is the same whether it was written <span></span> or <span/>.
    if (match[3].trimEnd().endsWith('/') && !voids.has(match[2].toLowerCase())) parts.push(`</${match[2].toLowerCase()}>`)
  }
  if (words.trim()) parts.push(decode(words))
  return parts
}
