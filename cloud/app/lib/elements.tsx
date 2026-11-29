import { createElement, type CSSProperties, type ReactNode } from 'react'
import { chosenOption, reactName, stylePairs, voids, type Element } from '../../src/html-tree'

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
      if (key) props[key] = value
    }
    if (node.tag === 'select') {
      const chosen = chosenOption(node)
      if (chosen !== undefined) props.defaultValue = chosen
    }
    if (node.raw !== undefined) {
      if (node.tag === 'textarea') return createElement('textarea', node.raw ? { ...props, defaultValue: node.raw } : props)
      return node.raw.trim() ? createElement(node.tag, { ...props, dangerouslySetInnerHTML: { __html: node.raw } }) : null
    }
    if (voids.has(node.tag) || !node.children.length) return createElement(node.tag, props)
    return createElement(node.tag, props, ...toReact(node.children))
  })
}
