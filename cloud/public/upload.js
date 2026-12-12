// The drop page (src/files-page.ts): opens a ZIP in the browser, sends photos and fonts, then each HTML file as a page.
;(() => {
  const root = document.getElementById('we-files')
  const base = root.dataset.base
  const mix = Boolean(root.dataset.mix) && parent !== window
  const say = {
    th: { noProject: 'ลิงก์นี้หมดอายุแล้ว ขอให้ AI ส่งโปรเจกต์มาใหม่', reading: 'กำลังอ่านไฟล์…', photo: (n, of) => `กำลังส่งรูปและฟอนต์ ${n}/${of}`, page: (n, of) => `กำลังทำหน้า ${n}/${of}`, done: 'เสร็จแล้ว', noHtml: 'ไม่พบไฟล์ .html ในสิ่งที่วาง', project: 'เปิดโปรเจกต์โค้ดนี้ไม่ได้ (รองรับ React ที่ใช้ Vite และ Next.js) ถ้ามีโฟลเดอร์ dist หรือ build ให้วางโฟลเดอร์นั้นแทน', building: 'กำลังประกอบโปรเจกต์… อาจใช้เวลาสักครู่', buildFailed: (n) => `ประกอบโปรเจกต์ไม่สำเร็จ: ${n}`, built: 'นี่คือโปรเจกต์โค้ด เราเก็บหน้าตาของทุกหน้าไว้ให้แก้ได้ ส่วนที่ทำงานด้วยโค้ด เช่น ล็อกอินหรือฐานข้อมูล ไม่ได้มาด้วย', blank: (n) => `หน้า ${n} ว่างเปล่า จึงข้ามไป (มักเป็นหน้าที่ต้องล็อกอินหรือใช้ฐานข้อมูล)`, tooBig: (n) => `${n} ใหญ่เกินไป จึงข้ามไป`, missing: (n) => `ไม่พบไฟล์ที่หน้าเว็บเรียกใช้: ${n}`, notKept: (n) => `ส่วนที่เอาเข้ามาไม่ได้: ${n}`, needs: 'ไฟล์ที่เลือกยังไม่ครบ เว็บนี้ต้องใช้ไฟล์เหล่านี้ด้วย:', needsHow: 'กด "เลือกโฟลเดอร์" แล้วเลือกโฟลเดอร์ของเว็บทั้งโฟลเดอร์ หรือลากทั้งโฟลเดอร์มาวาง', goOn: 'ทำต่อโดยไม่มีไฟล์เหล่านี้', byCode: 'บางส่วนของเว็บนี้สร้างด้วยโค้ด เช่น เมนูหรือรายการสินค้า อยากแก้แบบไหน?', all: 'แก้ได้ทุกส่วน', allHow: 'ลากและแก้ได้ทั้งหน้า แต่โค้ดจะหยุดทำงาน เช่น ตะกร้าสินค้าจะกดไม่ได้', keep: 'ให้โค้ดทำงานต่อ', keepHow: 'ตะกร้าและเมนูยังทำงาน แต่ส่วนที่โค้ดสร้างจะแก้ไม่ได้', noLook: (n) => `หน้า ${n} วาดตัวเองในเบราว์เซอร์นี้ไม่ได้ หน้าตาอาจไม่ครบในตัวแก้ ลองใช้ Chrome หรือ Edge`, still: (n) => `หน้า ${n} ใหญ่เกินกว่าที่โค้ดของมันจะทำงานบนเว็บได้ จึงจะแสดงแบบนิ่ง ๆ (ปุ่มหรือเมนูที่ใช้โค้ดจะไม่ขยับ)`, failed: 'ทำไม่สำเร็จ', large: 'หน้านี้ใหญ่เกินไป', empty: 'หน้านี้ว่าง', zip: 'เปิดไฟล์ ZIP นี้ไม่ได้' },
    de: { noProject: 'Dieser Link gilt nicht mehr. Bitten Sie die KI, das Projekt neu zu senden.', reading: 'Dateien werden gelesen…', photo: (n, of) => `Bilder und Schriften ${n}/${of}`, page: (n, of) => `Seite ${n}/${of}`, done: 'Fertig', noHtml: 'Keine .html-Datei gefunden.', project: 'Dieses Code-Projekt lässt sich nicht öffnen (es gehen React mit Vite und Next.js). Wenn es einen Ordner dist oder build gibt, legen Sie den ab.', building: 'Das Projekt wird gebaut… Das kann etwas dauern.', buildFailed: (n) => `Das Projekt ließ sich nicht bauen: ${n}`, built: 'Das ist ein Code-Projekt. Sie können das Aussehen jeder Seite bearbeiten; was durch Code geht, etwa Anmeldung oder Datenbank, kommt nicht mit.', blank: (n) => `Die Seite ${n} ist leer und wurde ausgelassen (meist braucht sie eine Anmeldung oder Datenbank).`, tooBig: (n) => `${n} ist zu groß und wurde ausgelassen`, missing: (n) => `Diese Datei fehlt: ${n}`, notKept: (n) => `Nicht übernommen: ${n}`, needs: 'Es fehlen noch Dateien. Diese Website braucht auch:', needsHow: 'Klicken Sie auf „Ordner wählen“ und nehmen Sie den ganzen Ordner der Website, oder ziehen Sie ihn hierher.', goOn: 'Ohne diese Dateien weiter', byCode: 'Teile dieser Website entstehen durch Code, zum Beispiel Menü oder Produkte. Was möchten Sie?', all: 'Alles bearbeiten', allHow: 'Sie können die ganze Seite ändern, aber der Code hört auf: ein Warenkorb zum Beispiel geht dann nicht.', keep: 'Code behalten', keepHow: 'Warenkorb und Menü gehen weiter, aber was der Code macht, lässt sich nicht ändern.', noLook: (n) => `Die Seite ${n} konnte sich in diesem Browser nicht zeichnen; im Editor kann etwas vom Aussehen fehlen. Versuchen Sie Chrome oder Edge.`, still: (n) => `Die Seite ${n} ist zu groß, als dass ihr Code auf der Website laufen könnte; sie bleibt still (Knöpfe oder Menüs mit Code bewegen sich nicht).`, failed: 'Das hat nicht geklappt', large: 'Diese Seite ist zu groß', empty: 'Diese Seite ist leer', zip: 'Dieses ZIP lässt sich nicht öffnen' },
    en: { noProject: 'This link no longer works. Ask the AI to send the project again.', reading: 'Reading the files…', photo: (n, of) => `Sending photos and fonts ${n}/${of}`, page: (n, of) => `Making page ${n}/${of}`, done: 'Done', noHtml: 'There is no .html file in what you dropped.', project: 'This code project cannot be opened (React with Vite and Next.js can). If it has a dist or build folder, drop that one.', building: 'Building the project… This can take a moment.', buildFailed: (n) => `The project could not be built: ${n}`, built: 'This is a code project. You can edit the look of every page; what works by code, such as logins or a database, does not come along.', blank: (n) => `The page ${n} is empty and was left out (usually it needs a login or a database).`, tooBig: (n) => `${n} is too large and was left out`, missing: (n) => `A file the page uses is missing: ${n}`, notKept: (n) => `Could not be brought in: ${n}`, needs: 'Some files are not here yet. This website also needs:', needsHow: 'Click "Choose a folder" and take the whole folder of the website, or drag that folder here.', goOn: 'Go on without them', byCode: 'Code makes some parts of this website, such as its menu or products. What do you want?', all: 'Edit everything', allHow: 'You can change the whole page, but its code stops: a cart, for example, will not work.', keep: 'Keep the code working', keepHow: 'The cart and menu keep working, but the parts made by code cannot be changed.', noLook: (n) => `The page ${n} could not draw itself in this browser, so part of its look may be missing in the editor. Try Chrome or Edge.`, still: (n) => `The page ${n} is too large for its code to run on the website, so it stays still (buttons or menus made by code will not move).`, failed: 'That did not work', large: 'This page is too large', empty: 'This page is empty', zip: 'This ZIP cannot be opened' },
  }[root.dataset.lang]
  const status = (text) => { document.getElementById('up-status').textContent = text }
  const notes = document.getElementById('up-notes')
  const note = (text) => { if ([...notes.children].some((li) => li.textContent === text)) return; const li = document.createElement('li'); li.textContent = text; notes.append(li) }

  // ---- ZIP: the list of files is at the end of it ----
  async function unzip(file) {
    const bytes = new Uint8Array(await file.arrayBuffer())
    const view = new DataView(bytes.buffer)
    let end = bytes.length - 22
    while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--
    if (end < 0) throw new Error(say.zip)
    const found = []
    let at = view.getUint32(end + 16, true)
    let total = 0
    for (let left = view.getUint16(end + 10, true); left > 0 && found.length < 2000; left--) {
      if (view.getUint32(at, true) !== 0x02014b50) throw new Error(say.zip)
      const method = view.getUint16(at + 10, true)
      const size = view.getUint32(at + 20, true)
      const full = view.getUint32(at + 24, true)
      const nameLength = view.getUint16(at + 28, true)
      const name = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nameLength))
      const local = view.getUint32(at + 42, true)
      at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true)
      total += full
      if (name.endsWith('/') || full > 120_000_000 || total > 300_000_000) continue
      const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true)
      const part = bytes.subarray(start, start + size)
      if (method !== 0 && method !== 8) continue
      const blob = method === 0 ? new Blob([part]) : await new Response(new Blob([part]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).blob()
      found.push({ blob, path: name })
    }
    return found
  }

  async function dropped(list) {
    const files = []
    for (const { file, path } of list) {
      if (/\.zip$/i.test(file.name)) files.push(...(await unzip(file)))
      else files.push({ blob: file, path })
    }
    return files
  }

  // Files and folders dragged from the computer.
  async function fromDrop(data) {
    const out = []
    const walk = async (entry, path) => {
      if (entry.isFile) out.push({ file: await new Promise((yes, no) => entry.file(yes, no)), path })
      else {
        const reader = entry.createReader()
        for (;;) {
          const some = await new Promise((yes, no) => reader.readEntries(yes, no))
          if (!some.length) break
          for (const one of some) if (!/^(node_modules|\.git)$/.test(one.name)) await walk(one, `${path}/${one.name}`)
        }
      }
    }
    const entries = [...data.items].map((item) => item.webkitGetAsEntry?.()).filter(Boolean)
    const plain = [...data.files]
    if (!entries.length) return plain.map((file) => ({ file, path: file.name }))
    for (const entry of entries) await walk(entry, entry.name)
    return out
  }

  // A photo over the limit is made smaller here; the server keeps at most 1 MB per file.
  async function smaller(blob) {
    if (blob.size <= 1_000_000) return blob
    const picture = await createImageBitmap(blob).catch(() => null)
    if (!picture) return null
    for (const [width, quality] of [[2000, 0.85], [1600, 0.8], [1200, 0.75], [900, 0.7]]) {
      const scale = Math.min(1, width / picture.width)
      const canvas = document.createElement('canvas')
      canvas.width = Math.round(picture.width * scale)
      canvas.height = Math.round(picture.height * scale)
      canvas.getContext('2d').drawImage(picture, 0, 0, canvas.width, canvas.height)
      const made = await new Promise((yes) => canvas.toBlob(yes, 'image/webp', quality))
      if (made && made.size <= 1_000_000) return made
    }
    return null
  }

  const relative = (from, reference) => {
    if (!reference || /^([a-z][a-z0-9+.-]*:|\/\/|#)/i.test(reference.trim())) return null
    try { return decodeURIComponent(new URL(reference, `http://files.invalid/${from.split('/').map(encodeURIComponent).join('/')}`).pathname.slice(1)) } catch { return null }
  }

  // Lets the page draw itself once, in a caged frame, so the look its code makes (Tailwind's, for example) can be kept.
  async function caged(address, ready, message, answer, limit) {
    const frame = document.createElement('iframe')
    frame.setAttribute('sandbox', 'allow-scripts')
    frame.className = 'up-room'
    frame.src = address
    if (message.tall) frame.style.height = '24000px'
    const said = new Promise((yes) => {
      const hear = (event) => {
        if (event.source !== frame.contentWindow) return
        if (ready && event.data?.type === ready) return frame.contentWindow.postMessage(message, '*')
        if (event.data?.type !== answer) return
        removeEventListener('message', hear)
        yes(event.data)
      }
      addEventListener('message', hear)
      setTimeout(() => { removeEventListener('message', hear); yes(null) }, limit)
    })
    if (!ready) frame.addEventListener('load', () => frame.contentWindow?.postMessage(message, '*'), { once: true })
    document.body.append(frame)
    const result = await said
    frame.remove()
    return result
  }

  // A code project becomes pages in a caged room of this browser (build-room.js).
  async function buildProject(all) {
    const files = {}
    for (const { blob, path } of all) if (/\.([cm]?[jt]sx?|json|css|s[ac]ss|html?)$/i.test(path) && blob.size < 1_500_000 && !/(^|\/)(package-lock\.json|bun\.lock|pnpm-lock)/.test(path)) files[path] = await blob.text()
    const made = await caged('/build-room', 'we-build-ready', { type: 'we-build', files, names: all.map(({ path }) => path) }, 'we-built', 120000)
    if (!made || made.error === 'kind') throw new Error(say.project)
    if (made.error || !Array.isArray(made.pages)) throw new Error(say.buildFailed(made.text ?? ''))
    return made.pages.filter((page) => typeof page?.html === 'string' && typeof page.route === 'string')
  }

  async function draw(page, js, url) {
    const doc = new DOMParser().parseFromString(page.html, 'text/html')
    const scripts = [...doc.querySelectorAll('script')]
    if (!scripts.length) return undefined
    for (const script of scripts) {
      const at = relative(page.path, script.getAttribute('src'))
      // As an address of its own, a script keeps its place in the order (defer, for example).
      if (at !== null && js[at] !== undefined) script.setAttribute('src', `data:text/javascript;charset=utf-8,${encodeURIComponent(js[at])}`)
    }
    ;[...doc.querySelectorAll('*')].forEach((node, index) => node.setAttribute('data-we-o', String(index)))
    doc.querySelectorAll('style').forEach((style) => style.setAttribute('data-we-had', ''))
    // Libraries that watch scrolling only show what is on the screen, so for them the screen is as tall as the page.
    const tall = /\baos\b|scrolltrigger|wow(\.min)?\.js|scrollreveal/i.test(page.html)
    const drawn = await caged('/draw-room', null, { type: 'we-draw', html: `<!doctype html>${doc.documentElement.outerHTML}`, tall, url }, 'we-drawn', 25000)
    if (!drawn || typeof drawn.css !== 'string' || typeof drawn.html !== 'string') return null
    const made = new DOMParser().parseFromString(drawn.html, 'text/html')
    made.querySelectorAll('style[type="text/tailwindcss"]').forEach((node) => node.remove())
    // Parts the page's code only shows later: they are shown in the editor too, with the look they got.
    const before = new DOMParser().parseFromString(page.html, 'text/html')
    const originals = [...before.querySelectorAll('*')]
    let shown = false
    for (const node of made.querySelectorAll('[data-we-o]')) {
      if (!tall && !node.closest('[data-we-seen]')) continue
      const original = originals[Number(node.getAttribute('data-we-o'))]
      if (!original || original.tagName !== node.tagName || /^(html|body|head)$/i.test(node.tagName)) continue
      for (const name of ['class', 'style']) {
        if ((node.getAttribute(name) ?? '') === (original.getAttribute(name) ?? '')) continue
        original.setAttribute(name, node.getAttribute(name) ?? '')
        shown = true
      }
    }
    const open = shown ? `<!doctype html>${before.documentElement.outerHTML}` : ''
    // Style sheets the code wrote come separately (css).
    made.querySelectorAll('style:not([data-we-had])').forEach((node) => node.remove())
    const byCode = [...made.querySelectorAll('[data-by-code]')].some((node) => node.textContent.trim() || node.matches('img, svg, picture, canvas') || node.querySelector('img, svg'))
    // To edit everything: the page as it looks, without its code.
    const still = made.documentElement.cloneNode(true)
    still.querySelectorAll('*').forEach((node) => { node.removeAttribute('data-by-code'); for (const { name } of [...node.attributes]) if (/^on/i.test(name)) node.removeAttribute(name) })
    // To keep the code: the same look, with the page's own scripts back in their order.
    for (const script of new DOMParser().parseFromString(page.html, 'text/html').querySelectorAll('script')) made.body.append(made.importNode(script, true))
    return { css: drawn.css.slice(0, 1_000_000), blank: !drawn.text && !made.body.querySelector('img, svg'), byCode, open, kept: `<!doctype html>${made.documentElement.outerHTML}`, still: `<!doctype html>${still.outerHTML}` }
  }

  const slugOf = (path, taken) => {
    const reserved = ['account', 'admin', 'api', 'cart', 'data', 'checkout', 'form', 'frame', 'order', 'product', 'stripe', 'login', 'logout', 'media', 'owner', 'reset', 'setup', 'signup', 'mcp', 'fonts', 'robots', 'sitemap']
    let slug = path.replace(/\.html?$/i, '').replace(/(^|\/)index$/i, '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50).replace(/-+$/, '') || 'page'
    if (reserved.includes(slug)) slug = `${slug}-page`
    let free = slug
    for (let n = 2; taken.has(free); n++) free = `${slug}-${n}`
    taken.add(free)
    return free
  }

  // A question, with one big button for each answer.
  const ask = (question, list, answers) =>
    new Promise((yes) => {
      const box = document.getElementById('up-ask')
      const make = (tag, text, className) => { const node = document.createElement(tag); node.textContent = text; if (className) node.className = className; return node }
      const items = document.createElement('ul')
      for (const one of list) items.append(make('li', one))
      box.replaceChildren(make('strong', question), items, ...answers.map(([value, label, how]) => {
        const button = make('button', '', 'up-answer')
        button.type = 'button'
        button.append(make('b', label), make('small', how))
        button.addEventListener('click', () => { box.hidden = true; yes(value) })
        return button
      }))
      box.hidden = false
      box.scrollIntoView({ block: 'center', behavior: 'smooth' })
    })

  // The files a page names that are not here. A file of the same name elsewhere among them stands in.
  function missingFrom(all) {
    const here = new Set(all.map(({ path }) => path))
    const wanted = new Set()
    return Promise.all(all.filter(({ path }) => /\.html?$/i.test(path)).map(async ({ blob, path }) => {
      const doc = new DOMParser().parseFromString(await blob.text(), 'text/html')
      for (const node of doc.querySelectorAll('script[src], img[src], link[rel~="stylesheet"][href]')) {
        const at = relative(path, node.getAttribute('src') ?? node.getAttribute('href'))
        if (at && !here.has(at)) wanted.add(at)
      }
    })).then(() => {
      for (const at of [...wanted]) {
        const same = all.filter(({ path }) => path.split('/').pop() === at.split('/').pop())
        if (same.length === 1) { all.push({ blob: same[0].blob, path: at }); wanted.delete(at) }
      }
      return [...wanted]
    })
  }

  let busy = false
  // Files dropped earlier that still wait for the rest of their website.
  let waiting = null
  async function bring(files, goOn = false) {
    if (busy) return
    busy = true
    document.getElementById('up-ask').hidden = true
    notes.replaceChildren()
    document.getElementById('up-open').hidden = true
    try {
      status(say.reading)
      let all = (await files).filter(({ path }) => !/(^|\/)(__MACOSX|node_modules|\.git)\/|(^|\/)\.[^/]+$/.test(path)).map((file) => ({ ...file, path: file.path.replace(/^\/+/, '') }))
      const isHtml = (path) => /\.html?$/i.test(path)
      let project = false
      // Files without a page belong to the pages dropped before; new pages start over.
      if (waiting && !goOn && !all.some(({ path }) => isHtml(path))) all = [...waiting, ...all]
      waiting = null
      if (all.some(({ path }) => /(^|\/)package\.json$/.test(path))) {
        // A code project: its built folder, if it is in there, is a ready website.
        const built = all.map(({ path }) => /^(.*?(?:^|\/)(?:dist|build|out))\/index\.html$/.exec(path)?.[1]).find(Boolean)
        if (built) all = all.filter(({ path }) => path.startsWith(`${built}/`))
        else project = true
      }
      if (!project && !all.some(({ path }) => isHtml(path))) {
        // Only videos: they get a page of their own to start from.
        const films = all.filter(({ path }) => window.weVideo.isVideo(path))
        if (!films.length) throw new Error(say.noHtml)
        const tag = films.map(({ path }) => `<video src="${path.split('/').map(encodeURIComponent).join('/')}" controls playsinline preload="metadata" style="display:block;width:100%;max-width:960px;height:auto;margin:40px auto;border-radius:12px"></video>`).join('')
        all = [...films, { blob: new Blob([`<!doctype html><html><head><meta charset="utf-8"><title>Video</title></head><body style="margin:0;padding:20px;font-family:Arial,sans-serif">${tag}</body></html>`]), path: 'index.html' }]
      }
      // The folder everything is in is not part of the addresses.
      for (;;) {
        const first = all[0].path.split('/')
        if (first.length < 2 || !all.every(({ path }) => path.startsWith(`${first[0]}/`))) break
        all = all.map((file) => ({ ...file, path: file.path.slice(first[0].length + 1) }))
      }
      // Pages a code project was built into, by the address each is drawn at.
      const routes = {}
      if (project) {
        const root = all.map(({ path }) => /^(.*\/)?package\.json$/.exec(path)?.[1] ?? null).filter((one) => one !== null).sort((a, b) => a.length - b.length)[0] ?? ''
        all = all.filter(({ path }) => path.startsWith(root)).map((file) => ({ ...file, path: file.path.slice(root.length) }))
        status(say.building)
        const pages = await buildProject(all)
        // What is in "public" is found at the top of the website.
        all = all.filter(({ path }) => /\.(png|jpe?g|gif|webp|svg|woff2?|ttf|otf|avif|bmp|mp4|m4v|mov|webm)$/i.test(path)).flatMap((file) => (/^public\//.test(file.path) ? [file, { ...file, path: file.path.slice(7) }] : [file]))
        for (const { html, route } of pages) {
          const path = route === '/' ? 'index.html' : `${route.slice(1)}.html`
          routes[path] = route
          all.push({ blob: new Blob([html]), path })
        }
        note(say.built)
      }
      const missing = project ? [] : await missingFrom(all)
      if (missing.length && !goOn) {
        waiting = all
        status('')
        ask(`${say.needs}`, [...missing.slice(0, 12), ...(missing.length > 12 ? ['…'] : [])], [['on', say.goOn, '']]).then(() => { const held = waiting; waiting = null; if (held) bring(Promise.resolve(held), true) })
        const how = document.createElement('p')
        how.textContent = say.needsHow
        document.querySelector('#up-ask ul').after(how)
        return
      }
      const text = {}
      const assets = {}
      const media = all.filter(({ path }) => /\.(png|jpe?g|gif|webp|svg|woff2?|ttf|otf|avif|bmp|ico|mp4|m4v|mov|webm)$/i.test(path))
      for (const { blob, path } of all) if (/\.(html?|css|js|mjs)$/i.test(path)) text[path] = await blob.text()
      for (const [index, { blob, path }] of media.entries()) {
        status(say.photo(index + 1, media.length))
        const twinFilm = window.weVideo.isVideo(path) && media.slice(0, index).find((one) => one.blob === blob)
        if (twinFilm && assets[twinFilm.path]) { assets[path] = assets[twinFilm.path]; continue }
        if (window.weVideo.isVideo(path)) {
          try { assets[path] = await window.weVideo.send(blob, path.split('/').pop(), `${base}/editor/home/video`, Number(root.dataset.video), root.dataset.lang, status) } catch (error) { note(`${path}: ${error.message}`) }
          continue
        }
        let ready = /\.(avif|bmp|ico)$/i.test(path) ? null : await smaller(blob)
        if (!ready && /\.(avif|bmp)$/i.test(path)) {
          const picture = await createImageBitmap(blob).catch(() => null)
          if (picture) { const canvas = document.createElement('canvas'); canvas.width = picture.width; canvas.height = picture.height; canvas.getContext('2d').drawImage(picture, 0, 0); ready = await smaller(await new Promise((yes) => canvas.toBlob(yes, 'image/png'))) }
        }
        if (!ready) { if (!/\.ico$/i.test(path)) note(say.tooBig(path)); continue }
        const twin = media.slice(0, index).find((one) => one.blob === blob)
        if (twin && assets[twin.path]) { assets[path] = assets[twin.path]; continue }
        const form = new FormData()
        form.append('file', ready, path.slice(-110))
        const answer = await fetch(`${base}/editor/home/add-file`, { method: 'POST', body: form })
        const said = await answer.json().catch(() => ({}))
        if (said.url) assets[path] = said.url
        else note(`${path}: ${said.error || say.failed}`)
      }
      const of = (pattern) => Object.fromEntries(Object.entries(text).filter(([path]) => pattern.test(path)))
      const [css, js] = [of(/\.css$/i), of(/\.m?js$/i)]
      const htmls = Object.keys(text).filter(isHtml).sort((a, b) => a.split('/').length - b.split('/').length || (/^index\.html?$/i.test(b) ? 1 : 0) - (/^index\.html?$/i.test(a) ? 1 : 0) || a.localeCompare(b)).slice(0, 60)
      const home = htmls.find((path) => /^index\.html?$/i.test(path)) ?? htmls[0]
      // For "Mix websites" nothing that is there may be replaced: every page gets a free address of its own.
      const taken = new Set(['home', ...(mix ? await fetch(`${base}/editor/home/mix`).then((answer) => answer.json()).then((said) => said.slugs ?? []) : [])])
      const pages = Object.fromEntries(htmls.map((path) => [path, path === home && !mix ? 'home' : slugOf(mix ? `mix-${path === home ? (/<title[^>]*>([^<]{1,60})/i.exec(text[path])?.[1] ?? 'website') : path}` : path, taken)]))
      const added = []
      let made = 0
      const looks = {}
      for (const [index, path] of htmls.entries()) {
        status(say.page(index + 1, htmls.length))
        looks[path] = await draw({ path, html: text[path] }, js, routes[path])
        if (looks[path] === null) note(say.noLook(path))
      }
      // A project has no code of its own left, so there is nothing to choose.
      const choice = project ? 'all' : Object.values(looks).some((look) => look?.byCode) ? await ask(say.byCode, [], [['all', say.all, say.allHow], ['keep', say.keep, say.keepHow]]) : 'keep'
      for (const [index, path] of htmls.entries()) {
        status(say.page(index + 1, htmls.length))
        const drawn = looks[path]
        if (project && (!drawn || drawn.blank)) { note(say.blank(path)); continue }
        const page = { path, html: drawn?.byCode || project ? (choice === 'all' ? drawn.still : drawn.kept) : drawn?.open || text[path] }
        // Only what this page uses travels with it.
        // A project page keeps the app it was built into, so the website can run it behind the page (we-live.js).
        const app = project && text[path].length <= 1_200_000 ? { app: text[path], route: routes[path] } : project ? { route: routes[path] } : {}
        if (project && !app.app) note(say.still(path))
        const uses = (names) => Object.fromEntries(Object.entries(names).filter(([name]) => Object.keys(css).some((sheet) => css[sheet].includes(name.split('/').pop())) || Object.keys(js).some((script) => js[script].includes(name.split('/').pop())) || page.html.includes(name.split('/').pop()) || page.html.includes(encodeURI(name.split('/').pop()))))
        const answer = await fetch(`${base}/editor/${pages[path]}/add-page`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ assets, css: uses(css), drawnCss: drawn?.css ?? '', html: page.html, js: project || (drawn?.byCode && choice === 'all') ? {} : uses(js), pages, path, slug: pages[path], ...(mix ? { hidden: true } : app) }) })
        const said = await answer.json().catch(() => ({}))
        if (!said.ok) { note(`${path}: ${answer.status === 413 || said.error === 'large' ? say.large : say[said.error] || said.error || say.failed}`); continue }
        made++
        added.push(said.slug)
        for (const name of said.missing ?? []) note(say.missing(name))
        if (said.notKept?.length) note(say.notKept(said.notKept.join(', ')))
      }
      if (!made) throw new Error(say.failed)
      status(say.done)
      if (mix) { parent.postMessage({ type: 'we-mix-added', slugs: added, notes: [...notes.children].map((li) => li.textContent).slice(0, 5) }, location.origin); return }
      if (notes.children.length) document.getElementById('up-open').hidden = false
      else location.href = `${base}/editor/home`
    } catch (error) {
      status(String(error.message || error))
    } finally {
      busy = false
    }
  }

  // A React or Next.js project an AI sent through the MCP (send_code_project): built here, as if it had been dropped.
  if (root.dataset.project) {
    bring(
      fetch(`${base}/files/project/${root.dataset.project}`).then(async (answer) => {
        if (!answer.ok) throw new Error(say.noProject)
        const { files, photos } = await answer.json()
        const bytes = (data) => Uint8Array.from(atob(data), (c) => c.charCodeAt(0))
        return [
          ...Object.entries(files ?? {}).map(([path, text]) => ({ blob: new Blob([text]), path })),
          ...Object.entries(photos ?? {}).map(([path, data]) => ({ blob: new Blob([bytes(data)]), path })),
        ]
      }),
    )
  }

  // tktf.at's own page holds this one for people who try web-end there, and hands over what they dropped.
  if (parent !== window) {
    addEventListener('message', (event) => {
      if (event.source !== parent || event.origin !== 'https://tktf.at' || event.data?.type !== 'we-files' || !Array.isArray(event.data.files)) return
      const list = event.data.files.filter((one) => one?.file instanceof Blob && typeof one.path === 'string').slice(0, 2000)
      if (list.length) bring(dropped(list.map(({ file, path }) => ({ file: file instanceof File ? file : new File([file], path.split('/').pop()), path }))))
    })
    parent.postMessage({ type: 'we-files-ready' }, 'https://tktf.at')
  }

  const zone = document.getElementById('up-drop')
  for (const name of ['dragenter', 'dragover']) addEventListener(name, (event) => { event.preventDefault(); zone.classList.add('is-over') })
  addEventListener('dragleave', (event) => { if (!event.relatedTarget) zone.classList.remove('is-over') })
  addEventListener('drop', (event) => { event.preventDefault(); zone.classList.remove('is-over'); if (event.dataTransfer) bring(fromDrop(event.dataTransfer).then(dropped)) })
  for (const id of ['up-file', 'up-folder']) document.getElementById(id).addEventListener('change', (event) => { const list = [...event.target.files].map((file) => ({ file, path: file.webkitRelativePath || file.name })); event.target.value = ''; if (list.length) bring(dropped(list)) })
  document.getElementById('up-go').addEventListener('click', () => {
    // A chat's code often comes wrapped in ``` marks; only what is between them is the page.
    const raw = document.getElementById('up-code').value.trim()
    const code = /```(?:html)?\s*\n([\s\S]*?)\n```/i.exec(raw)?.[1] ?? raw
    if (code) bring(Promise.resolve([{ blob: new Blob([code]), path: 'index.html' }]))
  })
})()
