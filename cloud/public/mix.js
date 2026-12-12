// "Mix websites" in the free editor: another page of this site opens in a panel beside the page, and a part of it can
// be carried across. Dragging takes it to a place; a click (or a tap, or the arrow buttons) chooses it and "Add to my
// page" puts it after the part that is selected. Files from another AI tool can be dropped into the panel: they become
// hidden pages to take parts from.
// The part keeps its look: the server reads the rules it uses from the other page's own CSS and ties them to a class
// only this part gets (src/mix.ts). The part is handed to the editor (the "we-insert" event in copy-editor.js), so
// undo, Layers and saving treat it like any other part.
(() => {
  const dataNode = document.getElementById('copy-edit-data')
  const bar = document.getElementById('we-edit-bar')
  if (!dataNode || !bar) return
  let data
  try { data = JSON.parse(dataNode.textContent) } catch { return }
  const editor = window.weEditor || {}
  const undoKey = /Mac|iPhone|iPad/.test(navigator.platform || '') ? '⌘Z' : data.lang === 'de' ? 'Strg+Z' : 'Ctrl+Z'
  const words = {
    en: { open: 'Mix', title: 'Mix websites', pick: 'Take a part from', none: 'There is no other page to take parts from yet.', hint: 'Drag a part onto your page, or click it and add it.', hintTouch: 'Tap a part, then add it to your page.', close: 'Close', bigger: 'Whole block', loading: 'Getting its look…', failed: 'That part could not be added. Try again.', large: 'That part brings too much with it to add. Try a smaller part of it.', done: `Added. ${undoKey} takes it out again.`, cancel: 'Not added.', add: 'Bring another website', back: 'Back to the parts', added: 'Ready. Take a part for your page.', hiddenMark: 'only for mixing', addPart: 'Add to my page', prev: 'Part before', next: 'Next part', noPart: 'No part chosen', frame: (name) => `Parts of ${name}` },
    de: { open: 'Mixen', title: 'Websites mixen', pick: 'Teil übernehmen aus', none: 'Es gibt noch keine andere Seite, aus der Sie Teile übernehmen können.', hint: 'Ziehen Sie einen Teil auf Ihre Seite, oder klicken Sie ihn an und fügen Sie ihn hinzu.', hintTouch: 'Tippen Sie auf einen Teil und fügen Sie ihn Ihrer Seite hinzu.', close: 'Schließen', bigger: 'Ganzer Block', loading: 'Aussehen wird übernommen…', failed: 'Dieser Teil konnte nicht übernommen werden. Bitte versuchen Sie es noch einmal.', large: 'Dieser Teil bringt zu viel mit. Nehmen Sie einen kleineren Teil davon.', done: `Hinzugefügt. Mit ${undoKey} machen Sie das rückgängig.`, cancel: 'Nicht hinzugefügt.', add: 'Weitere Website hinzufügen', back: 'Zurück zu den Teilen', added: 'Bereit. Übernehmen Sie einen Teil für Ihre Seite.', hiddenMark: 'nur zum Mixen', addPart: 'Zu meiner Seite hinzufügen', prev: 'Teil davor', next: 'Nächster Teil', noPart: 'Kein Teil gewählt', frame: (name) => `Teile von ${name}` },
    th: { open: 'ผสม', title: 'ผสมเว็บ', pick: 'หยิบชิ้นส่วนจาก', none: 'ยังไม่มีหน้าอื่นให้หยิบชิ้นส่วน', hint: 'ลากชิ้นส่วนไปวางบนหน้าของคุณ หรือคลิกเลือกแล้วกดเพิ่ม', hintTouch: 'แตะชิ้นส่วน แล้วกดเพิ่มลงหน้าของคุณ', close: 'ปิด', bigger: 'ทั้งบล็อก', loading: 'กำลังดึงหน้าตาเดิมมา…', failed: 'นำชิ้นส่วนนี้มาใส่ไม่ได้ ลองอีกครั้ง', large: 'ชิ้นส่วนนี้ใหญ่เกินไป ลองเลือกส่วนที่เล็กลง', done: `เพิ่มแล้ว กด ${undoKey} เพื่อเอาออก`, cancel: 'ยังไม่ได้เพิ่ม', add: 'นำเว็บอื่นเข้ามา', back: 'กลับไปที่ชิ้นส่วน', added: 'พร้อมแล้ว หยิบชิ้นส่วนไปใส่หน้าของคุณได้เลย', hiddenMark: 'ใช้ผสมเท่านั้น', addPart: 'เพิ่มลงหน้าของฉัน', prev: 'ชิ้นก่อนหน้า', next: 'ชิ้นถัดไป', noPart: 'ยังไม่ได้เลือกชิ้นส่วน', frame: (name) => `ชิ้นส่วนของ ${name}` },
  }
  const say = words[data.lang] || words.en
  const make = (tag, props = {}, children = []) => {
    const node = document.createElement(tag)
    for (const [name, value] of Object.entries(props)) {
      if (name === 'text') node.textContent = value
      else if (name in node && name !== 'style') node[name] = value
      else node.setAttribute(name, value)
    }
    node.append(...children)
    return node
  }
  // The editor's own short note over the page; the bar's label only says how saving stands.
  const tell = (text) => {
    if (editor.note) editor.note(text)
    else { const place = document.getElementById('we-edit-status'); if (place) place.textContent = text }
  }
  const calm = matchMedia('(prefers-reduced-motion: reduce)')
  const sourceWidth = 1200
  const editorUi = `${editor.ui || '#we-edit-bar, #we-tools, #we-panel, #we-layers, #we-note'}, #we-mix, #we-mix-line, #we-mix-ghost`
  const isUi = (element) => Boolean(element && element.closest && element.closest(editorUi))
  const rowLike = editor.rowLike || ((element) => { const style = getComputedStyle(element); return (style.display.includes('flex') && !style.flexDirection.startsWith('column')) || style.display.includes('grid') })

  // ---- The panel ---------------------------------------------------------------------------------------------
  const svg = (draw) => {
    const picture = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    picture.setAttribute('viewBox', '0 0 24 24')
    picture.setAttribute('class', 'we-i')
    picture.setAttribute('aria-hidden', 'true')
    for (const [tag, attrs] of draw) {
      const shape = document.createElementNS('http://www.w3.org/2000/svg', tag)
      for (const [name, value] of Object.entries(attrs)) shape.setAttribute(name, value)
      picture.append(shape)
    }
    return picture
  }
  const path = (d) => ['path', { d }]
  // Two parts laid over each other.
  const opener = make('button', { type: 'button', id: 'we-mix-open', className: 'we-btn', 'aria-label': say.title, 'data-tip': say.title, 'aria-expanded': 'false', 'aria-controls': 'we-mix' }, [svg([['rect', { x: 3, y: 3, width: 12, height: 12, rx: 2.5 }], ['rect', { x: 9, y: 9, width: 12, height: 12, rx: 2.5 }]]), make('span', { text: say.open })])
  // Next to "Add": both put something new on the page.
  const addButton = document.getElementById('we-edit-add')
  if (addButton) addButton.after(opener)
  else bar.append(opener)

  const choose = make('select', { id: 'we-mix-pick', 'aria-label': say.pick })
  const adder = make('button', { type: 'button', className: 'we-mix-add', title: say.add, 'aria-label': say.add, 'aria-pressed': 'false', hidden: true }, [svg([path('M12 5v14M5 12h14')])])
  const closer = make('button', { type: 'button', title: say.close, 'aria-label': say.close }, [svg([path('M6 6l12 12M18 6L6 18')])])
  // Only looked at: it may not run anything, send a form or lead the window elsewhere.
  const frame = make('iframe', { title: say.title, tabindex: '-1', sandbox: 'allow-same-origin' })
  const stage = make('div', { className: 'we-mix-stage' }, [frame])
  // Where files from another AI tool are dropped: the site's own "bring your website" page, which makes hidden pages here.
  const files = make('iframe', { className: 'we-mix-files', title: say.add, hidden: true })
  const emptyAdd = make('button', { type: 'button', className: 'we-mix-bring', text: say.add, hidden: true })
  const empty = make('div', { className: 'we-mix-empty', hidden: true }, [make('p', { text: say.none }), emptyAdd])
  const before = make('button', { type: 'button', className: 'we-mix-step', title: say.prev, 'aria-label': say.prev }, [svg([path('M15 6l-6 6 6 6')])])
  const after = make('button', { type: 'button', className: 'we-mix-step', title: say.next, 'aria-label': say.next }, [svg([path('M9 6l6 6-6 6')])])
  const chosenName = make('span', { className: 'we-mix-name', 'aria-live': 'polite', text: say.noPart })
  const addPart = make('button', { type: 'button', className: 'we-mix-put', text: say.addPart, disabled: true })
  const hint = make('p', { className: 'we-mix-hint', text: matchMedia('(pointer: coarse)').matches ? say.hintTouch : say.hint })
  const foot = make('div', { className: 'we-mix-foot' }, [hint, make('div', { className: 'we-mix-row' }, [before, after, chosenName, addPart])])
  const panel = make('aside', { id: 'we-mix', hidden: true, 'aria-label': say.title }, [make('header', {}, [make('label', { htmlFor: 'we-mix-pick', text: say.pick }), choose, adder, closer]), stage, files, empty, foot])
  const line = make('div', { id: 'we-mix-line', hidden: true })
  // Beside <body>, not in it: undo and redo put the body's content back, and a frame that is taken out and put in
  // again loads again and forgets where it was.
  document.documentElement.append(panel, line)

  let scale = 1
  const fit = () => {
    if (panel.hidden) return
    // Above the bar, however many rows it takes on this screen.
    panel.style.bottom = `${Math.max(12, innerHeight - bar.getBoundingClientRect().top + 8)}px`
    if (stage.hidden || !stage.clientWidth) return
    scale = stage.clientWidth / sourceWidth
    frame.style.width = `${sourceWidth}px`
    frame.style.height = `${stage.clientHeight / scale}px`
    frame.style.transform = `scale(${scale})`
    // Its marks are drawn at their real size, though the page is shown smaller.
    try { frame.contentDocument.documentElement.style.setProperty('--we-mix-k', String(1 / scale)) } catch { /* not loaded yet */ }
    outline()
  }
  addEventListener('resize', fit)

  let loaded = false
  let canAdd = false
  let bringing = false
  let titles = {}
  const draw = () => {
    const some = choose.options.length > 0
    adder.hidden = !canAdd
    adder.setAttribute('aria-pressed', String(bringing))
    adder.title = bringing ? say.back : say.add
    adder.setAttribute('aria-label', adder.title)
    files.hidden = !bringing
    empty.hidden = bringing || some
    emptyAdd.hidden = !canAdd
    stage.hidden = bringing || !some
    foot.hidden = bringing || !some
    choose.disabled = !some
    fit()
  }
  const load = async (pick) => {
    let said
    try {
      const answer = await fetch(`${data.base}/editor/${data.slug}/mix`)
      if (!answer.ok) throw new Error(String(answer.status))
      said = await answer.json()
    } catch {
      // Asked again the next time the panel opens.
      loaded = false
      draw()
      return
    }
    const pages = said.pages || []
    canAdd = Boolean(said.canAdd)
    titles = Object.fromEntries(pages.map((page) => [page.slug, page.title || page.slug]))
    const keep = pick || choose.value
    choose.replaceChildren(...pages.map((page) => make('option', { value: page.slug, text: page.hidden ? `${page.title || page.slug} · ${say.hiddenMark}` : page.title || page.slug })))
    const first = pages.find((page) => page.slug === keep) || pages[0]
    if (first) { choose.value = first.slug; if (asked !== first.slug) show(first.slug) }
    draw()
  }
  // The page whose parts are showing (null while another one is on its way), and the one that was asked for.
  let shown = null
  let asked = null
  const show = (slug) => {
    stop(false)
    shown = null
    asked = slug
    setChosen(null)
    hover = null
    frame.title = say.frame(titles[slug] || slug)
    frame.src = `${data.base}/editor/${data.slug}/mix/${encodeURIComponent(slug)}`
  }
  choose.addEventListener('change', () => show(choose.value))
  const bring = (on) => {
    if (on && !canAdd) return
    stop(false)
    bringing = on
    if (on && !files.getAttribute('src')) files.src = `${data.base}/files?mix=1`
    draw()
    if (!on) choose.focus()
  }
  adder.addEventListener('click', () => bring(!bringing))
  emptyAdd.addEventListener('click', () => bring(true))
  // The drop page says which pages it made; the first one is shown, ready to take parts from.
  addEventListener('message', (event) => {
    if (event.source !== files.contentWindow || event.origin !== location.origin || !event.data || event.data.type !== 'we-mix-added') return
    const slugs = Array.isArray(event.data.slugs) ? event.data.slugs.filter((one) => typeof one === 'string') : []
    const notes = Array.isArray(event.data.notes) ? event.data.notes.filter((one) => typeof one === 'string') : []
    bringing = false
    files.removeAttribute('src')
    load(slugs[0]).then(() => { tell(notes[0] || say.added); choose.focus() })
  })
  const toggle = (open) => {
    if (open === !panel.hidden) return
    panel.hidden = !open
    opener.setAttribute('aria-expanded', String(open))
    document.documentElement.classList.toggle('we-mix-on', open)
    if (open) {
      if (!loaded) { loaded = true; load() }
      draw()
      ;(choose.disabled ? closer : choose).focus({ preventScroll: true })
    } else {
      stop(false)
      if (panel.contains(document.activeElement) || document.activeElement === document.body || document.activeElement === frame) opener.focus({ preventScroll: true })
    }
    // The page changed width: the editor's own marks find their places again.
    dispatchEvent(new Event('resize'))
  }
  opener.addEventListener('click', () => toggle(panel.hidden))
  closer.addEventListener('click', () => toggle(false))

  // ---- Inside the other page: which part is under the pointer, and which is chosen ----------------------------
  let hover = null
  let widened = false
  let chosen = null
  let box = null
  let label = null
  let press = null
  const sectionLike = 'section, header, footer, nav, article, aside, form, figure'
  const partOf = (doc, target) => {
    let element = target
    while (element.parentElement && element.parentElement !== doc.body) {
      const rect = element.getBoundingClientRect()
      if (element.matches(sectionLike) || (rect.height >= 120 && rect.width >= 200)) break
      element = element.parentElement
    }
    return element
  }
  // The page's top parts, in order: what the arrow buttons step through, and where "the end of the page" is.
  const partsOf = (doc, skip) => {
    let root = doc.body
    for (;;) {
      const parts = [...root.children].filter((one) => !/^(SCRIPT|STYLE|LINK|TEMPLATE)$/.test(one.tagName) && !(skip && skip(one)) && one.getBoundingClientRect().height > 0)
      if (parts.length === 1 && parts[0].children.length && !parts[0].matches(sectionLike)) root = parts[0]
      else return { parts, root }
    }
  }
  const nameOf = (element) => {
    const heading = element.querySelector('h1, h2, h3, h4')
    const text = (heading ? heading.textContent : element.textContent || '').replace(/\s+/g, ' ').trim()
    return text ? (text.length > 28 ? `${text.slice(0, 27)}…` : text) : element.tagName.toLowerCase()
  }
  function outline() {
    if (!box) return
    const element = hover && hover.isConnected ? hover : chosen && chosen.isConnected ? chosen : null
    if (!element || drag) { box.hidden = true; return }
    const rect = element.getBoundingClientRect()
    box.hidden = false
    box.classList.toggle('is-chosen', element === chosen)
    box.style.cssText = `left:${rect.left}px;top:${rect.top}px;width:${rect.width}px;height:${rect.height}px`
    label.firstChild.textContent = `${nameOf(element)} `
    label.hidden = !element.parentElement || element.parentElement === element.ownerDocument.body
    // The label sits on top of the part, outside it, so the whole part can be pressed; inside only at the very top of the page.
    label.classList.toggle('is-in', rect.top < 30 / scale)
  }
  function setChosen(element) {
    chosen = element
    addPart.disabled = !element
    chosenName.textContent = element ? nameOf(element) : say.noPart
    outline()
  }
  const step = (by) => {
    let doc
    try { doc = frame.contentDocument } catch { return }
    if (!doc || !doc.body || !shown) return
    const { parts } = partsOf(doc, (one) => one === box)
    if (!parts.length) return
    const at = chosen ? parts.findIndex((one) => one === chosen || one.contains(chosen)) : -1
    const next = parts[at < 0 ? (by > 0 ? 0 : parts.length - 1) : (at + by + parts.length) % parts.length]
    hover = null
    widened = false
    next.scrollIntoView({ block: 'center', behavior: 'auto' })
    setChosen(next)
  }
  before.addEventListener('click', () => step(-1))
  after.addEventListener('click', () => step(1))

  frame.addEventListener('load', () => {
    let doc
    try { doc = frame.contentDocument } catch { return }
    if (!doc || !doc.body || !frame.getAttribute('src')) return
    const view = doc.defaultView
    // The page that is really in the frame, whatever was asked for last.
    const here = /\/mix\/([a-z0-9-]+)$/.exec(view.location.pathname)
    if (!here) { shown = null; return }
    shown = here[1]
    hover = null
    widened = false
    setChosen(null)
    const k = 'var(--we-mix-k,1)'
    doc.head.append(Object.assign(doc.createElement('style'), { textContent: `html{cursor:grab}a,button,input,label,select,textarea{cursor:grab!important}video,audio{pointer-events:none}#we-mix-box{all:initial;position:fixed;z-index:2147483647;pointer-events:none;box-sizing:border-box;outline:calc(2px*${k}) solid #2457e6;outline-offset:calc(-2px*${k});background:rgba(36,87,230,.08)}#we-mix-box.is-chosen{outline-width:calc(3px*${k});outline-offset:calc(-3px*${k});background:rgba(36,87,230,.14)}#we-mix-box[hidden]{display:none}#we-mix-box button{all:initial;position:absolute;left:0;top:0;pointer-events:auto;box-sizing:border-box;min-height:calc(28px*${k});font:600 calc(12px*${k})/1.2 system-ui,-apple-system,"Segoe UI",sans-serif;padding:calc(7px*${k}) calc(10px*${k});border-radius:calc(8px*${k}) calc(8px*${k}) 0 0;transform:translateY(-100%);background:#2457e6;color:#fff;cursor:pointer;white-space:nowrap}#we-mix-box button.is-in{transform:none;border-radius:0 0 calc(8px*${k}) 0}#we-mix-box button[hidden]{display:none}#we-mix-box button span{opacity:.8}` }))
    doc.documentElement.style.setProperty('--we-mix-k', String(1 / scale))
    label = doc.createElement('button')
    label.type = 'button'
    label.append(doc.createTextNode(''), Object.assign(doc.createElement('span'), { textContent: `▲ ${say.bigger}` }))
    box = Object.assign(doc.createElement('div'), { id: 'we-mix-box', hidden: true })
    box.append(label)
    doc.body.append(box)
    const ours = (node) => node === box || box.contains(node)
    const usable = (target) => target instanceof view.Element && target !== doc.body && target !== doc.documentElement && !ours(target)
    // The part under the pointer. One made bigger with the label stays while the pointer is inside it.
    const under = (target) => {
      if (widened && hover && hover.isConnected && hover.contains(target)) return hover
      widened = false
      return partOf(doc, target)
    }
    doc.addEventListener('pointermove', (event) => {
      if (drag) { move(event, true); return }
      // Let go outside the window: no longer a press.
      if (press && event.pointerType === 'mouse' && event.buttons === 0) press = null
      if (press) {
        // A press becomes a drag once it has moved a little; a finger scrolls the page instead.
        if (event.pointerType === 'touch' || Math.hypot(event.clientX - press.x, event.clientY - press.y) < 5) return
        const from = press
        press = null
        begin(event, from.element)
        return
      }
      if (event.pointerType === 'touch' || !usable(event.target)) return
      hover = under(event.target)
      outline()
    }, true)
    doc.documentElement.addEventListener('mouseleave', () => { if (!drag && !press) { hover = null; widened = false; outline() } })
    doc.addEventListener('scroll', outline, true)
    label.addEventListener('pointerdown', (event) => event.stopPropagation())
    label.addEventListener('click', (event) => {
      event.preventDefault()
      event.stopPropagation()
      const element = hover || chosen
      if (!element || !element.parentElement || element.parentElement === doc.body) return
      widened = true
      hover = element.parentElement
      if (chosen) setChosen(hover)
      outline()
    })
    // The other page is only looked at: its links, buttons and forms do nothing here.
    doc.addEventListener('click', (event) => { if (!ours(event.target)) { event.preventDefault(); event.stopPropagation() } }, true)
    doc.addEventListener('submit', (event) => event.preventDefault(), true)
    doc.addEventListener('dragstart', (event) => event.preventDefault(), true)
    doc.addEventListener('pointerdown', (event) => {
      if (event.button !== 0 || !usable(event.target)) return
      if (drag) stop(false)
      hover = under(event.target)
      press = { element: hover, x: event.clientX, y: event.clientY }
      // No text selection and no picture dragging while a part is carried; a finger may still scroll.
      if (event.pointerType !== 'touch') event.preventDefault()
      outline()
    }, true)
    doc.addEventListener('pointerup', (event) => {
      if (drag) { drop(event, true); return }
      if (!press) return
      // Pressed and let go without carrying it anywhere: this part is chosen.
      const from = press
      press = null
      if (event.pointerType === 'touch') hover = null
      setChosen(from.element)
    }, true)
    doc.addEventListener('pointercancel', () => { press = null; if (drag) stop(true) }, true)
    doc.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      if (drag || pending) stop(true)
      else toggle(false)
    }, true)
    fit()
  })

  // ---- Carrying a part across ------------------------------------------------------------------------------------
  let drag = null
  // A part that was let go on the page while its look was still on its way.
  let pending = null
  const sheet = make('style', { id: 'we-mix-css' })
  document.head.append(sheet)
  // A pointer position in this page, from an event inside the other page (shown smaller) or from this page.
  const here = (event, inside) => {
    if (!inside) return { x: event.clientX, y: event.clientY }
    const rect = frame.getBoundingClientRect()
    return { x: rect.left + event.clientX * scale, y: rect.top + event.clientY * scale }
  }
  const clear = (colour) => !colour || colour === 'transparent' || /rgba?\([^)]*,\s*0\s*\)$/.test(colour)

  // The part as it goes onto the page: a copy, without what belonged to the place it came from.
  const copyOf = (element) => {
    const node = document.importNode(element, true)
    for (const one of [node, ...node.querySelectorAll('*')]) {
      for (const name of ['data-we-selected', 'data-we-hover', 'data-we-k', 'contenteditable']) one.removeAttribute(name)
      // Never the owner's own address in a link.
      const link = one.getAttribute('href')
      if (link && (link === data.base || link.startsWith(`${data.base}/`))) one.setAttribute('href', '/')
      if (one.tagName === 'VIDEO' || one.tagName === 'AUDIO') one.removeAttribute('autoplay')
    }
    // Where it was dragged to on the other page, or pinned there, is not where it goes here.
    node.style.removeProperty('translate')
    const view = element.ownerDocument.defaultView
    const own = view.getComputedStyle(element)
    if (own.position === 'fixed' || own.position === 'sticky') node.style.position = 'relative'
    // What it had from the parts around it (and not from the page as a whole, which the server carries): the colour
    // and size of its words. Only what really came down to it: the same as on the element it was in.
    const page = view.getComputedStyle(element.ownerDocument.body)
    const outer = element.parentElement ? view.getComputedStyle(element.parentElement) : page
    for (const name of ['color', 'font-family', 'font-size', 'line-height', 'text-align', 'letter-spacing']) {
      const value = own.getPropertyValue(name)
      if (value === page.getPropertyValue(name) || value !== outer.getPropertyValue(name) || node.style.getPropertyValue(name)) continue
      // A line height in px would hold for a big heading inside too: it is kept as so many times the size of the words.
      const lines = name === 'line-height' && /px$/.test(value) && parseFloat(own.fontSize) ? String(Math.round((parseFloat(value) / parseFloat(own.fontSize)) * 1000) / 1000) : value
      node.style.setProperty(name, lines)
    }
    // A part with no colour of its own under it (also one with only a glow or a picture) stood on the colour of what was around it.
    if (clear(own.backgroundColor)) {
      for (let around = element.parentElement; around; around = around.parentElement) {
        const ground = view.getComputedStyle(around).backgroundColor
        if (!clear(ground)) { node.style.backgroundColor = ground; break }
      }
    }
    if (!node.getAttribute('style')) node.removeAttribute('style')
    return node
  }

  // The part's look, from the server. Nothing is stored until `store` is asked for: only a part that lands keeps it.
  const look = async (from, html, more = {}) => {
    const answer = await fetch(`${data.base}/editor/${data.slug}/mix`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ from, html, ...more }), signal: AbortSignal.timeout ? AbortSignal.timeout(20000) : undefined })
    const got = await answer.json().catch(() => null)
    if (!answer.ok || !got || !got.class) throw Object.assign(new Error('failed'), { large: Boolean(got && got.code === 'large') })
    return got
  }
  // Where the part was: the elements around it, nearest first, and how long a rem was there against here.
  const placeOf = (element) => {
    const around = []
    for (let one = element.parentElement; one && one !== element.ownerDocument.body && around.length < 40; one = one.parentElement) {
      const classes = [...one.classList].filter((name) => name.length <= 200).slice(0, 80)
      around.push({ tag: one.tagName.toLowerCase().replace(/[^a-z0-9-]/g, '') || 'div', ...(classes.length ? { classes } : {}), ...(one.id && one.id.length <= 200 ? { id: one.id } : {}) })
    }
    const there = parseFloat(element.ownerDocument.defaultView.getComputedStyle(element.ownerDocument.documentElement).fontSize)
    const mine = parseFloat(getComputedStyle(document.documentElement).fontSize)
    const rem = there > 0 && mine > 0 ? Math.min(4, Math.max(0.25, there / mine)) : 1
    return { ...(around.length ? { around } : {}), ...(Math.abs(rem - 1) > 0.01 ? { rem } : {}) }
  }
  const carry = (element, ghost) => {
    const one = { from: shown, html: element.outerHTML, place: placeOf(element), node: copyOf(element), ghost, spot: null, ready: false, failed: false, large: element.outerHTML.length > 400000 }
    one.asked = (one.large ? Promise.reject(new Error('large')) : look(one.from, one.html, one.place))
      .then((got) => {
        one.id = got.id
        if (!sheet.textContent.includes(`.${got.class}`)) sheet.textContent += got.css
        one.node.classList.add(got.class)
        one.ready = true
        // Now the part itself is what flies across, looking as it will on the page.
        if (ghost && ghost.isConnected) { ghost.replaceChildren(one.node.cloneNode(true)); ghost.classList.add('we-mix-real') }
      })
      .catch((error) => { one.failed = true; one.large = one.large || Boolean(error && error.large) })
    return one
  }

  function begin(event, element) {
    if (drag) stop(false)
    if (!shown || !element || !element.isConnected) return
    const rect = element.getBoundingClientRect()
    const ghost = make('div', { id: 'we-mix-ghost' }, [make('span', { className: 'we-mix-wait', text: say.loading })])
    ghost.style.width = `${rect.width}px`
    ghost.style.height = `${rect.height}px`
    document.documentElement.append(ghost)
    drag = carry(element, ghost)
    drag.shrink = Math.min(0.5, 380 / Math.max(rect.width, 1))
    ghost.firstChild.style.fontSize = `${Math.round(13 / drag.shrink)}px`
    drag.wide = rect.width >= sourceWidth * 0.6
    document.documentElement.classList.add('we-mix-carrying')
    outline()
    move(event, true)
    const mine = drag
    if (!mine) return
    mine.asked.then(() => { if (mine.failed && drag === mine) { stop(false); tell(mine.large ? say.large : say.failed) } })
    if (!edging) edging = requestAnimationFrame(edge)
  }

  // Where a part would land: beside the part under the pointer. A wide part goes between the page's wide parts.
  const spotAt = (x, y, wide) => {
    const under = document.elementFromPoint(x, y)
    if (!under || isUi(under)) return null
    if (under === document.body || under === document.documentElement) return endOfPage()
    let target = under
    const width = document.body.getBoundingClientRect().width || innerWidth
    // Out of the words and small pieces, up to a block of its own.
    while (target.parentElement && target.parentElement !== document.body) {
      const rect = target.getBoundingClientRect()
      const enough = wide ? rect.width >= width * 0.6 && (target.matches(sectionLike) || rect.height >= 120) : target.matches(sectionLike) || rowLike(target.parentElement) || (rect.height >= 80 && rect.width >= 160)
      if (enough) break
      target = target.parentElement
    }
    // A wrapper that holds one part alone is the same place as that part: go to the outermost.
    while (target.parentElement && target.parentElement !== document.body && target.parentElement.children.length === 1) target = target.parentElement
    // The wrapper of the whole page is no place: the line would be off the screen. Down to what is under the pointer.
    for (;;) {
      const rect = target.getBoundingClientRect()
      if (!(rect.top < 0 && rect.bottom > innerHeight)) break
      const inner = [...target.children].find((child) => { const r = child.getBoundingClientRect(); return !isUi(child) && r.height > 0 && y >= r.top && y <= r.bottom && x >= r.left && x <= r.right })
      if (!inner) break
      target = inner
    }
    const rect = target.getBoundingClientRect()
    const across = !wide && target.parentElement && target.parentElement !== document.body && rowLike(target.parentElement)
    const afterIt = across ? x > rect.left + rect.width / 2 : y > rect.top + rect.height / 2
    return { target, where: afterIt ? 'after' : 'before', across }
  }
  // After the last part of the page, or into a page that has none yet.
  function endOfPage() {
    const { parts, root } = partsOf(document, isUi)
    return parts.length ? { target: parts[parts.length - 1], where: 'after', across: false } : { target: root, where: 'inside', across: false }
  }
  const showLine = (spot) => {
    if (!spot || spot.where === 'inside') { line.hidden = true; return }
    const rect = spot.target.getBoundingClientRect()
    line.hidden = false
    if (spot.across) Object.assign(line.style, { left: `${(spot.where === 'after' ? rect.right : rect.left) - 2}px`, top: `${rect.top}px`, width: '4px', height: `${rect.height}px` })
    else Object.assign(line.style, { left: `${rect.left}px`, top: `${(spot.where === 'after' ? rect.bottom : rect.top) - 2}px`, width: `${rect.width}px`, height: '4px' })
  }

  function move(event, inside, letGo) {
    if (!drag) return
    // The button was let go somewhere this page never heard of (another window, a menu).
    if (!letGo && event.pointerType === 'mouse' && event.buttons === 0) { stop(true); return }
    const at = here(event, inside)
    drag.at = at
    drag.ghost.style.transform = `translate(${at.x + 14}px, ${at.y + 14}px) scale(${drag.shrink})`
    drag.spot = spotAt(at.x, at.y, drag.wide)
    showLine(drag.spot)
  }
  addEventListener('pointermove', (event) => move(event, false))
  // Near the top or bottom edge of the page the page moves along, also while the pointer is held still.
  let edging = 0
  function edge() {
    edging = 0
    if (!drag) return
    const at = drag.at
    if (at && !isUi(document.elementFromPoint(at.x, at.y))) {
      const speed = at.y < 80 ? -Math.ceil((80 - at.y) / 5) : at.y > innerHeight - 120 ? Math.ceil((at.y - (innerHeight - 120)) / 5) : 0
      if (speed) {
        scrollBy({ top: speed, behavior: 'instant' })
        drag.spot = spotAt(at.x, at.y, drag.wide)
        showLine(drag.spot)
      }
    }
    edging = requestAnimationFrame(edge)
  }

  // While the editor is saving, the look is stored after it: that save wrote the page as it was before.
  const saved = async () => {
    const place = document.getElementById('we-edit-status')
    for (let tries = 0; tries < 40 && place && place.dataset.state === 'saving'; tries++) await new Promise((done) => setTimeout(done, 150))
  }
  // Puts a part on the page: its look is stored first, then the editor takes the part.
  async function put(one) {
    await one.asked
    if (one.failed || !one.spot || !one.spot.target.isConnected) return false
    await saved()
    try { await look(one.from, one.html, { ...one.place, id: one.id, store: true }) } catch (error) { one.large = Boolean(error && error.large); return false }
    if (one.given || !one.spot.target.isConnected) return false
    dispatchEvent(new CustomEvent('we-insert', { detail: { node: one.node, target: one.spot.target, where: one.spot.where } }))
    return one.node.isConnected
  }
  const leave = (ghost) => {
    if (!ghost || !ghost.isConnected) return
    if (calm.matches || !ghost.animate) { ghost.remove(); return }
    ghost.animate([{ opacity: getComputedStyle(ghost).opacity }, { opacity: 0 }], { duration: 150, easing: 'cubic-bezier(.23,1,.32,1)' }).onfinish = () => ghost.remove()
  }
  const landed = (node, block) => {
    node.scrollIntoView({ behavior: calm.matches ? 'auto' : 'smooth', block })
    if (!calm.matches && node.animate) node.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 180, easing: 'cubic-bezier(.23,1,.32,1)' })
    // Keys go to this page again, so undo works at once.
    window.focus()
    // On a phone the panel covers half the page: it steps aside so the new part can be seen.
    if (innerWidth <= 760) toggle(false)
    tell(say.done)
  }
  async function finish(one) {
    // One at a time: a part still on its way is given up for the new one.
    if (pending) { pending.given = true; leave(pending.ghost) }
    pending = one
    line.hidden = true
    const ok = await put(one)
    // Given up while it was on its way: stop() has said so already.
    if (one.given) return
    if (pending === one) pending = null
    leave(one.ghost)
    if (ok) landed(one.node, 'nearest')
    else { window.focus(); tell(one.large ? say.large : say.failed) }
  }
  function drop(event, inside) {
    if (!drag) return
    move(event, inside, true)
    const one = drag
    drag = null
    document.documentElement.classList.remove('we-mix-carrying')
    if (!one.spot || one.failed) { leave(one.ghost); line.hidden = true; window.focus(); tell(one.failed ? (one.large ? say.large : say.failed) : say.cancel); return }
    finish(one)
  }
  function stop(aloud) {
    press = null
    document.documentElement.classList.remove('we-mix-carrying')
    line.hidden = true
    const had = drag || pending
    if (drag) { leave(drag.ghost); drag = null }
    // A part still waiting for its look is given up.
    if (pending) { pending.given = true; leave(pending.ghost); pending = null }
    outline()
    if (had) window.focus()
    if (had && aloud) tell(say.cancel)
  }
  addEventListener('pointerup', (event) => drop(event, false))
  addEventListener('pointercancel', () => { if (drag) stop(true) })
  addEventListener('blur', () => { setTimeout(() => { if (drag && document.activeElement !== frame) stop(true) }) })
  addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return
    if (drag || pending) { event.stopPropagation(); stop(true) } else if (!panel.hidden && (panel.contains(document.activeElement) || document.activeElement === opener)) { event.stopPropagation(); toggle(false) }
  }, true)

  // "Add to my page": the chosen part goes after the part that is selected on the page, or to the end of it.
  addPart.addEventListener('click', async () => {
    if (!chosen || !chosen.isConnected || !shown || addPart.disabled) return
    const one = carry(chosen, null)
    const selected = document.querySelector('[data-we-selected]')
    const { parts } = partsOf(document, isUi)
    const top = selected && !isUi(selected) ? parts.find((part) => part === selected || part.contains(selected)) : null
    one.spot = top ? { target: top, where: 'after', across: false } : endOfPage()
    addPart.disabled = true
    addPart.textContent = say.loading
    const ok = await put(one)
    addPart.textContent = say.addPart
    addPart.disabled = !chosen
    if (ok) landed(one.node, 'center')
    else tell(one.large ? say.large : say.failed)
  })
})()
