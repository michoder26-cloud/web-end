// Keeps a page that came from a React project alive, while it stays the page the owner saved.
// The project's real app runs in a hidden twin frame. What a visitor does on the page is passed to the twin,
// and what the app changes there is copied back, except where the owner changed that very thing (the owner wins).
// The twin is a stranger to this page (the sandbox gives every frame its own empty origin), so the two only
// talk by messages: a small helper inside the twin keys its parts, watches them and plays the visitor's events.
// If anything goes wrong (no network, the app breaks, the parts do not match), the page simply stays still.
;(() => {
  const debug = /[?&]we-debug\b/.test(location.search)
  const log = (...words) => { if (debug) try { console.log('[we-live]', ...words) } catch (e) {} }
  const safe = (work) => function () { try { return work.apply(this, arguments) } catch (e) { log('error', e && e.message) } }
  const say = (state) => { try { document.documentElement.setAttribute('data-we-live', state) } catch (e) {} }

  // Runs first inside the twin: the route, "everything counts as seen" (like the draw room), and storage that
  // works in a sandbox (like cageStart on the public page).
  function shim(route) {
    window.__weRoute = route
    window.requestAnimationFrame = function (f) { return setTimeout(function () { f(performance.now()) }, 16) }
    window.cancelAnimationFrame = clearTimeout
    window.IntersectionObserver = function (f) {
      var me = this
      this.observe = function (n) {
        try { n.setAttribute('data-we-seen', '') } catch (e) {}
        setTimeout(function () { try { var b = n.getBoundingClientRect(); f([{ target: n, isIntersecting: true, intersectionRatio: 1, boundingClientRect: b, intersectionRect: b, rootBounds: null, time: performance.now() }], me) } catch (e) {} }, 30)
      }
      this.unobserve = this.disconnect = function () {}
      this.takeRecords = function () { return [] }
      this.root = null; this.rootMargin = '0px'; this.thresholds = [0]
    }
    try { window.localStorage } catch (e) {
      var P = 'we-store:', A = {}
      try { if (String(window.name).indexOf(P) === 0) A = JSON.parse(window.name.slice(P.length)) || {} } catch (x) {}
      var S = function (K) {
        var m = A[K] && typeof A[K] === 'object' ? A[K] : (A[K] = {})
        var keep = function () { try { window.name = P + JSON.stringify(A) } catch (x) {} }
        return {
          getItem: function (k) { return Object.prototype.hasOwnProperty.call(m, k) ? m[k] : null },
          setItem: function (k, v) { m[k] = String(v); keep() },
          removeItem: function (k) { delete m[k]; keep() },
          clear: function () { for (var k in m) delete m[k]; keep() },
          key: function (i) { var k = Object.keys(m)[i]; return k === undefined ? null : k },
          get length() { return Object.keys(m).length },
        }
      }
      Object.defineProperty(window, 'localStorage', { value: S('l') })
      Object.defineProperty(window, 'sessionStorage', { value: S('s') })
    }
  }

  // The helper inside the twin. It waits for the app to settle, keys its parts (same rule as the draw room),
  // tells the page, then sends what changes and plays the events the page sends.
  function agent(cfg) {
    var skip = /^(script|style|link|meta|noscript|template|base|title)$/i, svg = 'http://www.w3.org/2000/svg'
    var started = Date.now(), last = '', same = 0, fresh = 0, current = null, on = false
    var texts = new WeakMap(), sheets = new Map(), links = new WeakSet()
    var send = function (m) { m.we = cfg.id; try { parent.postMessage(m, '*') } catch (e) {} }
    var keyOf = function (n) { return n === document.body ? '' : n && n.nodeType === 1 ? n.getAttribute('data-we-k') : null }
    var byKey = function (k) { return k === '' ? document.body : document.querySelector('[data-we-k="' + k + '"]') }
    var walk = function (p, prefix) {
      var i = 0
      for (var c = p.firstElementChild; c; c = c.nextElementSibling) {
        if (skip.test(c.tagName) || c.hasAttribute('data-we-skip')) continue
        var k = prefix === '' ? String(i) : prefix + '.' + i
        c.setAttribute('data-we-k', k)
        walk(c, k)
        i++
      }
    }
    // Text between keyed children, so "Clicked {n} times" is one piece of words, as in the saved page.
    var runs = function (p) {
      var out = [], prev = null, text = ''
      for (var c = p.firstChild; c; c = c.nextSibling) {
        if (c.nodeType === 3) text += c.data
        else if (c.nodeType === 1 && c.hasAttribute('data-we-k')) { out.push({ prev: prev, next: c, text: text }); prev = c; text = '' }
      }
      out.push({ prev: prev, next: null, text: text })
      return out
    }
    var remember = function (n) { texts.set(n, runs(n)); var all = n.querySelectorAll('[data-we-k]'); for (var i = 0; i < all.length; i++) texts.set(all[i], runs(all[i])) }
    var cssOf = function (s) { try { return [].map.call(s.sheet.cssRules, function (r) { return r.cssText }).join('\n') } catch (e) { return s.textContent } }
    var sig = function (s) { var n = -1; try { n = s.sheet.cssRules.length } catch (e) {} return s.textContent.length + ':' + n }
    var after = function (n) { var out = []; for (var s = n.nextElementSibling; s && out.length < 20; s = s.nextElementSibling) if (s.hasAttribute('data-we-k')) out.push(s.getAttribute('data-we-k')); return out }

    var look = function () {
      var b = document.body, now = b ? (b.innerText || '').trim().length + ':' + b.getElementsByTagName('*').length : ''
      var age = Date.now() - started, empty = !b || (/^0:/.test(now) && !b.querySelector('img,svg,canvas,video'))
      same = now === last ? same + 1 : 0
      last = now
      if (age < 15000 && (age < 800 || same < 3 || empty)) return setTimeout(look, 300)
      if (!b) return
      walk(b, '')
      var keys = [], all = b.querySelectorAll('[data-we-k]')
      for (var i = 0; i < all.length; i++) keys.push([all[i].getAttribute('data-we-k'), all[i].tagName.toLowerCase()])
      send({ type: 'ready', keys: keys })
    }

    var changed = function (records) {
      var ops = [], olds = [], parents = []
      var touch = function (p) { if (p && p.nodeType === 1 && parents.indexOf(p) < 0) parents.push(p) }
      records.forEach(function (r) {
        if (r.type === 'attributes') {
          if (/^data-we-/.test(r.attributeName) || keyOf(r.target) == null) return
          for (var i = 0; i < olds.length; i++) if (olds[i].n === r.target && olds[i].name === r.attributeName) return
          olds.push({ n: r.target, name: r.attributeName, old: r.oldValue })
        } else if (r.type === 'characterData') touch(r.target.parentNode)
        else {
          touch(r.target)
          ;[].forEach.call(r.removedNodes, function (n) {
            if (n.nodeType === 1 && !n.isConnected && n.hasAttribute('data-we-k')) ops.push({ op: 'remove', key: n.getAttribute('data-we-k') })
          })
          ;[].forEach.call(r.addedNodes, function (n) {
            if (n.nodeType !== 1 || n.parentNode !== r.target || skip.test(n.tagName) || n.hasAttribute('data-we-skip')) return
            var pk = keyOf(r.target)
            if (pk == null) return
            var k = n.getAttribute('data-we-k')
            if (k) return ops.push({ op: 'move', key: k, k: pk, after: after(n) })
            k = 'n' + ++fresh
            n.setAttribute('data-we-k', k)
            walk(n, k)
            remember(n)
            ops.push({ op: 'add', k: pk, after: after(n), html: n.outerHTML, svg: n.namespaceURI === svg && n.localName !== 'svg' })
          })
        }
      })
      olds.forEach(function (a) {
        var now = a.n.getAttribute(a.name)
        if (now !== a.old) ops.push({ op: 'attr', key: keyOf(a.n), name: a.name, old: a.old, now: now })
      })
      parents.forEach(function (p) {
        var k = keyOf(p)
        if (k == null || !p.isConnected) return
        var before = texts.get(p) || [], now = runs(p)
        texts.set(p, now)
        now.forEach(function (r) {
          var was = ''
          for (var i = 0; i < before.length; i++) if (before[i].prev === r.prev && before[i].next === r.next) was = before[i].text
          if (was !== r.text) ops.push({ op: 'text', k: k, prev: r.prev ? keyOf(r.prev) : null, next: r.next ? keyOf(r.next) : null, old: was, now: r.text })
        })
      })
      // CSS made while the app runs (CSS-in-JS, Tailwind's on-demand classes) and style sheets it adds later.
      var styles = document.querySelectorAll('style'), more = false
      for (var i = 0; i < styles.length; i++) { var g = sig(styles[i]); if (sheets.has(styles[i]) && sheets.get(styles[i]).sig === g) continue; sheets.set(styles[i], { sig: g, fresh: true }); more = true }
      if (more) {
        var css = ''
        sheets.forEach(function (v, s) { if (v.fresh && s.isConnected) css += cssOf(s) + '\n' })
        ops.push({ op: 'css', text: css })
      }
      var sheetLinks = document.querySelectorAll('link[rel~="stylesheet"][href]')
      for (var j = 0; j < sheetLinks.length; j++) if (!links.has(sheetLinks[j])) { links.add(sheetLinks[j]); ops.push({ op: 'link', href: sheetLinks[j].href }) }
      if (ops.length) send({ type: 'ops', ops: ops })
    }

    var go = function () {
      if (on) return
      on = true
      remember(document.body)
      var styles = document.querySelectorAll('style')
      for (var i = 0; i < styles.length; i++) sheets.set(styles[i], { sig: sig(styles[i]), fresh: false })
      var sheetLinks = document.querySelectorAll('link[rel~="stylesheet"]')
      for (var j = 0; j < sheetLinks.length; j++) links.add(sheetLinks[j])
      new MutationObserver(function (records) { try { changed(records) } catch (e) { send({ type: 'log', text: 'watch ' + e.message }) } })
        .observe(document.documentElement, { attributes: true, attributeOldValue: true, characterData: true, characterDataOldValue: true, childList: true, subtree: true })
    }

    // React keeps its own setter on each field; the one on the prototype is what makes it notice a new value.
    var setNative = function (n, prop, v) {
      for (var o = Object.getPrototypeOf(n); o; o = Object.getPrototypeOf(o)) {
        var d = Object.getOwnPropertyDescriptor(o, prop)
        if (d && d.set) return d.set.call(n, v)
      }
      n[prop] = v
    }
    var play = function (m) {
      var n = byKey(m.key)
      if (!n) return
      if (m.value != null && 'value' in n) setNative(n, 'value', m.value)
      if (m.checked != null && n.checked !== m.checked) setNative(n, 'checked', m.checked)
      var init = m.init, Kind = window[m.cls] || Event, ev
      if (/Mouse|Pointer|Focus|Keyboard|Input/.test(m.cls)) init.view = window
      if (m.rel != null) init.relatedTarget = byKey(m.rel)
      try { ev = new Kind(m.name, init) } catch (e) { ev = new Event(m.name, init) }
      if (m.keyCode) ['keyCode', 'which'].forEach(function (p) { try { Object.defineProperty(ev, p, { value: m.keyCode }) } catch (e) {} })
      ev.__weApp = false
      current = ev
      try { n.dispatchEvent(ev) } finally { current = null }
      setTimeout(function () {
        send({ type: 'done', seq: m.seq, prevented: ev.__weApp, value: 'value' in n && typeof n.value === 'string' ? n.value : null, checked: typeof n.checked === 'boolean' ? n.checked : null })
      }, 0)
    }
    // After the app had its turn: note whether it took the event, and never let the twin leave its page.
    addEventListener('click', function (e) {
      if (e === current) e.__weApp = e.defaultPrevented
      var t = e.target && e.target.closest ? e.target : null
      if (t && (t.closest('a[href]:not([download])') || (e === current && t.closest('label')))) e.preventDefault()
    })
    addEventListener('submit', function (e) { e.preventDefault() })
    // A broken app stays quiet: its errors are not shown in the console unless the page has ?we-debug.
    addEventListener('error', function (e) { if (!cfg.debug) e.preventDefault(); else send({ type: 'log', text: 'app error ' + e.message }) }, true)
    addEventListener('unhandledrejection', function (e) { if (!cfg.debug) e.preventDefault(); else send({ type: 'log', text: 'app rejection ' + e.reason }) })
    addEventListener('message', function (e) {
      if (e.source !== parent || !e.data || e.data.we !== cfg.id) return
      try { if (e.data.type === 'go') go(); else if (e.data.type === 'ev') play(e.data) } catch (x) { send({ type: 'log', text: 'play ' + x.message }) }
    })
    setTimeout(look, 300)
  }

  const kinds = { click: 'MouseEvent', mouseover: 'MouseEvent', mouseout: 'MouseEvent', pointerdown: 'PointerEvent', pointerup: 'PointerEvent', keydown: 'KeyboardEvent', keyup: 'KeyboardEvent', focusin: 'FocusEvent', focusout: 'FocusEvent', input: 'InputEvent', change: 'Event', submit: 'Event' }
  const fields = ['bubbles', 'cancelable', 'composed', 'detail', 'screenX', 'screenY', 'clientX', 'clientY', 'ctrlKey', 'shiftKey', 'altKey', 'metaKey', 'button', 'buttons', 'key', 'code', 'location', 'repeat', 'isComposing', 'inputType', 'data', 'pointerId', 'pointerType', 'isPrimary', 'width', 'height', 'pressure']
  const bs = String.fromCharCode(92)

  const start = () => {
    const holder = document.getElementById('we-app')
    if (!holder || window.__weLive) return
    window.__weLive = true
    let app
    try { app = JSON.parse(holder.textContent) } catch (e) { return say('off') }
    const route = holder.getAttribute('data-route') || '/'
    if (typeof app !== 'string' || !app) return say('off')

    // The parts the owner's page has, by key. A part the owner repeated keeps the first one's key only.
    const vis = new Map()
    document.querySelectorAll('[data-we-k]').forEach((n) => { const k = n.getAttribute('data-we-k'); if (!vis.has(k)) vis.set(k, n) })
    const shown = vis.size
    if (!shown) return say('off')
    vis.set('', document.body)
    const live = new Set()
    const part = (k) => { const n = k != null && live.has(k) && vis.get(k); return n && n.isConnected ? n : null }

    const id = Math.random().toString(36).slice(2) + Date.now().toString(36)
    const code = `(${shim})(${JSON.stringify(route)});(${agent})(${JSON.stringify({ id, debug })})`
    const tag = '<script>' + code.split('</').join('<' + bs + '/').split('<!--').join('<' + bs + '!--') + '</' + 'script>'
    const at = app.match(/<head\b[^>]*>/i) || app.match(/<html\b[^>]*>/i) || app.match(/<!doctype[^>]*>/i)
    const html = at ? app.slice(0, at.index + at[0].length) + tag + app.slice(at.index + at[0].length) : tag + app

    const frame = document.createElement('iframe')
    frame.setAttribute('aria-hidden', 'true')
    frame.setAttribute('data-we-skip', '')
    frame.tabIndex = -1
    frame.title = 'app'
    frame.style.cssText = 'position:fixed;left:-200vw;top:0;width:100vw;height:100vh;visibility:hidden;pointer-events:none;border:0'
    frame.srcdoc = html
    let state = 'wait', seq = 0
    const pending = new Map()
    const stop = (why) => { state = 'off'; log('stays still:', why); try { frame.remove() } catch (e) {} say('off') }
    const tell = (m) => { m.we = id; try { frame.contentWindow.postMessage(m, '*') } catch (e) {} }
    const timer = setTimeout(() => { if (state === 'wait') stop('the app did not start in time') }, 20000)

    // Owner wins: a change is copied only where the page still shows what the app showed before.
    const scratch = document.createElement('div')
    const props = (css) => {
      scratch.style.cssText = css || ''
      const out = {}
      for (let i = 0; i < scratch.style.length; i++) { const p = scratch.style[i]; out[p] = scratch.style.getPropertyValue(p) + (scratch.style.getPropertyPriority(p) ? ' !important' : '') }
      return out
    }
    const words = (s) => (s || '').split(/\s+/).filter(Boolean)
    const norm = (s) => s.replace(/\s+/g, ' ').trim()
    const register = (n) => [n, ...n.querySelectorAll('[data-we-k]')].forEach((m) => { const k = m.getAttribute('data-we-k'); vis.set(k, m); live.add(k) })
    const place = (p, n, after) => {
      for (const k of after || []) { const s = part(k); if (s && s.parentNode === p) return p.insertBefore(n, s) }
      p.appendChild(n)
    }
    const apply = {
      remove: (o) => { const n = part(o.key); if (n && n !== document.body) n.remove() },
      move: (o) => { const n = part(o.key), p = part(o.k); if (n && p && n !== document.body) place(p, n, o.after) },
      add: (o) => {
        const p = part(o.k)
        if (!p) return
        const box = document.createElement('template')
        box.innerHTML = o.svg ? `<svg>${o.html}</svg>` : o.html
        const root = o.svg ? box.content.firstElementChild : box.content
        const n = root && root.firstElementChild
        if (!n) return
        n.querySelectorAll('script').forEach((s) => s.remove())
        place(p, n, o.after)
        register(n)
      },
      attr: (o) => {
        const n = part(o.key)
        if (!n || n === document.body || /^on/i.test(o.name)) return
        if (o.name === 'class') {
          const was = words(o.old), now = words(o.now)
          was.forEach((w) => now.includes(w) || n.classList.remove(w))
          now.forEach((w) => was.includes(w) || n.classList.add(w))
          return
        }
        if (o.name === 'style') {
          const was = props(o.old), now = props(o.now)
          for (const p of new Set([...Object.keys(was), ...Object.keys(now)])) {
            if (was[p] === now[p]) continue
            const mine = n.style.getPropertyValue(p) + (n.style.getPropertyPriority(p) ? ' !important' : '')
            if (mine !== (was[p] || '')) continue
            if (now[p] === undefined) n.style.removeProperty(p)
            else n.style.setProperty(p, now[p].replace(/ !important$/, ''), / !important$/.test(now[p]) ? 'important' : '')
          }
          return
        }
        const mine = n.getAttribute(o.name)
        if (mine === o.now || mine !== o.old) return
        if (o.now === null) n.removeAttribute(o.name)
        else n.setAttribute(o.name, o.now)
      },
      text: (o) => {
        const p = part(o.k), prev = o.prev == null ? null : part(o.prev), next = o.next == null ? null : part(o.next)
        if (!p || (o.prev != null && (!prev || prev.parentNode !== p)) || (o.next != null && (!next || next.parentNode !== p))) return
        const nodes = []
        let c = prev ? prev.nextSibling : p.firstChild
        for (; c && c !== next; c = c.nextSibling) if (c.nodeType === 3) nodes.push(c)
        if (c !== next) return
        const seen = nodes.map((t) => t.data).join('')
        if (seen === o.now || norm(seen) !== norm(o.old)) return
        if (nodes.length) { nodes[0].data = o.now; nodes.slice(1).forEach((t) => t.remove()) }
        else p.insertBefore(document.createTextNode(o.now), next)
      },
      css: (o) => {
        let s = document.getElementById('we-live-css')
        if (!s) { s = document.createElement('style'); s.id = 'we-live-css'; document.head.appendChild(s) }
        s.textContent = o.text
      },
      link: (o) => {
        if ([...document.querySelectorAll('link[rel~="stylesheet"]')].some((l) => l.href === o.href)) return
        const l = document.createElement('link')
        l.rel = 'stylesheet'
        l.href = o.href
        document.head.appendChild(l)
      },
    }

    // A link to another page is the page's own: it is not passed on, so it goes there as usual.
    const elsewhere = (a) => {
      try { const u = new URL(a.href, location.href); return u.origin !== location.origin || u.pathname !== location.pathname || u.search !== location.search || (a.target && a.target !== '_self') } catch (e) { return true }
    }
    const keyed = (t) => {
      for (let n = t; n && n.nodeType === 1; n = n.parentNode) {
        if (n === document.body) return n
        const k = n.getAttribute('data-we-k')
        if (k !== null && live.has(k) && vis.get(k) === n) return n
      }
      return null
    }
    const keyOf = (n) => (n === document.body ? '' : n.getAttribute('data-we-k'))
    const pass = (e) => {
      const t = e.target
      if (state !== 'on' || !t || t.nodeType !== 1 || t === frame) return
      const n = keyed(t)
      if (!n) return
      // A button or link the owner added inside an app part belongs to the owner.
      const control = t.closest('a[href],button,input,select,textarea,form,label')
      if (control && control !== n && n.contains(control)) return
      const a = t.closest('a[href]')
      if (e.type === 'click' && a && elsewhere(a)) return
      const init = {}
      fields.forEach((f) => { if (f in e && e[f] !== null && typeof e[f] !== 'object' && typeof e[f] !== 'function') init[f] = e[f] })
      const m = { type: 'ev', key: keyOf(n), cls: kinds[e.type], name: e.type, init, seq: ++seq }
      if (e.relatedTarget && e.relatedTarget.nodeType === 1) { const r = keyed(e.relatedTarget); if (r) m.rel = keyOf(r) }
      const field = t === n && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) ? t : null
      if (field && (e.type === 'input' || e.type === 'change')) { if (/^(checkbox|radio)$/i.test(t.type)) m.checked = t.checked; else m.value = t.value }
      if (/^key/.test(e.type)) m.keyCode = e.keyCode
      const wait = { field, value: m.value }
      if (e.type === 'click' && a) { e.preventDefault(); wait.hash = a.hash }
      else if (e.type === 'click' && t.closest('button,input[type=submit],input[type=image],input[type=reset]')) e.preventDefault()
      if (e.type === 'submit') e.preventDefault()
      pending.set(m.seq, wait)
      if (pending.size > 200) pending.delete(pending.keys().next().value)
      tell(m)
    }
    const done = (d) => {
      const w = pending.get(d.seq)
      if (!w) return
      pending.delete(d.seq)
      const f = w.field
      if (f && /^(checkbox|radio)$/i.test(f.type)) { if (d.checked != null && f.checked !== d.checked) f.checked = d.checked }
      else if (f && w.value !== undefined && d.value != null && f.value === w.value && f.value !== d.value) f.value = d.value
      // The app did not take a click on a #link, so the page scrolls there itself.
      if (w.hash && !d.prevented) {
        const goal = document.getElementById(decodeURIComponent(w.hash.slice(1)))
        if (goal) goal.scrollIntoView()
        else location.hash = w.hash
      }
    }

    addEventListener('message', safe((e) => {
      const d = e.data
      if (e.source !== frame.contentWindow || !d || d.we !== id || state === 'off') return
      if (d.type === 'log') return log('twin:', d.text)
      if (d.type === 'ready' && state === 'wait') {
        clearTimeout(timer)
        let same = 0
        for (const [k, name] of d.keys) { const n = vis.get(k); if (k !== '' && n && n.tagName.toLowerCase() === name) { live.add(k); same++ } }
        log('parts matched', same, 'of', shown)
        if (same < shown / 2) return stop('the app parts do not match the page')
        live.add('')
        state = 'on'
        say('on')
        tell({ type: 'go' })
        return
      }
      if (state !== 'on') return
      if (d.type === 'ops') d.ops.forEach((o) => { try { if (apply[o.op]) apply[o.op](o) } catch (x) { log('copy', o.op, x && x.message) } })
      else if (d.type === 'done') done(d)
    }))
    Object.keys(kinds).forEach((k) => document.addEventListener(k, safe(pass), true))
    document.body.appendChild(frame)
    log('twin started for', route)
  }

  try {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', safe(start))
    else start()
  } catch (e) { log('error', e && e.message) }
})()
