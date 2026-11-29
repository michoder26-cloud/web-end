import { AsyncLocalStorage } from 'node:async_hooks'
import type { PageFrame } from './render'

/**
 * The header and footer of the page being answered, as renderLayout worked them out. viaReact (react-page.ts) runs a
 * shop, account or newsletter handler inside it, then React draws that page's header and footer from it.
 * It has a file of its own so render.ts can use it without importing react-page.ts, which imports render.ts.
 */
export const frameStore = new AsyncLocalStorage<{ frame?: PageFrame }>()
