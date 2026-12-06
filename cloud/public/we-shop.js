/* web-end shop link. A page an AI or a designer wrote often shows a shop that is only drawn: its price is typed in,
 * and its buy, cart and sign-up buttons do nothing real. This script connects them, with no change to the page:
 * - buy buttons put the product in the real cart (the owner's Shopify shop, or this site's own shop),
 * - prices show the shop's price now (also "2 for …" and totals the page works out itself),
 * - the cart and checkout buttons open the real cart and checkout,
 * - a sign-up form with an email field saves the email for real,
 * - a sold-out product cannot be put in the cart,
 * - a row of product cards with "coming soon" stand-ins (or marked data-shop-list) shows all the shop's products.
 * It finds these by their words and matches each button to a product by the words around it. The page can also say
 * it outright: data-shop-buy, data-shop-price ("handle" or "handle:variant id", or a product id here), data-shop-cart,
 * data-shop-checkout, data-shop-count, data-shop-signup, data-shop-qty, and data-shop-off on anything to leave alone.
 * The page's own handlers for these buttons are not run, so its "not connected yet" messages never show. */
(function () {
  'use strict'
  if (window.__weShop) return
  window.__weShop = true
  var d = document
  var me = (d.currentScript && d.currentScript.src) || ''
  var config = {}
  try { config = JSON.parse((d.getElementById('we-shop-config') || {}).textContent || '{}') || {} } catch (e) { config = {} }

  var lang = String(d.documentElement.lang || 'en').slice(0, 2).toLowerCase()
  var words = {
    en: { added: 'Added to cart', view: 'View cart', sold: 'Sold out', soldNow: 'Sorry, this is sold out right now.', sending: 'Sending…', signed: 'Thank you, you are signed up.', confirm: 'Thank you. Please confirm with the link we just emailed you.', failed: 'That did not work. Please try again.', email: 'Please enter your email address.' },
    de: { added: 'In den Warenkorb gelegt', view: 'Zum Warenkorb', sold: 'Ausverkauft', soldNow: 'Leider gerade ausverkauft.', sending: 'Wird gesendet…', signed: 'Danke, Sie sind angemeldet.', confirm: 'Danke. Bitte bestätigen Sie mit dem Link in unserer E-Mail.', failed: 'Das hat nicht geklappt. Bitte noch einmal versuchen.', email: 'Bitte geben Sie Ihre E-Mail-Adresse ein.' },
    th: { added: 'ใส่ตะกร้าแล้ว', view: 'ดูตะกร้า', sold: 'สินค้าหมด', soldNow: 'ขออภัย สินค้านี้หมดชั่วคราว', sending: 'กำลังส่ง…', signed: 'ขอบคุณ สมัครเรียบร้อยแล้ว', confirm: 'ขอบคุณ กรุณายืนยันจากลิงก์ในอีเมลที่เราส่งไป', failed: 'ไม่สำเร็จ ลองอีกครั้ง', email: 'กรุณาใส่อีเมล' },
  }
  var say = words[lang] || words.en

  // ---- Where the shop is -------------------------------------------------------------------------------------
  // Inside a Shopify store the page sits in a frame of the store itself, so the cart is right there.
  var top = window
  var inShop = false
  try { top = window.top; inShop = top !== window && !!top.Shopify && !!top.location.origin } catch (e) { top = window; inShop = false }
  var shop = ''
  if (inShop) shop = top.location.origin
  else if (/^https:\/\/[a-z0-9.-]+$/i.test(String(config.shop || '')) && !/\.invalid$/i.test(config.shop)) shop = String(config.shop)
  var own = !shop && config.own !== false
  var go = function (url) { try { (inShop ? top : window).location.href = url } catch (e) { window.location.href = url } }

  // ---- Words ---------------------------------------------------------------------------------------------------
  var squash = function (text) { return String(text || '').replace(/\s+/g, ' ').trim() }
  // What a button says to the visitor: its label, else its words without parts hidden from them (such as "Added").
  var shownText = function (el) {
    var out = ''
    el.childNodes.forEach(function (node) {
      if (node.nodeType === 3) out += node.nodeValue
      else if (node.nodeType === 1 && !node.hidden && node.getAttribute('aria-hidden') !== 'true') out += ' ' + shownText(node) + ' '
    })
    return out
  }
  var labelOf = function (el) { return squash(el.getAttribute('aria-label') || el.value || shownText(el)).replace(/[→›»+]+$/, '').trim() }
  var buyWords = /^(add|add to (cart|bag|basket)|add to shopping (cart|bag)|buy|buy now|buy it now|order now|in den warenkorb|jetzt kaufen|kaufen|zum warenkorb hinzufügen|ใส่ตะกร้า|หยิบใส่ตะกร้า|เพิ่มลงตะกร้า|ซื้อ|ซื้อเลย|สั่งซื้อเลย)$/i
  var cartWords = /(^|\s)(cart|bag|basket|shopping bag|warenkorb)(\s|$)|ตะกร้า/i
  var notCart = /close|schließen|schliessen|ปิด|remove|entfernen|ลบ|your cart|ihr warenkorb|empty/i
  var checkoutWords = /^(checkout|check out|go to checkout|proceed to checkout|zur kasse|kasse|ชำระเงิน|ไปชำระเงิน)$/i

  var tokens = function (text) {
    return squash(text).toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '')
      .replace(/(\d)([a-z])/g, '$1 $2').replace(/([a-z])(\d)/g, '$1 $2')
      .split(/[^\p{L}\p{N}]+/u).filter(function (t) { return t.length > 1 || /\d/.test(t) })
  }
  var stop = { the: 1, and: 1, with: 1, for: 1, of: 1, in: 1, to: 1, on: 1, und: 1, mit: 1, der: 1, die: 1, das: 1, original: 1, new: 1 }

  // ---- The shop's products -----------------------------------------------------------------------------------
  var catalog = null
  var ready = false
  var loadCatalog = function () {
    if (catalog) return catalog
    if (shop) {
      catalog = fetch(shop + '/products.json?limit=250', { credentials: 'omit' }).then(function (r) { return r.json() }).then(function (data) {
        var list = []
        ;(data.products || []).forEach(function (p) {
          ;(p.variants || []).forEach(function (v) {
            list.push({ kind: 'shopify', title: p.title, handle: p.handle, choice: /^default title$/i.test(v.title) ? '' : v.title, id: v.id, price: Number(v.price), available: v.available !== false,
              images: (p.images || []).map(function (i) { return i.src }), about: p.body_html || '', tags: [p.product_type].concat(p.tags || []).join(' ') })
          })
        })
        return list
      })
    } else if (own) {
      catalog = fetch('/api/v1/products', { credentials: 'omit' }).then(function (r) { return r.json() }).then(function (data) {
        return (data.products || []).map(function (p) {
          return { kind: 'own', title: p.title, choice: '', id: p.id, price: p.price_cents != null ? p.price_cents / 100 : Number(p.price) || 0, available: p.available !== false,
            images: p.image ? [p.image] : [], about: p.description || '', tags: p.category || '' }
        })
      })
    } else catalog = Promise.resolve([])
    catalog = catalog.catch(function () { return [] }).then(function (list) { ready = true; return list })
    return catalog
  }

  // Which product a button means: the page may say it; else the one whose name shares the most words with the
  // text around the button and the page's main heading. A choice's own words (such as "50 ml 345 Cream") count double.
  // Words of an element with a space between its parts ("Cream" and "50 ml" in two tags are not "Cream50 ml").
  var wordsOf = function (el) {
    var out = [], walk = d.createTreeWalker(el, NodeFilter.SHOW_TEXT), node
    while ((node = walk.nextNode())) if (!node.parentElement || !/^(SCRIPT|STYLE)$/.test(node.parentElement.tagName)) out.push(node.nodeValue)
    return squash(out.join(' '))
  }
  // The part of the page around a button that speaks of its product: it grows until it has enough words, but never
  // into a part that holds another product's buy button (a row of cards).
  var buyers = '[' + role + '=buy], [data-shop-buy]'
  var aroundOf = function (el) {
    var at = el, steps = 0
    while (at.parentElement && at.parentElement !== d.body && steps < 7 && wordsOf(at).length < 90) {
      var up = at.parentElement
      var others = [].filter.call(up.querySelectorAll(buyers), function (b) { return b !== el && !el.contains(b) && !b.contains(el) })
      if (others.length && (el.matches(buyers) || others.length > 1)) break
      at = up; steps++
    }
    return at
  }
  var heading = function () { var h = d.querySelector('h1'); return (h ? h.textContent : '') + ' ' + d.title }
  var pick = function (list, el, said) {
    if (!list.length) return null
    if (said) {
      // "handle:variant id", a variant id, a handle (its first choice that can be bought), or this site's product id.
      var parts = String(said).trim().split(':')
      var byId = list.filter(function (one) { return String(one.id) === (parts[1] || parts[0]) })[0]
      if (byId) return byId
      var byHandle = list.filter(function (one) { return one.handle === parts[0] })
      if (byHandle.length) return byHandle.filter(function (one) { return one.available })[0] || byHandle[0]
    }
    if (list.length === 1) return list[0]
    var near = {}
    tokens(wordsOf(aroundOf(el))).forEach(function (t) { near[t] = 2 })
    tokens(heading()).forEach(function (t) { near[t] = near[t] || 1 })
    var best = null, bestScore = 0
    list.forEach(function (one) {
      var score = 0
      tokens(one.choice).forEach(function (t) { if (!stop[t] && near[t]) score += 2 * near[t] })
      tokens(one.title).forEach(function (t) { if (!stop[t] && near[t]) score += near[t] })
      if (score > bestScore || (score === bestScore && best && !best.available && one.available)) { best = one; bestScore = score }
    })
    return bestScore >= 3 ? best : null
  }

  // ---- Finding the shop's parts on the page --------------------------------------------------------------------
  var role = 'data-we-shop'
  var clickable = 'button, a, [role=button], input[type=submit], input[type=button]'
  var scan = function () {
    d.querySelectorAll('[data-shop-buy]').forEach(function (el) { el.setAttribute(role, 'buy') })
    d.querySelectorAll('[data-shop-cart]').forEach(function (el) { el.setAttribute(role, 'cart') })
    d.querySelectorAll('[data-shop-checkout]').forEach(function (el) { el.setAttribute(role, 'checkout') })
    d.querySelectorAll(clickable).forEach(function (el) {
      if (el.hasAttribute(role) || el.closest('[data-shop-off]')) return
      // A link around a whole card (picture, badge and its own "Add to cart" button) is not a shop button itself.
      if (el.querySelector(clickable)) return
      var label = labelOf(el)
      if (!label || label.length > 40) return
      if (buyWords.test(label)) el.setAttribute(role, 'buy')
      else if (checkoutWords.test(label)) el.setAttribute(role, 'checkout')
      else if (cartWords.test(label) && !notCart.test(label)) el.setAttribute(role, 'cart')
    })
    d.querySelectorAll('form').forEach(function (form) {
      if (form.hasAttribute(role) || form.closest('[data-shop-off]')) return
      var said = form.hasAttribute('data-shop-signup')
      var email = form.querySelector('input[type=email], input[name*=mail i]')
      var others = form.querySelectorAll('input:not([type=hidden]):not([type=submit]):not([type=button]):not([type=checkbox]), textarea, select').length
      var away = /^https?:/i.test(form.getAttribute('action') || '')
      if (said || (email && others <= 2 && !form.querySelector('input[type=password], textarea') && !away)) form.setAttribute(role, 'signup')
    })
  }

  // ---- Prices --------------------------------------------------------------------------------------------------
  var money = /(€|EUR|\$|£|฿|CHF)\s?(\d{1,6}(?:[.,]\d{3})*(?:[.,]\d{2})?)|(\d{1,6}(?:[.,]\d{3})*(?:[.,]\d{2})?)\s?(€|EUR)/g
  var number = function (text) {
    var t = String(text)
    if (/[.,]\d{2}$/.test(t)) t = t.slice(0, -3).replace(/[.,]/g, '') + '.' + t.slice(-2)
    else t = t.replace(/[.,]/g, '')
    return Number(t)
  }
  var write = function (value, like) {
    var fixed = value.toFixed(2)
    if (/,\d{2}$/.test(like)) fixed = fixed.replace('.', ',')
    else if (!/[.,]\d{2}$/.test(like) && Math.round(value) === value) fixed = String(value)
    return fixed
  }
  var rates = [] // [old price on the page, the shop's price now]
  var wrote = new WeakMap()
  var change = function (node) {
    if (!rates.length || wrote.get(node) === node.nodeValue) return
    var text = node.nodeValue
    if (!text || !/\d/.test(text)) return
    var next = text.replace(money, function (all, sign, amount, amount2) {
      var old = number(amount || amount2)
      if (!old) return all
      for (var i = 0; i < rates.length; i++) {
        var times = old / rates[i][0]
        var whole = Math.round(times)
        if (whole >= 1 && whole <= 50 && Math.abs(times - whole) < 0.002) {
          var made = write(rates[i][1] * whole, amount || amount2)
          return amount ? all.replace(amount, made) : all.replace(amount2, made)
        }
      }
      return all
    })
    if (next !== text) { node.nodeValue = next; wrote.set(node, next) }
  }
  var changeAll = function (root) {
    var walk = d.createTreeWalker(root || d.body, NodeFilter.SHOW_TEXT)
    var node
    while ((node = walk.nextNode())) if (!node.parentElement || !/^(SCRIPT|STYLE|TEXTAREA)$/.test(node.parentElement.tagName)) change(node)
  }
  var pricesIn = function (el) {
    var found = []
    var walk = d.createTreeWalker(el, NodeFilter.SHOW_TEXT)
    var node
    while ((node = walk.nextNode())) { var m; money.lastIndex = 0; while ((m = money.exec(node.nodeValue))) found.push(number(m[2] || m[3])) }
    return found
  }

  // ---- Shelves --------------------------------------------------------------------------------------------------
  // A row of product cards is often drawn with only the products there were when the page was written, and with
  // "coming soon" stand-ins for the rest. Such a row (or one marked data-shop-list, optionally with a word its
  // products' type, tags or name must have) is filled with the shop's real products: each card is a copy of a real
  // card on the row, with the product's own name, picture, price, link and buy button.
  var soonWords = /coming soon|price to follow|available soon|soon available|bald (erhältlich|verfügbar|da)|demnächst|in kürze|preis folgt|เร็ว ?ๆ ?นี้|เร็วๆนี้|เตรียมพบ/i
  var hasMoney = function (text) { money.lastIndex = 0; var yes = money.test(text); money.lastIndex = 0; return yes }
  var cardLike = function (el) {
    if (!el.querySelector || !el.querySelector('img')) return false
    var text = squash(el.textContent)
    if (!text || text.length > 260) return false
    return !!el.querySelector('[' + role + '=buy], [data-shop-buy]') || hasMoney(text) || soonWords.test(text)
  }
  var plain = function (el) { return el.tagName !== 'SCRIPT' && el.tagName !== 'STYLE' && el.tagName !== 'TEMPLATE' }
  var cardsOf = function (row) { return [].filter.call(row.children, function (k) { return plain(k) && cardLike(k) }) }
  var shelves = function () {
    var found = []
    d.querySelectorAll('[data-shop-list]').forEach(function (row) { if (!row.closest('[data-shop-off]')) found.push(row) })
    d.querySelectorAll('body *').forEach(function (row) {
      if (found.indexOf(row) >= 0 || row.hasAttribute('data-shop-filled') || row.closest('[data-shop-off]')) return
      var cards = cardsOf(row)
      if (cards.length < 2 || !cards.some(function (c) { return soonWords.test(c.textContent) })) return
      found.push(row)
    })
    return found.filter(function (row) { return !row.hasAttribute('data-shop-filled') })
  }
  // One entry per product: its first choice that can be bought, else its first.
  var byProduct = function (list) {
    var out = [], at = {}
    list.forEach(function (one) {
      var key = one.kind + (one.handle || one.id)
      if (!(key in at)) { at[key] = out.length; out.push(one) } else if (!out[at[key]].available && one.available) out[at[key]] = one
    })
    return out
  }
  var linkOf = function (one) {
    if (one.kind === 'own') return '/product/' + one.id
    return (inShop ? top.location.origin : shop) + '/products/' + one.handle
  }
  var firstWords = function (html) {
    var box = d.createElement('div')
    box.innerHTML = String(html || '').replace(/<(script|style)[\s\S]*?<\/\1>/gi, '')
    var text = squash(box.textContent)
    var end = text.match(/^.*?[.!?](?=\s|$)/)
    var cut = end ? end[0] : text
    return cut.length > 90 ? cut.slice(0, 87).replace(/\s+\S*$/, '') + '…' : cut
  }
  var leaves = function (card) {
    return [].filter.call(card.querySelectorAll('*'), function (el) { return plain(el) && el.tagName !== 'IMG' && !el.children.length && !!squash(el.textContent) })
  }
  var nameIn = function (card, product) {
    var all = leaves(card).filter(function (el) { return !el.closest('button, [role=button]') && !hasMoney(el.textContent) && !soonWords.test(el.textContent) })
    if (product) {
      var want = {}
      tokens(product.title).forEach(function (t) { want[t] = 1 })
      // The product's name: most of its words are the product's, and it has at least two of them.
      var best = null, most = 0
      all.forEach(function (el) {
        var mine = tokens(el.textContent)
        var n = mine.filter(function (t) { return want[t] }).length
        var score = n >= 2 ? n / mine.length + n / 100 : 0
        if (score > most) { most = score; best = el }
      })
      if (best) return best
    }
    return card.querySelector('h2, h3, h4, h5, h6, [class*=name i], [class*=title i]') || all.filter(function (el) { return squash(el.textContent).length >= 4 })[0] || null
  }
  var fill = function (row, list) {
    var cards = cardsOf(row)
    if (!cards.length) return
    var real = cards.filter(function (c) { return !soonWords.test(c.textContent) })
    if (!real.length) {
      // Only "coming soon" cards: there is no real card to copy, so the ones for products now for sale go.
      var forSaleNow = byProduct(list).filter(function (one) { return one.available })
      cards.forEach(function (c) { var n = nameIn(c, null); var said = n ? tokens(n.textContent) : []; if (said.length && forSaleNow.some(function (one) { var have = tokens(one.title); return said.filter(function (t) { return !stop[t] && have.indexOf(t) < 0 }).length === 0 })) c.remove() })
      row.setAttribute('data-shop-filled', '0')
      return
    }
    var model = real.filter(function (c) { return c.querySelector('[' + role + '=buy], [data-shop-buy]') })[0] || real[0] || cards[0]
    var modelBuy = model.querySelector('[' + role + '=buy], [data-shop-buy]')
    var modelProduct = modelBuy ? pick(list, modelBuy, modelBuy.getAttribute('data-shop-buy')) : null
    var nameEl = nameIn(model, modelProduct)
    var want = tokens(row.getAttribute('data-shop-list') || '')
    var items = byProduct(list).filter(function (one) {
      if (!want.length) return true
      var have = tokens(one.title + ' ' + (one.tags || ''))
      return want.every(function (t) { return have.indexOf(t) >= 0 })
    })
    var forSale = items.filter(function (one) { return one.available })
    items = forSale.length ? forSale : items
    if (!items.length) return
    var path = function (el) { var at = [], n = el; while (n && n !== model) { at.unshift([].indexOf.call(n.parentElement.children, n)); n = n.parentElement } return at }
    var follow = function (copy, at) { var n = copy; at.forEach(function (i) { n = n && n.children[i] }); return n }
    var namePath = nameEl ? path(nameEl) : null
    var pristine = model.cloneNode(true)
    var build = function (one) {
      var card = pristine.cloneNode(true)
      card.removeAttribute('id')
      card.querySelectorAll('[id]').forEach(function (el) { el.removeAttribute('id') })
      var name = namePath && follow(card, namePath)
      if (name) name.textContent = one.title
      leaves(card).forEach(function (el) {
        var text = squash(el.textContent)
        if (el === name) return
        if (soonWords.test(text)) { el.remove(); return }
        if (hasMoney(text)) {
          el.textContent = el.textContent.replace(money, function (all, sign, amount, amount2) { var made = write(one.price, amount || amount2); return amount ? all.replace(amount, made) : all.replace(amount2, made) })
          if (el.firstChild) wrote.set(el.firstChild, el.firstChild.nodeValue)
          return
        }
        if (/meta|sub|desc|info|note|detail|caption|size/i.test(typeof el.className === 'string' ? el.className : '') && !el.closest(clickable)) {
          var about = firstWords(one.about)
          // Imported descriptions often start with the name again or a list of specifications: then say nothing.
          if (!about || /:/.test(about) || tokens(about).join(' ').indexOf(tokens(one.title).join(' ')) === 0) el.remove()
          else el.textContent = about
        }
      })
      card.querySelectorAll('img').forEach(function (img, i) {
        if (!one.images.length) return
        if (i < one.images.length) { img.src = one.images[i]; img.removeAttribute('srcset'); img.removeAttribute('sizes'); img.alt = i ? '' : one.title }
        else if (i > 0) img.remove()
      })
      if (one.images.length) card.querySelectorAll('source').forEach(function (s) { s.remove() })
      var links = [].slice.call(card.querySelectorAll('a[href]'))
      if (card.tagName === 'A') links.push(card)
      links.forEach(function (a) { a.setAttribute('href', linkOf(one)); if (inShop) a.target = '_top' })
      var button = card.querySelector('[' + role + '=buy], [data-shop-buy]')
      if (button) { button.setAttribute('data-shop-buy', one.kind === 'own' ? String(one.id) : one.handle + ':' + one.id); button.setAttribute(role, 'buy') }
      return card
    }
    // The model card becomes the first product, so whatever the page does to it (such as showing it on scroll)
    // still happens; the copies follow its classes.
    var first = build(items[0])
    model.innerHTML = first.innerHTML
    if (model.tagName === 'A') { model.setAttribute('href', first.getAttribute('href')); if (inShop) model.target = '_top' }
    var made = items.slice(1).map(build)
    try { new MutationObserver(function () { made.forEach(function (card) { card.className = model.className }) }).observe(model, { attributes: true, attributeFilter: ['class'] }) } catch (e) { /* old browser */ }
    cards.forEach(function (c) { if (c !== model) c.remove() })
    var after = model.nextSibling
    made.forEach(function (card) { row.insertBefore(card, after) })
    row.setAttribute('data-shop-filled', String(made.length + 1))
  }

  // ---- Putting it together -------------------------------------------------------------------------------------
  var matched = new Map() // button -> product
  var connect = function () {
    scan()
    return loadCatalog().then(function (list) {
      if (!list.length) return
      shelves().forEach(function (row) { try { fill(row, list) } catch (e) { /* leave the row as the page drew it */ } })
      scan()
      var seen = {}
      d.querySelectorAll('[' + role + '=buy], [data-shop-price]').forEach(function (el) {
        var product = pick(list, el, el.getAttribute('data-shop-buy') || el.getAttribute('data-shop-price'))
        if (!product) return
        matched.set(el, product)
        var key = product.kind + product.id
        if (!seen[key]) seen[key] = { product: product, prices: [] }
        seen[key].prices = seen[key].prices.concat(el.hasAttribute('data-shop-price') ? pricesIn(el) : pricesIn(aroundOf(el)))
        if (!product.available && el.getAttribute(role) === 'buy') {
          el.setAttribute('aria-disabled', 'true')
          el.title = say.sold
          el.style.opacity = '0.55'
          el.style.cursor = 'not-allowed'
        }
      })
      // The price typed on the page for each product is the one that shows most often around its buttons.
      rates = []
      Object.keys(seen).forEach(function (key) {
        var count = {}, most = 0, old = 0
        seen[key].prices.forEach(function (p) { count[p] = (count[p] || 0) + 1; if (count[p] > most) { most = count[p]; old = p } })
        if (old && seen[key].product.price && old !== seen[key].product.price) rates.push([old, seen[key].product.price])
      })
      changeAll()
      if (inShop) countCart()
    })
  }

  var toastEl = null
  var toast = function (text, link) {
    if (!toastEl) {
      toastEl = d.createElement('div')
      toastEl.setAttribute('role', 'status')
      toastEl.style.cssText = 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:2147483647;background:#111;color:#fff;font:600 15px/1.3 system-ui,sans-serif;padding:12px 18px;border-radius:10px;box-shadow:0 8px 24px rgba(0,0,0,.25);display:flex;gap:14px;align-items:center;max-width:90vw'
      d.body.appendChild(toastEl)
    }
    toastEl.textContent = text
    if (link) {
      var a = d.createElement('a')
      a.href = shop + '/cart'
      a.target = '_top'
      a.textContent = say.view
      a.style.cssText = 'color:#fff;text-decoration:underline'
      toastEl.appendChild(a)
    }
    toastEl.hidden = false
    clearTimeout(toastEl.t)
    toastEl.t = setTimeout(function () { toastEl.hidden = true }, 3500)
  }

  // How many: a number box or counter near the button, times a chosen pack such as "2 tubes".
  var howMany = function (el) {
    var at = el, steps = 0, n = 1
    while (at && steps < 4) {
      var box = at.querySelector && at.querySelector('[data-shop-qty], input[type=number], output')
      if (box && box !== el) { n = parseInt(box.value || box.textContent, 10) || 1; break }
      at = at.parentElement; steps++
    }
    var area = el.parentElement && el.parentElement.parentElement
    var pack = area && area.querySelector('[aria-pressed=true], [aria-checked=true]')
    var packs = pack && parseInt(squash(pack.textContent), 10)
    if (packs > 1 && packs < 50) n *= packs
    return Math.max(1, Math.min(99, n))
  }

  var countCart = function () {
    if (!inShop) return
    fetch(shop + '/cart.js', { credentials: 'same-origin' }).then(function (r) { return r.json() }).then(function (cart) {
      var frames = [top]
      try { for (var i = 0; i < top.frames.length; i++) frames.push(top.frames[i]) } catch (e) { /* other origin */ }
      frames.forEach(function (w) {
        try {
          w.document.querySelectorAll('[data-shop-count], [' + role + '=cart]').forEach(function (el) {
            var counter = el.hasAttribute('data-shop-count') ? el : null
            if (!counter) el.querySelectorAll('*').forEach(function (k) { if (!counter && !k.children.length && /^\d+$/.test(squash(k.textContent))) counter = k })
            if (counter) counter.textContent = String(cart.item_count)
          })
        } catch (e) { /* not ours */ }
      })
    }).catch(function () {})
  }

  var buy = function (el) {
    loadCatalog().then(function () {
      var product = matched.get(el)
      if (!product) return connect().then(function () { if (matched.get(el)) buy(el); else el.removeAttribute(role) })
      if (!product.available) { toast(say.soldNow); return }
      var n = howMany(el)
      if (product.kind === 'own') { go('/product/' + product.id); return }
      if (!inShop) { go(shop + '/cart/add?id=' + product.id + '&quantity=' + n); return }
      fetch(shop + '/cart/add.js', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ items: [{ id: product.id, quantity: n }] }) })
        .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j } }) })
        .then(function (x) {
          if (!x.ok) { toast(x.j.description || x.j.message || say.failed); return }
          toast(say.added + ' · ', true)
          countCart()
        })
        .catch(function () { toast(say.failed) })
    })
  }

  var statusFor = function (form) {
    var near = form.querySelector('[role=status], [aria-live]') || (form.parentElement && form.parentElement.querySelector('[role=status], [aria-live]'))
    return function (text) { if (near) near.textContent = text; else toast(text) }
  }
  var signup = function (form) {
    var email = form.querySelector('input[type=email], input[name*=mail i]')
    var tell = statusFor(form)
    var value = squash(email && email.value)
    if (!value) { tell(say.email); return }
    if (inShop) {
      // Shopify's own sign-up: the email becomes a customer who said yes to news.
      var real = d.createElement('form')
      real.method = 'post'
      real.action = shop + '/contact#contact_form'
      real.target = '_top'
      real.style.display = 'none'
      ;[['form_type', 'customer'], ['utf8', '✓'], ['contact[email]', value], ['contact[tags]', 'newsletter']].forEach(function (pair) {
        var input = d.createElement('input')
        input.type = 'hidden'
        input.name = pair[0]
        input.value = pair[1]
        real.appendChild(input)
      })
      d.body.appendChild(real)
      real.submit()
      return
    }
    var button = form.querySelector('button, input[type=submit]')
    if (button) button.disabled = true
    tell(say.sending)
    var name = form.querySelector('input[name*=name i]:not([type=email])')
    fetch('/api/v1/subscribe', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: value, name: name ? name.value : '', website: (form.querySelector('input[name=website]') || {}).value || '' }) })
      .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j } }) })
      .then(function (x) {
        if (button) button.disabled = false
        if (x.ok && x.j.ok) { tell(x.j.confirm ? say.confirm : say.signed); email.value = '' }
        else tell((x.j.error && x.j.error.message) || say.failed)
      })
      .catch(function () { if (button) button.disabled = false; tell(say.failed) })
  }

  // First, before the page's own handlers: what these buttons do is ours.
  addEventListener('click', function (event) {
    var el = event.target && event.target.closest && event.target.closest('[' + role + ']')
    if (!el || el.tagName === 'FORM') return
    var what = el.getAttribute(role)
    // A buy button that matches none of the shop's products keeps doing what the page made it do.
    if (what === 'buy') { if (ready && !matched.has(el)) return; event.preventDefault(); event.stopImmediatePropagation(); buy(el) }
    else if (what === 'cart' && shop) { event.preventDefault(); event.stopImmediatePropagation(); go(shop + '/cart') }
    else if (what === 'checkout' && shop) { event.preventDefault(); event.stopImmediatePropagation(); go(shop + '/checkout') }
  }, true)
  addEventListener('submit', function (event) {
    var form = event.target
    if (!form || form.getAttribute(role) !== 'signup') return
    event.preventDefault()
    event.stopImmediatePropagation()
    signup(form)
  }, true)

  // In a Shopify store one page can hold several parts from tktf.at, each in its own frame, and some may have been
  // put in before the shop link existed (or by hand). The part that has it brings it to the others, so the whole
  // page is linked. Only frames whose page came from a tktf.at site are touched, never the store's own theme.
  var fromUs = function (doc) {
    var base = doc.querySelector('base[href]')
    if (!base) return false
    try {
      var at = new URL(base.getAttribute('href'), top.location.href)
      return (me && at.origin === new URL(me).origin) || /(^|\.)tktf\.at$/i.test(at.hostname)
    } catch (e) { return false }
  }
  var spread = function () {
    if (!inShop || !me) return
    var frames
    try { frames = top.document.querySelectorAll('iframe') } catch (e) { return }
    frames.forEach(function (frame) {
      var w, doc
      try { w = frame.contentWindow; doc = frame.contentDocument } catch (e) { return }
      if (!w || !doc || w === window || w.__weShop || !doc.body || !fromUs(doc)) return
      if (doc.querySelector('script[src*="/we-shop.js"]')) return
      var s = doc.createElement('script')
      s.src = me
      doc.body.appendChild(s)
    })
  }
  var spreadSoon = function () {
    spread()
    ;[1000, 3000, 8000].forEach(function (ms) { setTimeout(spread, ms) })
    try { top.document.querySelectorAll('iframe').forEach(function (frame) { frame.addEventListener('load', function () { setTimeout(spread, 50) }) }) } catch (e) { /* other origin */ }
  }

  // The page may draw more as it runs: look again, and keep prices it works out itself (totals, packs) right.
  var again = null
  var start = function () {
    connect()
    spreadSoon()
    new MutationObserver(function (changes) {
      changes.forEach(function (one) {
        if (one.type === 'characterData') change(one.target)
        else one.addedNodes.forEach(function (node) { if (node.nodeType === 3) change(node); else if (node.nodeType === 1) changeAll(node) })
      })
      clearTimeout(again)
      again = setTimeout(function () { scan() }, 300)
    }).observe(d.body, { subtree: true, childList: true, characterData: true })
    addEventListener('message', function (event) { if (event.data && event.data.type === 'we-shop-cart') countCart() })
  }
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', start)
  else start()
})()
