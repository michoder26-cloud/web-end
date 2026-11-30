import { createElement, type CSSProperties, type ReactNode } from 'react'
import { chosenOption, reactName, stylePairs, voids, type Element } from '../../src/html-tree'

// Attributes React treats as yes-or-no: written alone, they mean yes. Any other attribute written alone is empty text.
const yesOrNo = new Set(['allowFullScreen', 'async', 'autoFocus', 'autoPlay', 'checked', 'controls', 'default', 'defaultChecked', 'defer', 'disabled', 'formNoValidate', 'hidden', 'inert', 'itemScope', 'loop', 'multiple', 'muted', 'noModule', 'noValidate', 'open', 'playsInline', 'readOnly', 'required', 'reversed', 'selected'])

/** Turns the tree of a page into React elements, so React and not a string of HTML draws the page. */
export function toReact(nodes: (Element | string)[]): ReactNode[] {
  return nodes.map((node, index) => {
    if (typeof node === 'string') {
      // Line breaks between tags are how the HTML was laid out, not words. React would also warn about them inside tables and lists.
      return node.trim() || !node.includes('\n') ? node : null
    }
    const props: Record<string, unknown> = { key: index }
    for (const [name, value] of node.attrs) {
      if (name.toLowerCase() === 'style') {
        if (typeof value === 'string' && value.trim()) props.style = Object.fromEntries(stylePairs(value)) as CSSProperties
        continue
      }
      const key = reactName(node, name)
      // An attribute written alone (sandbox, data-backup-download) is an empty text, except for the ones React knows as yes-or-no.
      // React would leave sandbox out otherwise, and a frame without it may run its content with the page's rights.
      if (key) props[key] = value === true && !yesOrNo.has(key) ? '' : value
    }
    if (node.tag === 'select') {
      const chosen = chosenOption(node)
      if (chosen !== undefined) props.defaultValue = chosen
    }
    if (node.raw !== undefined) {
      if (node.tag === 'textarea') return createElement('textarea', node.raw ? { ...props, defaultValue: node.raw } : props)
      // An empty one, such as <script src="..."></script> or <svg/>, is still drawn: only its inside is empty.
      return node.raw.trim() ? createElement(node.tag, { ...props, dangerouslySetInnerHTML: { __html: node.raw } }) : createElement(node.tag, props)
    }
    if (voids.has(node.tag) || !node.children.length) return createElement(node.tag, props)
    return createElement(node.tag, props, ...toReact(node.children))
  })
}
