/**
 * The shapes the React sections get from the Worker. They match src/types.ts, src/data.ts and src/render.ts, written
 * out here because the Next.js app is type-checked for the browser and the site's own code for Cloudflare Workers.
 * The smoke tests and tests/react-parity.mjs check that both sides agree in practice.
 */

export type Block = Record<string, any> & { type: string }
export type Customer = { email: string; id: number; name: string; role?: string }
export type Variant = { compare_price: string; id: number; name: string; price: string; stock: null | number }
export type Item = { body: string; category: string; collection: string; compare_price: string; id: number; image_alt: string; image_url: string; link_href: string; link_label: string; price: string; stock: null | number; title: string; variants?: Variant[] }

export type DataField = { label: string; name: string; options?: string[]; readOnly?: boolean; required?: boolean; setOnce?: boolean; staffOnly?: boolean; type: string; default?: boolean | number | string }
export type DataTable = { fields: DataField[]; label: string; name: string; read_access: string; write_access: string }
export type DataRow = { customer_id: null | number; data: string; id: number }
export type PageRecords = {
  capped?: boolean
  knownTotal?: number
  labels: Map<string, string>
  left: Map<number, number>
  options: Map<string, { full: boolean; id: number; label: string }[]>
  rows: DataRow[]
  scope: unknown
  table: DataTable
}
export type Actor = { admin: boolean; customer: Customer | null }
export type TableState = { dir: string; filters: Record<string, string>; page: number; q: string; sort: string }

/** What a section knows about the request: the visitor, the cart, what they searched for and what they just sent. */
export type Context = {
  blockIndex: number
  cart: boolean
  customer: Customer | null
  error?: string
  items: Map<string, Item[]>
  language?: string
  pageSlug: string
  query?: URLSearchParams
  records?: Map<number, PageRecords>
  sent?: string
  style?: string
}

/** The site's rules, handed over with the page so they stay in one place (see sectionTools in src/render.ts). */
export type Tools = {
  canChange: (table: DataTable, actor: Actor, row: DataRow) => boolean
  canCreate: (table: DataTable, actor: Actor) => boolean
  filterFields: (block: Block, columns: DataField[], visible: DataField[]) => DataField[]
  isAvailable: (item: Item) => boolean
  isSafeHref: (value: unknown) => value is string
  pageSizeOf: (block: Block) => number
  parsePrice: (text: string) => unknown
  readState: (block: Block, index: number, query: URLSearchParams, columns: DataField[], filters: DataField[]) => TableState
  showRecord: (table: DataTable, row: DataRow, actor: Actor) => Record<string, unknown>
  tableColumns: (table: DataTable, block: Block, actor: Actor) => DataField[]
  viewRows: (rows: { data: Record<string, unknown>; id: number }[], columns: DataField[], filters: DataField[], state: TableState, size: number, text: (field: DataField, value: unknown) => string, language?: string, knownTotal?: number) => { page: number; pages: number; rows: { data: Record<string, unknown>; id: number }[]; total: number }
  visibleFields: (table: DataTable, actor: Actor) => DataField[]
  words: (language?: string) => Record<string, string>
}

/** What the header and footer show, worked out by the Worker (see PageFrame in src/render.ts). */
export type PageFrame = {
  accounts: boolean
  address?: string
  cart: boolean
  cartCount: number
  customer: boolean
  email?: string
  footerText?: string
  headerButton: null | { href: string; label: string }
  languages: { code: string; href: string; name: string }[]
  links: { href: string; label: string }[]
  name: string
  phone?: string
  productsHref: string
  quiet: boolean
  repository: string
  tagline?: string
  words: { account: string; cart: string; home: string; logIn: string; products: string }
}
