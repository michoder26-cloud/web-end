// The drop page (src/files-page.ts): opens a ZIP in the browser, sends photos and fonts, then each HTML file as a page.
;(() => {
  const root = document.getElementById('we-files')
  const base = root.dataset.base
  const say = {
    th: { reading: 'กำลังอ่านไฟล์…', photo: (n, of) => `กำลังส่งรูปและฟอนต์ ${n}/${of}`, page: (n, of) => `กำลังทำหน้า ${n}/${of}`, done: 'เสร็จแล้ว', noHtml: 'ไม่พบไฟล์ .html ในสิ่งที่วาง', project: 'นี่คือโปรเจกต์โค้ด (มี package.json) ที่ต้อง build ก่อน ตอนนี้ยังเปิดไม่ได้ ให้วางโฟลเดอร์ dist หรือ build แทน', tooBig: (n) => `${n} ใหญ่เกินไป จึงข้ามไป`, missing: (n) => `ไม่พบไฟล์ที่หน้าเว็บเรียกใช้: ${n}`, notKept: (n) => `ส่วนที่เอาเข้ามาไม่ได้: ${n}`, drawn: (n) => `หน้า ${n} สร้างเนื้อหาด้วยโค้ด จึงเก็บแบบภาพที่วาดเสร็จแล้ว ปุ่มที่ทำงานด้วยโค้ดจะไม่ทำงาน`, noLook: (n) => `หน้า ${n} วาดตัวเองในเบราว์เซอร์นี้ไม่ได้ หน้าตาอาจไม่ครบในตัวแก้ ลองใช้ Chrome หรือ Edge`, failed: 'ทำไม่สำเร็จ', large: 'หน้านี้ใหญ่เกินไป', empty: 'หน้านี้ว่าง', zip: 'เปิดไฟล์ ZIP นี้ไม่ได้' },
    de: { reading: 'Dateien werden gelesen…', photo: (n, of) => `Bilder und Schriften ${n}/${of}`, page: (n, of) => `Seite ${n}/${of}`, done: 'Fertig', noHtml: 'Keine .html-Datei gefunden.', project: 'Das ist ein Code-Projekt (mit package.json), das erst gebaut werden muss. Legen Sie stattdessen den Ordner dist oder build ab.', tooBig: (n) => `${n} ist zu groß und wurde ausgelassen`, missing: (n) => `Diese Datei fehlt: ${n}`, notKept: (n) => `Nicht übernommen: ${n}`, drawn: (n) => `Die Seite ${n} wird von Code gezeichnet. Sie wurde so übernommen, wie sie aussieht; Funktionen aus Code gehen nicht.`, noLook: (n) => `Die Seite ${n} konnte sich in diesem Browser nicht zeichnen; im Editor kann etwas vom Aussehen fehlen. Versuchen Sie Chrome oder Edge.`, failed: 'Das hat nicht geklappt', large: 'Diese Seite ist zu groß', empty: 'Diese Seite ist leer', zip: 'Dieses ZIP lässt sich nicht öffnen' },
    en: { reading: 'Reading the files…', photo: (n, of) => `Sending photos and fonts ${n}/${of}`, page: (n, of) => `Making page ${n}/${of}`, done: 'Done', noHtml: 'There is no .html file in what you dropped.', project: 'This is a code project (it has a package.json) that must be built first. Drop its dist or build folder instead.', tooBig: (n) => `${n} is too large and was left out`, missing: (n) => `A file the page uses is missing: ${n}`, notKept: (n) => `Could not be brought in: ${n}`, drawn: (n) => `The page ${n} is drawn by code. It was kept the way it looks; things that work by code will not.`, noLook: (n) => `The page ${n} could not draw itself in this browser, so part of its look may be missing in the editor. Try Chrome or Edge.`, failed: 'That did not work', large: 'This page is too large', empty: 'This page is empty', zip: 'This ZIP cannot be opened' },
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
      if (name.endsWith('/') || full > 20_000_000 || total > 200_000_000) continue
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
  async function draw(page, js) {
    const doc = new DOMParser().parseFromString(page.html, 'text/html')
    const scripts = [...doc.querySelectorAll('script')]
    if (!scripts.length) return undefined
    for (const script of scripts) {
      const at = relative(page.path, script.getAttribute('src'))
      if (at !== null && js[at] !== undefined) { script.removeAttribute('src'); script.textContent = js[at].replace(/<\/script/gi, '<\\/script') }
    }
    doc.querySelectorAll('style').forEach((style) => style.setAttribute('data-we-had', ''))
    const frame = document.createElement('iframe')
    frame.setAttribute('sandbox', 'allow-scripts')
    frame.className = 'up-room'
    frame.src = '/draw-room'
    const answer = new Promise((yes) => {
      const hear = (event) => { if (event.source !== frame.contentWindow || event.data?.type !== 'we-drawn') return; removeEventListener('message', hear); yes(event.data) }
      addEventListener('message', hear)
      setTimeout(() => { removeEventListener('message', hear); yes(null) }, 12000)
    })
    const ready = new Promise((yes) => frame.addEventListener('load', yes, { once: true }))
    document.body.append(frame)
    await ready
    frame.contentWindow.postMessage({ type: 'we-draw', html: `<!doctype html>${doc.documentElement.outerHTML}` }, '*')
    const drawn = await answer
    frame.remove()
    if (!drawn || typeof drawn.css !== 'string' || typeof drawn.html !== 'string') return null
    const words = doc.body.cloneNode(true)
    words.querySelectorAll('script, style, template, noscript').forEach((node) => node.remove())
    return { css: drawn.css.slice(0, 1_000_000), html: drawn.html, byCode: words.textContent.trim().length < 40 && drawn.text > 80 }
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

  let busy = false
  async function bring(files) {
    if (busy) return
    busy = true
    notes.replaceChildren()
    document.getElementById('up-open').hidden = true
    try {
      status(say.reading)
      let all = (await files).filter(({ path }) => !/(^|\/)(__MACOSX|node_modules|\.git)\/|(^|\/)\.[^/]+$/.test(path)).map((file) => ({ ...file, path: file.path.replace(/^\/+/, '') }))
      const isHtml = (path) => /\.html?$/i.test(path)
      if (all.some(({ path }) => /(^|\/)package\.json$/.test(path))) {
        // A code project: its built folder, if it is in there, is a ready website.
        const built = all.map(({ path }) => /^(.*?(?:^|\/)(?:dist|build|out))\/index\.html$/.exec(path)?.[1]).find(Boolean)
        if (!built) throw new Error(say.project)
        all = all.filter(({ path }) => path.startsWith(`${built}/`))
      }
      if (!all.some(({ path }) => isHtml(path))) throw new Error(say.noHtml)
      // The folder everything is in is not part of the addresses.
      for (;;) {
        const first = all[0].path.split('/')
        if (first.length < 2 || !all.every(({ path }) => path.startsWith(`${first[0]}/`))) break
        all = all.map((file) => ({ ...file, path: file.path.slice(first[0].length + 1) }))
      }
      const text = {}
      const assets = {}
      const media = all.filter(({ path }) => /\.(png|jpe?g|gif|webp|svg|woff2?|ttf|otf|avif|bmp|ico)$/i.test(path))
      for (const { blob, path } of all) if (/\.(html?|css|js|mjs)$/i.test(path)) text[path] = await blob.text()
      for (const [index, { blob, path }] of media.entries()) {
        status(say.photo(index + 1, media.length))
        let ready = /\.(avif|bmp|ico)$/i.test(path) ? null : await smaller(blob)
        if (!ready && /\.(avif|bmp)$/i.test(path)) {
          const picture = await createImageBitmap(blob).catch(() => null)
          if (picture) { const canvas = document.createElement('canvas'); canvas.width = picture.width; canvas.height = picture.height; canvas.getContext('2d').drawImage(picture, 0, 0); ready = await smaller(await new Promise((yes) => canvas.toBlob(yes, 'image/png'))) }
        }
        if (!ready) { if (!/\.ico$/i.test(path)) note(say.tooBig(path)); continue }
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
      const taken = new Set(['home'])
      const pages = Object.fromEntries(htmls.map((path) => [path, path === home ? 'home' : slugOf(path, taken)]))
      let made = 0
      for (const [index, path] of htmls.entries()) {
        status(say.page(index + 1, htmls.length))
        const page = { path, html: text[path] }
        const drawn = await draw(page, js)
        if (drawn === null) note(say.noLook(path))
        if (drawn?.byCode) { page.html = drawn.html; note(say.drawn(path)) }
        // Only what this page uses travels with it.
        const uses = (names) => Object.fromEntries(Object.entries(names).filter(([name]) => Object.keys(css).some((sheet) => css[sheet].includes(name.split('/').pop())) || Object.keys(js).some((script) => js[script].includes(name.split('/').pop())) || page.html.includes(name.split('/').pop()) || page.html.includes(encodeURI(name.split('/').pop()))))
        const answer = await fetch(`${base}/editor/${pages[path]}/add-page`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ assets, css: uses(css), drawnCss: drawn?.css ?? '', html: page.html, js: drawn?.byCode ? {} : uses(js), pages, path, slug: pages[path] }) })
        const said = await answer.json().catch(() => ({}))
        if (!said.ok) { note(`${path}: ${answer.status === 413 || said.error === 'large' ? say.large : say[said.error] || said.error || say.failed}`); continue }
        made++
        for (const name of said.missing ?? []) note(say.missing(name))
        if (said.notKept?.length) note(say.notKept(said.notKept.join(', ')))
      }
      if (!made) throw new Error(say.failed)
      status(say.done)
      if (notes.children.length) document.getElementById('up-open').hidden = false
      else location.href = `${base}/editor/home`
    } catch (error) {
      status(String(error.message || error))
    } finally {
      busy = false
    }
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
