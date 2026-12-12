// "Mix websites": a part dragged from one free (copy) page into another keeps its look. The editor (public/mix.js)
// sends only the part's HTML and the name of the page it came from. The look is taken here, from that page's own stored
// CSS, which was cleaned when the page was brought in, so nothing a browser sends is ever written into a style sheet.
//
// The rules the part uses are kept (css.ts keepUsed), and every one is tied to a class only this part has, "wemx-<id>":
//   .card:hover a      ->  .wemx-ab12cd34 .card:hover a, .card.wemx-ab12cd34:hover a
//   :root { --ink: … } ->  .wemx-ab12cd34 { --ink: … }
//   body { font: … }   ->  .wemx-ab12cd34 { font: … }      (only what a part inherits: words, colours, variables)
//   .dark .card        ->  as ".card", when "dark" was a class of the old page's <html> or <body>
// So the part looks as it did, and the page it lands on is not restyled by the other page's rules.
//
// On the page, a part's look sits at the end of the page's CSS between two marks, /*mx:<id>*/ … /*:mx*/. The page's own
// CSS is never read apart and written again for this: a look is added or cut out as text.
import { dropUnusedFaces, keepUsed, parseCss, ruleText, splitSelectors, unescapeIdent, writeCss } from './css'
import type { CssNode, Used } from './css'

export const mixClass = (id: string) => `wemx-${id}`
export const mixId = /^[a-z0-9]{8}$/
/** The most CSS one part may bring along. */
export const maxMixCss = 400_000
/** The most CSS of removed parts that is kept in case one comes back (undo). */
export const maxMixGone = 300_000

type Attrs = Record<string, string> | undefined
type Source = { bodyAttrs?: Attrs; css?: string; htmlAttrs?: Attrs }
/** One element the part was inside of on its old page: a rule may ask for it (".features .card", "main h3"). */
export type Around = { classes?: string[]; id?: string; tag: string }
/** What the browser says of the part's old place: the elements around it, and how its rem compares to the new page's. */
export type Place = { around?: Around[]; rem?: number }

const decode = (value: string) => value.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
const classesOf = (attrs: Attrs) => String(attrs?.class ?? '').split(/\s+/).filter(Boolean)

