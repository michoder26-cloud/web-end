import { officeText } from './office-words'
import type { Env, SiteRow } from './types'
import { safeWebUrl } from './webhooks'

/**
 * Brings the products of the owner's Shopify shop into this site, from the product list every open Shopify shop
 * publishes itself (/products.json). Each product keeps a button to its Shopify page, so the shop still takes the
 * order and the payment. Running it again adds what is new and refreshes prices; the owner's own wording is kept.
 */

const perCall = 50
const maxItems = 500
const signs: Record<string, string> = { AUD: 'A$', CAD: 'C$', CHF: 'CHF ', EUR: '€', GBP: '£', JPY: '¥', THB: '฿', USD: '$' }

export interface ShopProduct {
  title: string
  price: string
  comparePrice: string
  category: string
  body: string
  imageUrl: string
  linkHref: string
  variants: { name: string; price: string }[]
}

const plain = (value: unknown) =>
  String(value ?? '')
    .replace(/<\s*(br|\/p|\/li|\/h\d)\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/[ \t]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim()

/** The shop's address from whatever the owner typed: a name, a .myshopify.com address, or a full link. */
export function shopOrigin(env: Env, typed: string) {
  let value = typed.trim().toLowerCase()
  if (!value || value.length > 200) return null
  if (!/^https?:\/\//.test(value)) value = `https://${value.includes('.') ? value : `${value}.myshopify.com`}`
  const target = safeWebUrl(env, value)
  return target ? target.origin : null
}

/** Shopify's own product list as this site's products. Anything without a name, a price or an address is left out. */
export function readShopProducts(list: unknown, origin: string, sign: string): ShopProduct[] {
  if (!Array.isArray(list)) return []
  const money = (value: unknown) => (value == null || value === '' || !Number.isFinite(Number(value)) ? '' : `${sign}${String(value)}`.slice(0, 40))
  return list.flatMap((product: Record<string, any>): ShopProduct[] => {
    const variants: Record<string, any>[] = Array.isArray(product?.variants) ? product.variants : []
    const first = variants[0]
    if (typeof product?.title !== 'string' || !product.title.trim() || !first || !money(first.price)) return []
    if (typeof product.handle !== 'string' || !/^[\p{L}\p{N}][\p{L}\p{N}_-]{0,250}$/u.test(product.handle)) return []
    const source = product.images?.[0]?.src ?? product.image?.src
    const named = variants.filter((variant) => typeof variant?.title === 'string' && variant.title && variant.title !== 'Default Title' && variant.title.length <= 60)
    const names = new Set<string>()
    return [{
      title: product.title.trim().slice(0, 160),
      price: money(first.price),
      comparePrice: Number(first.compare_at_price) > Number(first.price) ? money(first.compare_at_price) : '',
      category: String(product.product_type ?? '').trim().slice(0, 60),
      body: plain(product.body_html).slice(0, 4000),
      imageUrl: typeof source === 'string' && source.startsWith('https://') && source.length <= 1000 ? source : '',
      linkHref: `${origin}/products/${encodeURIComponent(product.handle)}`,
      variants: named.length > 1
        ? named.slice(0, 30).flatMap((variant) => {
            const name = variant.title.trim()
            if (!name || names.has(name)) return []
            names.add(name)
            return [{ name, price: variant.price !== first.price ? money(variant.price) : '' }]
          })
        : [],
    }]
  })
}

/** One step of bringing the shop's products in. The editor calls it page after page until `more` is false. */
export async function pullFromShopify(env: Env, site: SiteRow, typed: string, page: number) {
  const th = officeText(site).lang === 'th'
  const origin = shopOrigin(env, typed)
  if (!origin) return { error: th ? 'ใส่ที่อยู่ร้าน Shopify เช่น my-shop.myshopify.com' : 'Enter your Shopify shop address, such as my-shop.myshopify.com.' }
  const ask = (path: string) => fetch(`${origin}${path}`, { headers: { Accept: 'application/json', 'User-Agent': 'web-end/1.0 (an owner bringing in their own shop)' }, redirect: 'manual', signal: AbortSignal.timeout(10_000) }).catch((): null => null)
  const answer = await ask(`/products.json?limit=${perCall}&page=${page}`)
  // A shop that is not open yet sends visitors to its password page.
  if (answer && answer.status >= 300 && answer.status < 400) return { error: th ? 'ร้านนี้ยังล็อกด้วยรหัสผ่านอยู่ เปิดร้านใน Shopify ก่อน (Online Store → Preferences) แล้วลองอีกครั้ง' : 'This shop is still locked with a password. Open it in Shopify first (Online Store → Preferences), then try again.' }
  const data = answer?.ok ? ((await answer.json().catch((): null => null)) as { products?: unknown } | null) : null
  if (!data || !Array.isArray(data.products)) return { error: th ? 'อ่านรายการสินค้าจากที่อยู่นี้ไม่ได้ ตรวจว่าเป็นร้าน Shopify และพิมพ์ที่อยู่ถูก' : 'No product list could be read from that address. Check that it is a Shopify shop and the address is right.' }

  // The shop's currency, for the sign in front of prices.
  const meta = (await (await ask('/meta.json'))?.json().catch((): null => null)) as { currency?: unknown } | null
  const currency = typeof meta?.currency === 'string' ? meta.currency.toUpperCase() : ''
  const sign = signs[currency] ?? (/^[A-Z]{3}$/.test(currency) ? `${currency} ` : '')
  const found = readShopProducts(data.products, origin, sign)

  const [{ results: existing }, count] = await Promise.all([
    env.DB.prepare("SELECT id, link_href AS linkHref, price, compare_price AS comparePrice FROM items WHERE site_id = ? AND collection = 'products' AND link_href LIKE ?").bind(site.id, `${origin}/products/%`).all<{ comparePrice: string; id: number; linkHref: string; price: string }>(),
    env.DB.prepare('SELECT COUNT(*) AS total FROM items WHERE site_id = ?').bind(site.id).first<{ total: number }>(),
  ])
  const have = new Map(existing.map((row) => [row.linkHref, row]))
  const fresh = found.filter((product) => !have.has(product.linkHref))
  const changed = found.filter((product) => {
    const row = have.get(product.linkHref)
    return row && (row.price !== product.price || row.comparePrice !== product.comparePrice)
  })
  const chosen = fresh.slice(0, Math.max(maxItems - (count?.total ?? 0), 0))
  const label = th ? 'ซื้อเลย' : 'Buy now'
  if (chosen.length) {
    const inserted = await env.DB.batch<{ id: number }>(
      chosen.map((product) =>
        env.DB.prepare('INSERT INTO items (site_id, collection, title, price, compare_price, category, stock, body, image_url, image_alt, link_label, link_href, sort, published) VALUES (?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, 0, 1) RETURNING id')
          .bind(site.id, 'products', product.title, product.price, product.comparePrice, product.category, product.body, product.imageUrl, product.imageUrl ? product.title.slice(0, 200) : '', label, product.linkHref),
      ),
    )
    const variants = chosen.flatMap((product, index) => product.variants.map((variant, sort) => env.DB.prepare('INSERT INTO item_variants (item_id, name, price, compare_price, stock, sort) VALUES (?, ?, ?, ?, NULL, ?)').bind(inserted[index].results[0].id, variant.name, variant.price, '', sort)))
    if (variants.length) await env.DB.batch(variants)
  }
  if (changed.length) {
    await env.DB.batch(changed.map((product) => env.DB.prepare("UPDATE items SET price = ?, compare_price = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ? AND site_id = ?").bind(product.price, product.comparePrice, have.get(product.linkHref)!.id, site.id)))
  }
  return {
    ok: true,
    added: chosen.length,
    priceUpdated: changed.length,
    alreadyHere: found.length - fresh.length - changed.length,
    noRoom: fresh.length - chosen.length,
    // Shopify sends full pages until the list ends.
    more: data.products.length === perCall && page < 10 && fresh.length === chosen.length,
    shop: origin.replace(/^https?:\/\//, ''),
  }
}