/** The classes and ids in a piece of HTML, with those of the page's <html> and <body> it lived in. */
export function usedBy(html: string, attrs: Attrs[] = []): Used {
  const used: Used = { attributes: new Set(), classes: new Set(), ids: new Set() }
  const lists = [...html.matchAll(/\sclass\s*=\s*(?:"([^"]*)"|'([^']*)')/g)].map((match) => decode(match[1] ?? match[2] ?? ''))
  for (const list of [...lists, ...attrs.map((one) => String(one?.class ?? ''))]) for (const name of list.split(/\s+/)) if (name) used.classes.add(name)
  for (const match of html.matchAll(/\sid\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) used.ids.add(decode(match[1] ?? match[2] ?? ''))
  for (const one of attrs) if (one?.id) used.ids.add(one.id)
  return used
}

// How far an escape reaches: "\:" is two characters, "\32 " (a hex code and the space that ends it) up to eight.
const escapeEnd = (text: string, at: number) => {
  const hex = /^[0-9a-fA-F]{1,6}\s?/.exec(text.slice(at + 1, at + 8))
  return at + (hex ? hex[0].length : 1)
}

// Calls `see` for every character outside brackets, strings and escapes; returns where it first says true.
function outside(text: string, see: (char: string, index: number) => boolean) {
  let depth = 0
  for (let index = 0; index < text.length; index++) {
    const char = text[index]
    if (char === '\\') { index = escapeEnd(text, index); continue }
    if (char === '"' || char === "'") {
      const close = text.indexOf(char, index + 1)
      index = close < 0 ? text.length : close
      continue
    }
    if (char === '(' || char === '[') depth++
    else if (char === ')' || char === ']') depth = Math.max(0, depth - 1)
    else if (!depth && see(char, index)) return index
  }
  return text.length
}

// Where the first compound of a selector ends: at the first space or combinator outside brackets.
const firstCompound = (selector: string) => outside(selector, (char) => /[\s>+~]/.test(char))

/** The <html> and <body> a part lived in: what a selector may ask of them, and what they answer. */
export type Page = { around?: Around[]; attrs: Record<string, string>; classes: Set<string>; ids: Set<string> }

export function pageOf(source: Source, around: Around[] = []): Page {
  const attrs: Record<string, string> = {}
  for (const one of [source.htmlAttrs, source.bodyAttrs]) for (const [name, value] of Object.entries(one ?? {})) if (name !== 'class' && name !== 'id') attrs[name.toLowerCase()] = String(value)
  return {
    around,
    attrs,
    classes: new Set([...classesOf(source.htmlAttrs), ...classesOf(source.bodyAttrs)]),
    ids: new Set([source.htmlAttrs?.id, source.bodyAttrs?.id].filter((one): one is string => Boolean(one))),
  }
}

const noPage: Page = { attrs: {}, classes: new Set(), ids: new Set() }
const simple = String.raw`(?:\\[0-9a-fA-F]{1,6}\s?|\\[^\n0-9a-fA-F]|[\w-]|[^\x00-\x7F])+`
const classAt = new RegExp(`^\\.(${simple})`)
const idAt = new RegExp(`^#(${simple})`)
const attrAt = /^\[\s*([\w-]+)\s*(?:([~|^$*]?=)\s*(?:"([^"]*)"|'([^']*)'|([^\]\s]*))\s*(?:[is]\s*)?)?\]/
const drawnAt = /^::|^:(before|after|first-line|first-letter|selection|placeholder|marker|backdrop)(?![\w-])/i
const notAt = /^:not\(([^()]*)\)/i
const stateAt = /^:[\w-]+(\([^()]*(?:\([^()]*\)[^()]*)*\))?/

const attrHolds = (value: string | undefined, operator: string | undefined, wanted: string) => {
  if (value === undefined) return false
  if (!operator) return true
  if (operator === '=') return value === wanted
  if (operator === '~=') return value.split(/\s+/).includes(wanted)
  if (operator === '^=') return Boolean(wanted) && value.startsWith(wanted)
  if (operator === '$=') return Boolean(wanted) && value.endsWith(wanted)
  if (operator === '|=') return value === wanted || value.startsWith(`${wanted}-`)
  return Boolean(wanted) && value.includes(wanted)
}

// One compound ("html.dark", ".dark", "body[data-theme=dark]:not(.light)") read against the page.
//   'no'      it is not about <html> or <body>: an ordinary element
//   'true'    it is the page, and the page is like that
//   'false'   it is the page, and the page is not like that: the rule never applied
//   'pseudo'  a drawn piece of the page (body::before), which a part never is
function readPage(compound: string, page: Page): { is: 'no' | 'true' | 'false' | 'pseudo'; root: boolean } {
  let rest = compound
  const tag = /^(html|body|:root)(?![\w-])/i.exec(rest)
  const root = Boolean(tag) && tag![1].toLowerCase() !== 'body'
  if (tag) rest = rest.slice(tag[0].length)
  // Without the tag, it is the page only when it names something the page has.
  let known = Boolean(tag)
  let holds = true
  const answer = (has: boolean) => {
    if (has) known = true
    else if (tag) holds = false
    return has || Boolean(tag)
  }
  while (rest) {
    let match: RegExpExecArray | null
    if ((match = classAt.exec(rest))) {
      if (!answer(page.classes.has(unescapeIdent(match[1])))) return { is: 'no', root }
    } else if ((match = idAt.exec(rest))) {
      if (!answer(page.ids.has(unescapeIdent(match[1])))) return { is: 'no', root }
    } else if ((match = attrAt.exec(rest))) {
      const name = match[1].toLowerCase()
      const value = name === 'class' ? (page.classes.size ? [...page.classes].join(' ') : undefined) : page.attrs[name]
      if (!answer(attrHolds(value, match[2], match[3] ?? match[4] ?? match[5] ?? ''))) return { is: 'no', root }
    } else if (drawnAt.test(rest)) {
      return { is: known ? 'pseudo' : 'no', root }
    } else if ((match = notAt.exec(rest))) {
      // ":not(.dark)" on the page: true when the page is not that.
      if (!known) return { is: 'no', root }
      if (splitSelectors(match[1]).some((one) => readPage(/^[.#[]/.test(one) ? `html${one}` : one, page).is === 'true')) holds = false
    } else if ((match = stateAt.exec(rest))) {
      if (!known) return { is: 'no', root }
      // A state the page is in only now and then (:hover, :has(dialog[open])) is not on: the rule would hold for ever.
      if (/^:(has|hover|focus|focus-within|focus-visible|active|target|fullscreen)\b/i.test(match[0])) holds = false
      // Any other (:where(…), :lang(…)) is taken as given.
    } else break
    rest = rest.slice(match[0].length)
  }
  return { is: known ? (holds ? 'true' : 'false') : 'no', root }
}

export type Scoped = { page: boolean; root: boolean; selector: string }

/**
 * One selector, tied to the part. `page` is true when it styled the whole page (html, body, :root, or a class the page
 * itself carries) and nothing else; `root` when that was <html>. Null when the rule can't apply to a part at all.
 */
export function scopeSelector(selector: string, scope: string, page: Page = noPage): Scoped | null {
  // ".x:where(.dark, .dark *)" (Tailwind's dark mode): a question about the page, answered here once.
  let never = false
  let rest = selector.trim().replace(/:(?:where|is)\(([^()]*)\)/gi, (all, inner: string) => {
    const asked = splitSelectors(inner).map((one) => /^(\S+?)(?:\s+\*)?$/.exec(one.trim())?.[1]).map((one) => (one ? readPage(one, page).is : 'no'))
    if (asked.some((one) => one === 'true')) return ''
    if (asked.length && asked.every((one) => one === 'false')) never = true
    return all
  })
  if (never) return null
  if (!rest) return { page: true, root: false, selector: scope }
  let wasPage = false
  let root = false
  let child = false
  // html.dark body .card  ->  .card (the part was inside that page, so what the page turned on stays on).
  for (;;) {
    const end = firstCompound(rest)
    const read = readPage(rest.slice(0, end), page)
    if (read.is === 'no') break
    if (read.is !== 'true') return null
    wasPage = true
    root = root || read.root
    const next = rest.slice(end).trimStart()
    if (/^[+~]/.test(next)) return null
    child = next.startsWith('>')
    rest = next.replace(/^>\s*/, '')
    if (!rest) return child ? null : { page: true, root, selector: scope }
  }
  if (!rest || /^[>+~]/.test(rest)) return null
  // ".features .card", "main h3": what the rule asks for around the part was around it on its old page. The rule is
  // kept as it is too, in case the part has such an element inside.
  let outer = ''
  for (let tries = 0; tries < 12 && page.around?.length; tries++) {
    const end = firstCompound(rest)
    const next = rest.slice(end).trimStart()
    if (!next || /^[+~]/.test(next) || !wasAround(rest.slice(0, end), page.around)) break
    if (!outer) outer = rest
    rest = next.replace(/^>\s*/, '')
    if (!rest) break
  }
  if (outer) {
    const kept = tied(outer, scope, false)
    const freed = rest ? tied(rest, scope, false) : ''
    return { page: false, root: false, selector: [freed, kept].filter(Boolean).join(',') }
  }
  return { page: false, root: false, selector: tied(rest, scope, wasPage && child) }
}

// A compound of only a tag, classes and an id ("section.features") that one of the elements around the part answers.
function wasAround(compound: string, around: Around[]) {
  const found = /^([a-zA-Z][\w-]*|\*)?((?:[.#](?:\\.|[\w-]|[^\x00-\x7F])+)*)$/.exec(compound)
  if (!found || (!found[1] && !found[2])) return false
  const tag = found[1] && found[1] !== '*' ? found[1].toLowerCase() : ''
  const names = [...found[2].matchAll(/([.#])((?:\\.|[\w-]|[^\x00-\x7F])+)/g)].map((one) => ({ id: one[1] === '#', name: unescapeIdent(one[2]) }))
  return around.some((one) => (!tag || one.tag === tag) && names.every((name) => (name.id ? one.id === name.name : Boolean(one.classes?.includes(name.name)))))
}

// "a b" tied to the part: inside it, or its own outer element.
function tied(rest: string, scope: string, childOnly: boolean) {
  const end = firstCompound(rest)
  let first = rest.slice(0, end)
  const tail = rest.slice(end)
  const inside = childOnly ? `${scope} > ${rest}` : `${scope} ${rest}`
  // A rule for what comes after the part's outer element ("a + b", "a ~ b") must not reach the next part of the new page.
  if (/^\s*[+~]/.test(tail)) return inside
  // The part's own outer element: the class goes before the first pseudo (.card:hover -> .card.wemx:hover).
  if (first.startsWith('*')) first = first.slice(1)
  const pseudo = outside(first, (char) => char === ':')
  const own = `${first.slice(0, pseudo)}${scope}${first.slice(pseudo)}`
  return `${inside},${own}${tail}`
}

// What a part takes from the page around it: its words' look, its colours and the page's variables. Never the page's size or layout.
const inherited = /^(--[\w-]+|color|background|background-color|background-image|font|font-[\w-]+|line-height|letter-spacing|word-spacing|text-align|text-transform|text-rendering|text-size-adjust|-webkit-text-size-adjust|-webkit-font-smoothing|-moz-osx-font-smoothing|direction|tab-size|accent-color|color-scheme)$/i

function declarations(body: string) {
  const out: string[] = []
  let depth = 0
  let start = 0
  for (let index = 0; index < body.length; index++) {
    const char = body[index]
    if (char === '\\') { index++; continue }
    if (char === '"' || char === "'") {
      const close = body.indexOf(char, index + 1)
      index = close < 0 ? body.length : close
      continue
    }
    if (char === '(' || char === '[' || char === '{') depth++
    else if (char === ')' || char === ']' || char === '}') depth = Math.max(0, depth - 1)
    else if (char === ';' && !depth) { out.push(body.slice(start, index)); start = index + 1 }
  }
  out.push(body.slice(start))
  return out.map((one) => one.trim()).filter(Boolean)
}

// A size on <html> is what "rem" counts in; the new page has its own, so the part's rem sizes follow that one.
const pageBody = (body: string, root: boolean) =>
  declarations(body)
    .filter((one) => {
      const name = one.slice(0, Math.max(0, one.indexOf(':'))).trim()
      return !one.includes('{') && inherited.test(name) && !(root && /^font(-size)?$/i.test(name))
    })
    // What the page said for everything is a start for the part, not a must: its own rules come after and win.
    .map((one) => one.replace(/\s*!important\s*$/i, ''))
    .join(';')

const isLayer = (text: string) => /^@layer\b/i.test(text)
const layerNames = (prelude: string) => prelude.replace(/^@layer\s*/i, '').replace(/;$/, '').split(',').map((one) => one.trim()).filter(Boolean)

// Layers put aside: a rule in a layer loses to every rule outside one, so a layered part would lose to the new page's
// plain rules. The rules are written without layers, in the order the layers gave them (later layers win, plain rules last).
function flatten(nodes: CssNode[]): CssNode[] {
  const order: string[] = []
  const buckets = new Map<string, CssNode[]>()
  const plain: CssNode[] = []
  const bucket = (name: string) => {
    if (!buckets.has(name)) { buckets.set(name, []); order.push(name) }
    return buckets.get(name)!
  }
  const inLayers = (list: CssNode[]): CssNode[] =>
    list.flatMap((node): CssNode[] => {
      if (node.kind === 'raw') return isLayer(node.text) ? [] : [node]
      if (node.kind === 'rule') return [node]
      if (isLayer(node.prelude)) return inLayers(node.children)
      return [{ ...node, children: inLayers(node.children) }]
    })
  for (const node of nodes) {
    if (node.kind === 'raw' && isLayer(node.text)) for (const name of layerNames(node.text)) bucket(name.split('.')[0])
    else if (node.kind === 'block' && isLayer(node.prelude)) bucket(layerNames(node.prelude)[0]?.split('.')[0] ?? '').push(...inLayers(node.children))
    else if (node.kind === 'block') plain.push({ ...node, children: inLayers(node.children) })
    else plain.push(node)
  }
  return [...order.flatMap((name) => buckets.get(name)!), ...plain]
}

function scopeNodes(nodes: CssNode[], scope: string, page: Page): CssNode[] {
  const out: CssNode[] = []
  for (const node of nodes) {
    if (node.kind === 'block') {
      const children = scopeNodes(node.children, scope, page)
      if (children.length) out.push({ ...node, children })
    } else if (node.kind === 'raw') {
      // @font-face and @keyframes come along whole; anything else between the rules is left behind (@property would
      // change how a variable works on the whole new page).
      if (/^@(font-face|(-webkit-)?keyframes|counter-style|font-feature-values)\b/i.test(node.text)) out.push(node)
    } else {
      const own: string[] = []
      let pageRule = false
      let root = false
      for (const one of splitSelectors(node.selector)) {
        const scoped = scopeSelector(one, scope, page)
        if (!scoped) continue
        if (scoped.page) { pageRule = true; root = root || scoped.root } else own.push(scoped.selector)
      }
      if (own.length) out.push({ ...node, selector: own.join(',') })
      const body = pageRule ? pageBody(node.body, root) : ''
      if (body) out.push({ kind: 'rule', selector: scope, body })
    }
  }
  return out
}

const keyframes = /^@((?:-webkit-)?keyframes)\s+(["']?)([^\s{"']+)\2/i
// Words an animation may hold that are not its name. An animation called one of these is only renamed where it is asked for by name alone.
const animationWords = /^(none|initial|inherit|unset|revert|normal|reverse|alternate|alternate-reverse|infinite|forwards|backwards|both|running|paused|linear|ease|ease-in|ease-out|ease-in-out|step-start|step-end)$/i

// Animations are found by name over the whole page, so a part's "fadeIn" would replace the new page's own "fadeIn".
// Each gets a name of its own, and the part's rules ask for it by that name, also through a variable
// (--animate-spin: spin 1s linear infinite).
function renameKeyframes(nodes: CssNode[], id: string): CssNode[] {
  const names = new Map<string, string>()
  const collect = (list: CssNode[]) => {
    for (const node of list) {
      if (node.kind === 'block') collect(node.children)
      else if (node.kind === 'raw') {
        const name = keyframes.exec(node.text)?.[3]
        if (name) names.set(name, `${name}-wemx${id}`)
      }
    }
  }
  collect(nodes)
  if (!names.size) return nodes
  // In one animation ("spin 1s linear infinite"), the first word that is an animation's name is the name.
  const inOne = (segment: string, nameOnly: boolean) => {
    let done = false
    return segment.replace(/(^|[\s,("'])([^\s,()"';!]+)(?=$|[\s,)"';!])/g, (all, before: string, token: string) => {
      if (done || !names.has(token) || (!nameOnly && animationWords.test(token))) return all
      done = true
      return `${before}${names.get(token)}`
    })
  }
  const inValue = (value: string, nameOnly: boolean) => value.split(',').map((one) => inOne(one, nameOnly)).join(',')
  const inBody = (body: string) =>
    declarations(body)
      .map((one) => {
        const colon = one.indexOf(':')
        if (colon < 0 || one.includes('{')) return one
        const name = one.slice(0, colon).trim().toLowerCase()
        if (name === 'animation-name') return `${one.slice(0, colon + 1)}${inValue(one.slice(colon + 1), true)}`
        if (name === 'animation' || name === '-webkit-animation' || name.startsWith('--')) return `${one.slice(0, colon + 1)}${inValue(one.slice(colon + 1), false)}`
        return one
      })
      .join(';')
  const walk = (list: CssNode[]): CssNode[] =>
    list.map((node): CssNode => {
      if (node.kind === 'block') return { ...node, children: walk(node.children) }
      if (node.kind === 'rule') return { ...node, body: inBody(node.body) }
      const found = keyframes.exec(node.text)
      return found && names.has(found[3]) ? { ...node, text: node.text.replace(keyframes, `@$1 ${names.get(found[3])}`) } : node
    })
  return walk(nodes)
}

// The old page counted "rem" from its own size of <html> (62.5% is common). On the new page a rem is another length,
// so the part's rem sizes are written over to mean what they meant.
function scaleRem(nodes: CssNode[], by: number): CssNode[] {
  const inText = (text: string) => text.replace(/(^|[\s:,(+\-*/])(\d*\.?\d+)rem\b/gi, (_, before: string, size: string) => `${before}${Number((Number(size) * by).toFixed(4))}rem`)
  return nodes.map((node): CssNode => (node.kind === 'block' ? { ...node, children: scaleRem(node.children, by) } : node.kind === 'rule' ? { ...node, body: inText(node.body) } : keyframes.test(node.text) ? { ...node, text: inText(node.text) } : node))
}

/** The CSS a part needs on its new page: the rules of its old page that it uses, tied to its own class. */
export function mixCss(source: Source, partHtml: string, id: string, place: Place = {}) {
  if (!mixId.test(id)) throw new Error('bad mix id')
  const around = (place.around ?? []).slice(0, 40)
  const used = usedBy(partHtml, [source.htmlAttrs, source.bodyAttrs])
  for (const one of around) {
    for (const name of one.classes ?? []) used.classes.add(name)
    if (one.id) used.ids.add(one.id)
  }
  const kept = flatten(keepUsed(parseCss(String(source.css ?? '')), used))
  const scoped = scopeNodes(kept, `.${mixClass(id)}`, pageOf(source, around))
  const faces = dropUnusedFaces(scoped, `${ruleText(scoped)} ${partHtml.match(/font-family:[^;"]+/gi)?.join(' ') ?? ''}`)
  const named = renameKeyframes(faces, id)
  const rem = Number(place.rem)
  return writeCss(rem > 0.2 && rem < 5 && Math.abs(rem - 1) > 0.01 ? scaleRem(named, rem) : named)
}

// ---- A part's look on its page: added and cut out as text ---------------------------------------------------------

// A look never holds a mark of its own (markMix), so one that seems to is not a look: nothing is cut from there.
const marked = /\/\*mx:([a-z0-9]{8})\*\/((?:(?!\/\*)[\s\S])*?)\/\*:mx\*\//g

/** A part's look, ready to be put at the end of a page's CSS. */
export const markMix = (id: string, css: string) => `/*mx:${id}*/${css.replace(/\/\*/g, '/\\*').replace(/\*\//g, '*\\/')}/*:mx*/`

export const hasMix = (css: string, id: string) => css.includes(`/*mx:${id}*/`)

/** The ids of the mixed-in parts a page's HTML still has. */
export function mixedIn(html: string) {
  const ids = new Set<string>()
  for (const match of html.matchAll(/wemx-([a-z0-9]{8})(?![\w-])/g)) ids.add(match[1])
  return ids
}

/**
 * The page's CSS for the HTML that is being saved. The look of a mixed-in part that is no longer on the page is cut out
 * and put aside (`gone`); one that is back on the page (undo) is put in again. Nothing else in the CSS is touched.
 */
export function settleMix(css: string, html: string, gone: Record<string, string> = {}): { css: string; gone: Record<string, string> } {
  const onPage = mixedIn(html)
  const aside: Record<string, string> = { ...gone }
  const there = new Set<string>()
  let next = css.replace(marked, (all, id: string, look: string) => {
    if (onPage.has(id)) { there.add(id); return all }
    // Deleting first moves it to the newest end, so the oldest are the first to go when there is too much.
    delete aside[id]
    aside[id] = look
    return ''
  })
  for (const id of onPage) {
    if (there.has(id) || aside[id] === undefined) continue
    next += markMix(id, aside[id])
    delete aside[id]
  }
  const ids = Object.keys(aside)
  let size = ids.reduce((sum, id) => sum + aside[id].length, 0)
  for (const id of ids) {
    if (size <= maxMixGone) break
    size -= aside[id].length
    delete aside[id]
  }
  return { css: next, gone: aside }
}
