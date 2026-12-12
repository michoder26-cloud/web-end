// "Air hands" in the free editor: the webcam watches the owner's hands, and parts of the page are moved with them.
// Pinch (thumb and index finger) over a part to pick it up, move the hand, open the fingers to put it down. A second
// hand that pinches resizes the held part: pull apart, push together. A fast flick off the window edge throws it away.
//
// How it reaches the editor: copy-editor.js listens for pointerdown / pointermove / pointerup on the document and
// reads only where the pointer is. So this file sends it the same events a mouse would, at the place of the hand,
// and a move by hand is stored, undone and saved exactly like a move by mouse. Nothing in the editor is changed.
//
// The camera picture never leaves the browser: the hand tracker (MediaPipe, under /hands/) runs on this device,
// and nothing here uploads, records or keeps a frame. Nothing is loaded until the button is pressed.
// The thinking (filter, pinch, flick, resize) is in hands-core.js and tested in tests/hands.mjs.
(() => {
  const dataNode = document.getElementById('copy-edit-data')
  const bar = document.getElementById('we-edit-bar')
  if (!dataNode || !bar || document.getElementById('we-hands-open')) return
  let data
  try { data = JSON.parse(dataNode.textContent) } catch { return }

  const words = {
    en: {
      open: 'Hands', title: 'Air hands: move parts with your hands in front of the camera',
      cardTitle: 'Move parts with your hands', cardText: 'The camera picture stays on this device. Nothing is recorded and nothing is sent anywhere.', start: 'Start', later: 'Not now',
      pinch: 'Pinch thumb and index finger to pick up', pull: 'Two hands: pull apart or push together to resize', flick: 'Flick off the edge to throw away',
      starting: 'Starting the camera…', loading: 'Getting the hand tracker ready… (about 19 MB the first time)',
      on: 'Hands are on. Pinch over a part to pick it up. Esc turns them off.', off: 'Hands are off. The camera is off.',
      hiddenOff: 'Hands were turned off because this tab was in the background. The camera is off.',
      insecure: 'The camera only works on a secure page (https).', noCamera: 'No camera was found on this device.',
      denied: 'The camera is blocked. Allow it for this site in the browser’s address bar, then click “Hands” again.',
      busy: 'The camera is in use by another program. Close it there and try again.',
      modelFailed: 'The hand tracker could not be loaded. Check the connection and try again.',
      unsupported: 'This browser cannot run the hand tracker (it needs WebAssembly and WebGL). Try a current Chrome, Edge or Firefox.',
      cameraLost: 'The camera stopped. Hands are off.', broke: 'Something went wrong with the hand tracker. Hands are off, the camera is off.',
      thrown: 'Thrown away. Ctrl+Z brings it back.', camLabel: 'Only on this device', hideCam: 'Hide', showCam: 'Show', hideCamTitle: 'Hide the camera picture', showCamTitle: 'Show the camera picture', turnOff: 'Turn off',
    },
    de: {
      open: 'Hände', title: 'Handsteuerung: Teile mit den Händen vor der Kamera bewegen',
      cardTitle: 'Teile mit den Händen bewegen', cardText: 'Das Kamerabild bleibt auf diesem Gerät. Es wird nichts aufgezeichnet und nichts gesendet.', start: 'Starten', later: 'Nicht jetzt',
      pinch: 'Daumen und Zeigefinger schließen: aufnehmen', pull: 'Zwei Hände auseinander oder zusammen: Größe ändern', flick: 'Schnell über den Rand wischen: wegwerfen',
      starting: 'Kamera wird gestartet…', loading: 'Die Handerkennung wird geladen… (beim ersten Mal etwa 19 MB)',
      on: 'Die Handsteuerung ist an. Schließen Sie Daumen und Zeigefinger über einem Teil, um es aufzunehmen. Esc schaltet sie aus.', off: 'Die Handsteuerung ist aus. Die Kamera ist aus.',
      hiddenOff: 'Die Handsteuerung wurde ausgeschaltet, weil dieser Tab im Hintergrund war. Die Kamera ist aus.',
      insecure: 'Die Kamera funktioniert nur auf einer sicheren Seite (https).', noCamera: 'Auf diesem Gerät wurde keine Kamera gefunden.',
      denied: 'Die Kamera ist blockiert. Erlauben Sie sie für diese Website in der Adressleiste des Browsers und klicken Sie dann erneut auf „Hände“.',
      busy: 'Die Kamera wird von einem anderen Programm verwendet. Schließen Sie es dort und versuchen Sie es erneut.',
      modelFailed: 'Die Handerkennung konnte nicht geladen werden. Prüfen Sie die Verbindung und versuchen Sie es erneut.',
      unsupported: 'Dieser Browser kann die Handerkennung nicht ausführen (WebAssembly und WebGL werden benötigt). Versuchen Sie es mit einem aktuellen Chrome, Edge oder Firefox.',
      cameraLost: 'Die Kamera wurde unterbrochen. Die Handsteuerung ist aus.', broke: 'Bei der Handerkennung ist etwas schiefgegangen. Die Handsteuerung ist aus, die Kamera ist aus.',
      thrown: 'Weggeworfen. Strg+Z holt es zurück.', camLabel: 'Nur auf diesem Gerät', hideCam: 'Ausblenden', showCam: 'Einblenden', hideCamTitle: 'Kamerabild ausblenden', showCamTitle: 'Kamerabild einblenden', turnOff: 'Ausschalten',
    },
    th: {
      open: 'ใช้มือ', title: 'ใช้มือ: ขยับชิ้นส่วนด้วยมือหน้ากล้อง',
      cardTitle: 'ขยับชิ้นส่วนด้วยมือ', cardText: 'ภาพจากกล้องอยู่ในเครื่องนี้เท่านั้น ไม่มีการบันทึก และไม่ส่งไปที่ไหน', start: 'เริ่ม', later: 'ไว้ก่อน',
      pinch: 'จีบนิ้วโป้งกับนิ้วชี้เพื่อหยิบ', pull: 'สองมือ: ดึงออกเพื่อขยาย ดันเข้าเพื่อย่อ', flick: 'สะบัดออกนอกขอบจอเพื่อทิ้ง',
      starting: 'กำลังเปิดกล้อง…', loading: 'กำลังเตรียมระบบตรวจจับมือ… (ครั้งแรกประมาณ 19 MB)',
      on: 'เปิดการใช้มือแล้ว จีบนิ้วเหนือชิ้นส่วนเพื่อหยิบ กด Esc เพื่อปิด', off: 'ปิดการใช้มือแล้ว กล้องปิดแล้ว',
      hiddenOff: 'ปิดการใช้มือแล้ว เพราะแท็บนี้อยู่เบื้องหลัง กล้องปิดแล้ว',
      insecure: 'กล้องใช้ได้เฉพาะหน้าที่ปลอดภัย (https)', noCamera: 'ไม่พบกล้องในเครื่องนี้',
      denied: 'กล้องถูกบล็อกอยู่ กดอนุญาตกล้องสำหรับเว็บนี้ที่แถบที่อยู่ของเบราว์เซอร์ แล้วกด "ใช้มือ" อีกครั้ง',
      busy: 'กล้องถูกโปรแกรมอื่นใช้อยู่ ปิดโปรแกรมนั้นแล้วลองอีกครั้ง',
      modelFailed: 'โหลดระบบตรวจจับมือไม่สำเร็จ ตรวจอินเทอร์เน็ตแล้วลองอีกครั้ง',
      unsupported: 'เบราว์เซอร์นี้ใช้ระบบตรวจจับมือไม่ได้ (ต้องมี WebAssembly และ WebGL) ลองใช้ Chrome, Edge หรือ Firefox รุ่นล่าสุด',
      cameraLost: 'กล้องหยุดทำงาน ปิดการใช้มือแล้ว', broke: 'ระบบตรวจจับมือมีปัญหา ปิดการใช้มือและปิดกล้องแล้ว',
      thrown: 'ทิ้งแล้ว กด Ctrl+Z เพื่อเอากลับมา', camLabel: 'อยู่ในเครื่องนี้เท่านั้น', hideCam: 'ซ่อน', showCam: 'แสดง', hideCamTitle: 'ซ่อนภาพกล้อง', showCamTitle: 'แสดงภาพกล้อง', turnOff: 'ปิด',
    },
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
  // Line drawings: [tag, attributes] pairs inside one <svg>.
  const draw = (box, shapes, props = {}) => {
    const space = 'http://www.w3.org/2000/svg'
    const svg = document.createElementNS(space, 'svg')
    svg.setAttribute('viewBox', box)
    svg.setAttribute('aria-hidden', 'true')
    for (const [name, value] of Object.entries(props)) svg.setAttribute(name, value)
    for (const [tag, attrs] of shapes) {
      const shape = document.createElementNS(space, tag)
      for (const [name, value] of Object.entries(attrs)) shape.setAttribute(name, value)
      svg.append(shape)
    }
    return svg
  }

  // The editor's own controls (the `ui` list in copy-editor.js): a hand never picks these up. The editor ignores a
  // press on them as well, so a control added there later is still safe if this copy falls behind.
  const ui = '#we-shopify, #we-edit-bar, #we-tools, #we-panel, #we-panel-open, #we-add, #we-help, #we-ai, #we-layers, #we-stack, #we-doctor, #we-history, #we-history-view, #we-note, #we-tip, #we-phone-view, #we-phone-frame, .we-copy-menu, #we-file, #we-video, #we-drop-line, .we-guide, .we-handle, #we-size, #we-shop, #we-shop-ghost, #we-pages, #we-link, #we-mix, #we-mix-line, #we-mix-ghost, #we-hands'
  const base = '/hands'
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches

  // ---- What is on screen --------------------------------------------------------------------------------------
  // The look, unless the page already brought it. In the head: the editor saves the body only.
  if (!document.querySelector('link[href$="/hands.css"]')) document.head.append(make('link', { rel: 'stylesheet', href: '/hands.css' }))

  const opener = make('button', { type: 'button', id: 'we-hands-open', className: 'we-btn', title: say.title, 'aria-pressed': 'false' }, [
    draw('0 0 24 24', [['path', { d: 'M8 13V5.5a1.5 1.5 0 0 1 3 0V11m0 0V4a1.5 1.5 0 0 1 3 0v7m0 0V5.5a1.5 1.5 0 0 1 3 0V15a6 6 0 0 1-6 6h-.6a5 5 0 0 1-4-2l-3.1-4.2a1.5 1.5 0 0 1 2.3-1.9L8 13.5' }]], { fill: 'none', stroke: 'currentColor', 'stroke-width': '1.7', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }),
    make('span', { text: say.open }),
  ])
  const after = document.getElementById('we-mix-open') || document.getElementById('we-edit-add')
  if (after) after.after(opener)
  else bar.append(opener)

  const moves = () => make('ul', { className: 'we-hand-moves' }, [
    // Pinch: two fingertips closing on a part.
    make('li', {}, [draw('0 0 56 44', [
      ['rect', { class: 'we-hand-part', x: '18', y: '24', width: '20', height: '13', rx: '2' }],
      ['path', { d: 'M14 6c1 6 4 10 11 13' }], ['path', { d: 'M42 6c-1 6-4 10-11 13' }],
      ['circle', { cx: '26.5', cy: '20', r: '2.2' }], ['circle', { cx: '29.5', cy: '20', r: '2.2' }],
    ]), make('span', { text: say.pinch })]),
    // Pull apart: two hands, arrows outward.
    make('li', {}, [draw('0 0 56 44', [
      ['rect', { class: 'we-hand-part', x: '19', y: '14', width: '18', height: '16', rx: '2' }],
      ['circle', { cx: '19', cy: '22', r: '2.6' }], ['circle', { cx: '37', cy: '22', r: '2.6' }],
      ['path', { d: 'M13 22H4m0 0 4-4m-4 4 4 4' }], ['path', { d: 'M43 22h9m0 0-4-4m4 4-4 4' }],
    ]), make('span', { text: say.pull })]),
    // Flick: a held part shooting across the edge.
    make('li', {}, [draw('0 0 56 44', [
      ['path', { d: 'M49 5v34' }],
      ['rect', { class: 'we-hand-part', x: '26', y: '15', width: '15', height: '14', rx: '2' }],
      ['circle', { cx: '33.5', cy: '22', r: '2.6' }],
      ['path', { d: 'M6 16h12M3 22h15M6 28h12' }], ['path', { d: 'M44 22h9m0 0-3.5-3.5M53 22l-3.5 3.5' }],
    ]), make('span', { text: say.flick })]),
  ])

  const dots = [0, 1].map(() => make('div', { className: 'we-hand-dot', 'aria-hidden': 'true' }, [make('i', { className: 'we-hand-glow' }), make('i', { className: 'we-hand-core' }), make('i', { className: 'we-hand-ring' })]))
  const lift = make('div', { className: 'we-hand-lift', 'aria-hidden': 'true' })
  const noteBox = make('p', { className: 'we-hand-note', role: 'status', hidden: true })
  const tips = make('div', { className: 'we-hand-tips', hidden: true }, [moves()])
  // muted and playsInline: the picture may start by itself, and a phone-like browser does not take it full screen.
  const video = make('video', { muted: true, autoplay: true, playsInline: true, 'aria-hidden': 'true', tabindex: '-1' })
  const sketch = make('canvas', { width: 400, height: 300, 'aria-hidden': 'true' })
  const camToggle = make('button', { type: 'button', text: say.hideCam, title: say.hideCamTitle })
  const camOff = make('button', { type: 'button', text: say.turnOff })
  const cam = make('div', { className: 'we-hand-cam', hidden: true }, [video, sketch, make('div', { className: 'we-hand-cam-bar' }, [make('span', { className: 'we-hand-live' }), make('span', { text: say.camLabel }), camToggle, camOff])])
  const side = make('div', { className: 'we-hand-side' }, [noteBox, tips, cam])
  const go = make('button', { type: 'button', className: 'we-hand-go', text: say.start })
  const later = make('button', { type: 'button', text: say.later })
  const card = make('div', { className: 'we-hand-veil', hidden: true }, [make('div', { className: 'we-hand-card', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'we-hand-card-title' }, [make('h2', { id: 'we-hand-card-title', text: say.cardTitle }), make('p', { text: say.cardText }), moves(), make('footer', {}, [later, go])])])
  // One root for everything: the editor leaves #we-hands out of what it saves, and never selects inside it.
  const rootBox = make('div', { id: 'we-hands' }, [lift, ...dots, side, card])
  document.body.append(rootBox)

  // The message goes next to the camera picture, where a long one can be read whole. The editor's status line keeps
  // saying how saving stands.
  let noteTimer
  const status = (text, stay) => {
    clearTimeout(noteTimer)
    noteBox.textContent = text
    noteBox.hidden = !text
    if (text && !stay) noteTimer = setTimeout(() => { noteBox.hidden = true }, 7000)
  }

  // ---- Talking to the editor: the events a mouse would send -----------------------------------------------------
  // Events made here, so the listeners below can tell them from the real mouse.
  const made = new WeakSet()
  const fire = (type, target, x, y) => {
    const event = new PointerEvent(type, { bubbles: true, cancelable: true, composed: true, view: window, clientX: x, clientY: y, screenX: x, screenY: y, button: 0, buttons: type === 'pointerup' ? 0 : 1, pointerId: 7919, pointerType: 'mouse', isPrimary: true })
    made.add(event)
    ;(target && target.isConnected ? target : document.body).dispatchEvent(event)
  }
  // What a hand at this spot may pick up: a part of the page, never the editor's controls, never the bare page.
  const targetAt = (x, y) => {
    const top = document.elementFromPoint(x, y)
    if (!top || top === document.body || top === document.documentElement || top.closest(ui)) return null
    return top
  }
  const chosen = () => [...document.querySelectorAll('[data-we-selected]')]
  const typing = () => Boolean(document.querySelector('body [contenteditable]:not(#we-hands *)'))

  // What the hands hold right now. While this is set the editor has a press open; closeHold() always ends it.
  //   { kind: 'move' | 'resize', element, x, y, ... }
  let hold = null
  // The part that was held last: a second hand resizes it, and the hand left over after a resize carries it on.
  let lastPart = null
  // The real mouse button is down: the mouse has the editor, the hands wait.
  let mouseDown = false

  const closeHold = () => {
    if (!hold) return
    const { x, y, element } = hold
    hold = null
    // Kept only while two hands are at it (a resize goes on with the same part); otherwise a new pinch chooses anew.
    lastPart = director && director.mode !== 'idle' ? element || null : null
    fire('pointerup', document.body, x, y)
  }
  const pressAt = (x, y, resume) => {
    if (hold) closeHold()
    if (mouseDown) return
    const again = resume && lastPart && lastPart.isConnected && lastPart.hasAttribute('data-we-selected') ? lastPart : null
    const target = again || targetAt(x, y)
    if (!target) return
    // Set before the press goes out: whatever happens next, the matching release is owed.
    hold = { kind: 'move', element: null, x, y }
    fire('pointerdown', target, x, y)
    if (hold) hold.element = chosen().find((node) => node.contains(target)) || null
  }
  const dragTo = (x, y) => {
    if (!hold || hold.kind !== 'move') return
    hold.x = x
    hold.y = y
    fire('pointermove', document.body, x, y)
  }
  const beginResize = (a, b) => {
    if (hold) closeHold()
    // The part the editor has selected now. After a pinch that did not move, that can be a smaller part inside
    // the one that was held, or the frame around it: the corner dots belong to that one.
    const now = chosen()
    const element = now.length === 1 && lastPart && (now[0] === lastPart || now[0].contains(lastPart) || lastPart.contains(now[0])) ? now[0] : null
    if (mouseDown || !element || !element.isConnected || typing()) return
    const start = core.resizeStart(a, b)
    // The editor's own corner dot of the selected part: pressing it is how a mouse resizes.
    const handle = document.querySelector(`.we-handle[data-side="${start.side}"]`)
    if (!handle || handle.hidden) return
    const dot = handle.getBoundingClientRect()
    const box = element.getBoundingClientRect()
    const x = dot.left + dot.width / 2
    const y = dot.top + dot.height / 2
    hold = { kind: 'resize', element, start, box: { width: box.width, height: box.height }, fromX: x, fromY: y, x, y }
    fire('pointerdown', handle, x, y)
  }
  const resizeTo = (a, b) => {
    if (!hold || hold.kind !== 'resize') return
    const delta = core.resizeDelta(hold.start, a, b, hold.box)
    hold.x = hold.fromX + delta.dx
    hold.y = hold.fromY + delta.dy
    fire('pointermove', document.body, hold.x, hold.y)
  }
  const throwAway = (edge) => {
    const element = hold && hold.kind === 'move' ? hold.element : null
    closeHold()
    // Only the one part that was in the hand, and only when the editor agrees it is the selected one.
    if (!element || !element.isConnected || typing() || chosen().length !== 1 || chosen()[0] !== element) return
    const box = element.getBoundingClientRect()
    // The editor removes the selected part on Delete; this is that key.
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', code: 'Delete', bubbles: true, cancelable: true }))
    if (element.isConnected) return
    flyOff(box, edge)
    status(say.thrown)
  }
  // The frame of the thrown part leaves across the edge it was thrown at.
  const flyOff = (box, edge) => {
    placeLift(box)
    lift.classList.add('is-on')
    void lift.offsetWidth
    lift.classList.remove('is-on', 'is-resize')
    lift.classList.add('is-gone')
    if (!calm()) {
      const far = { left: [-innerWidth, 0], right: [innerWidth, 0], top: [0, -innerHeight], bottom: [0, innerHeight] }[edge] || [0, 0]
      lift.style.transform = `translate3d(${box.left + far[0] * 0.6}px,${box.top + far[1] * 0.6}px,0)`
    }
    setTimeout(() => lift.classList.remove('is-gone'), 260)
  }
  const placeLift = (box) => {
    lift.style.transform = `translate3d(${box.left}px,${box.top}px,0)`
    lift.style.width = `${box.width}px`
    lift.style.height = `${box.height}px`
  }

  // ---- The camera and the tracker -------------------------------------------------------------------------------
  let core = window.WeHandsCore
  let vision = null
  let landmarker = null
  let making = null
  let delegate = 'GPU'
  let stream = null
  // 'off' | 'asking' (the card is open) | 'starting' | 'on'
  let state = 'off'
  // Goes up on every start and stop: work that was waiting sees that it is out of date and gives up.
  let run = 0
  let agreed = false
  let trackers = []
  let director = null
  let lastFrame = 0
  let lastStamp = 0
  let lastInfer = 0
  let lastPicture = -1
  let working = false
  let watchdog = 0
  let frameJob = null

  const loadScript = (src) => new Promise((resolve, reject) => {
    const tag = make('script', { src })
    tag.addEventListener('load', resolve)
    tag.addEventListener('error', () => reject(new Error(`could not load ${src}`)))
    document.head.append(tag)
  })
  const unsupported = (why) => Object.assign(new Error(why), { hands: 'unsupported' })
  const options = (how) => ({ baseOptions: { modelAssetPath: `${base}/hand_landmarker.task`, delegate: how }, runningMode: 'VIDEO', numHands: 2, minHandDetectionConfidence: 0.6, minHandPresenceConfidence: 0.6, minTrackingConfidence: 0.5 })
  const makeLandmarker = async () => {
    if (typeof WebAssembly !== 'object' || typeof WebAssembly.instantiate !== 'function') throw unsupported('no WebAssembly')
    if (!vision) vision = await import(`${base}/vision_bundle.mjs`)
    const files = await vision.FilesetResolver.forVisionTasks(`${base}/wasm`)
    // Only the fast (SIMD) build is shipped; a browser too old for it gets a plain message, not a missing file.
    if (/nosimd/.test(files.wasmLoaderPath)) throw unsupported('no WebAssembly SIMD')
    try {
      try { return await vision.HandLandmarker.createFromOptions(files, options(delegate)) } catch (error) {
        if (delegate !== 'GPU') throw error
        delegate = 'CPU'
        return await vision.HandLandmarker.createFromOptions(files, options(delegate))
      }
    } finally {
      // MediaPipe adds its loader <script> to the page body. It has run; it must not sit among the page's parts.
      document.querySelectorAll(`body script[src*="${base}/wasm/"]`).forEach((node) => node.remove())
    }
  }

  const fail = (text) => { stop(); status(text) }
  const cameraProblem = (error) => {
    const name = error && error.name
    if (name === 'NotAllowedError' || name === 'SecurityError' || name === 'PermissionDeniedError') return say.denied
    if (name === 'NotReadableError' || name === 'TrackStartError' || name === 'AbortError') return say.busy
    return say.noCamera
  }

  const start = async () => {
    if (state === 'on' || state === 'starting') return
    card.hidden = true
    rootBox.classList.remove('we-hand-asking')
    if (!window.isSecureContext) return fail(say.insecure)
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return fail(say.noCamera)
    if (typeof PointerEvent !== 'function' || typeof WebAssembly !== 'object') return fail(say.unsupported)
    const mine = ++run
    state = 'starting'
    opener.setAttribute('aria-pressed', 'true')
    status(say.starting, true)
    let got
    try { got = await navigator.mediaDevices.getUserMedia({ audio: false, video: { width: 640, height: 480, facingMode: 'user' } }) } catch (error) {
      if (mine === run) fail(cameraProblem(error))
      return
    }
    // Turned off while the browser was asking: the camera goes straight off again.
    if (mine !== run) { got.getTracks().forEach((track) => track.stop()); return }
    stream = got
    // Unplugged, or taken away by the browser.
    stream.getTracks().forEach((track) => track.addEventListener('ended', () => { if (stream === got) fail(say.cameraLost) }))
    video.srcObject = stream
    cam.hidden = false
    try {
      await video.play()
      if (mine !== run) return
      status(say.loading, true)
      if (!core) { await loadScript('/hands-core.js'); core = window.WeHandsCore }
      if (!core) throw new Error('hands-core.js did not load')
      // One tracker, also when the button is pressed again while it is still on its way.
      if (!landmarker) {
        if (!making) making = makeLandmarker().finally(() => { making = null })
        const made = await making
        if (!landmarker) landmarker = made
      }
    } catch (error) {
      if (mine !== run) return
      console.error('[hands]', error)
      // No WebGL, or a graphics card the tracker cannot use: say that, not "check the connection".
      const cannot = error && (error.hands === 'unsupported' || /webgl|gl context|canvas|simd|webassembly/i.test(String(error.message || error)))
      fail(cannot ? say.unsupported : say.modelFailed)
      return
    }
    if (mine !== run) return
    trackers = [new core.HandTracker(), new core.HandTracker()]
    director = new core.Director()
    lastFrame = performance.now()
    lastPicture = -1
    state = 'on'
    listen(true)
    watchdog = setInterval(watch, 250)
    let seen = false
    try { seen = localStorage.getItem('we-hands-tips') === '1' } catch { /* private mode: show them */ }
    tips.hidden = seen
    status(say.on)
    nextFrame(mine)
  }

  // Everything off, from any state, and safe to call twice. The camera light goes out here.
  const stop = () => {
    run++
    const was = state
    state = 'off'
    letGo(true)
    listen(false)
    clearInterval(watchdog)
    if (frameJob) { frameJob.cancel(); frameJob = null }
    if (stream) { const old = stream; stream = null; old.getTracks().forEach((track) => track.stop()) }
    try { video.pause() } catch { /* nothing to pause */ }
    video.srcObject = null
    cam.hidden = true
    tips.hidden = true
    card.hidden = true
    rootBox.classList.remove('we-hand-asking')
    dots.forEach((dot) => dot.classList.remove('is-on', 'is-pinch', 'is-hold'))
    lift.classList.remove('is-on', 'is-resize')
    sketch.getContext('2d')?.clearRect(0, 0, sketch.width, sketch.height)
    opener.setAttribute('aria-pressed', 'false')
    return was
  }
  // Ends whatever press the editor has open because of a hand. A hand that is still closed afterwards holds
  // nothing: it has to open and close again to pick something up. forget: the hands themselves are forgotten too.
  const letGo = (forget) => {
    try { if (director) for (const action of director.reset()) act(action) } catch (error) { console.error('[hands]', error) }
    closeHold()
    lastPart = null
    if (forget) for (const tracker of trackers) tracker.reset()
  }

  // ---- Every camera picture ---------------------------------------------------------------------------------------
  const nextFrame = (mine) => {
    const step = () => { frameJob = null; if (mine === run && state === 'on') frame(mine) }
    if (typeof video.requestVideoFrameCallback === 'function') {
      const id = video.requestVideoFrameCallback(step)
      frameJob = { cancel: () => video.cancelVideoFrameCallback(id) }
    } else {
      const id = requestAnimationFrame(step)
      frameJob = { cancel: () => cancelAnimationFrame(id) }
    }
  }
  const frame = (mine) => {
    nextFrame(mine)
    const now = performance.now()
    // One look per camera picture, at most 30 a second, and never two at once.
    if (working || document.hidden || video.readyState < 2 || now - lastInfer < 30) return
    if (video.currentTime === lastPicture) return
    lastPicture = video.currentTime
    lastInfer = now
    working = true
    let found
    try {
      // The tracker wants times that only go up.
      lastStamp = Math.max(now, lastStamp + 1)
      found = landmarker.detectForVideo(video, lastStamp)
    } catch (error) {
      working = false
      console.error('[hands]', error)
      // A tracker that broke is not used again; the next start makes a new one.
      try { landmarker.close() } catch { /* already gone */ }
      landmarker = null
      fail(say.broke)
      return
    }
    working = false
    try { look((found && found.landmarks) || [], now) } catch (error) {
      console.error('[hands]', error)
      fail(say.broke)
    }
  }
  const look = (hands, now) => {
    lastFrame = now
    const view = { width: document.documentElement.clientWidth || innerWidth, height: document.documentElement.clientHeight || innerHeight }
    const good = hands.filter((points) => core.pinchRatio(points) !== null)
    const match = core.matchHands(trackers.map((tracker) => tracker.at), good.map(core.pinchPoint))
    const outs = trackers.map((tracker, slot) => tracker.update(match[slot] >= 0 ? good[match[slot]] : null, now, view))
    for (const action of director.step(outs)) act(action)
    paint(outs, good)
  }
  const act = (action) => {
    if (action.type === 'press') pressAt(action.x, action.y, action.resume)
    else if (action.type === 'drag') dragTo(action.x, action.y)
    else if (action.type === 'release' || action.type === 'resizeEnd') closeHold()
    else if (action.type === 'throw') throwAway(action.edge)
    else if (action.type === 'resizeBegin') beginResize(action.a, action.b)
    else if (action.type === 'resize') resizeTo(action.a, action.b)
  }
  // The pictures stopped coming (the camera froze, the computer is busy): nothing stays in a hand that is not seen.
  const watch = () => {
    if (state !== 'on') return
    if (performance.now() - lastFrame > 600 && (hold || director.mode !== 'idle')) letGo()
  }

  const paint = (outs, hands) => {
    outs.forEach((out, slot) => {
      const dot = dots[slot]
      dot.classList.toggle('is-on', out.present)
      if (!out.present) return
      dot.style.transform = `translate3d(${out.x}px,${out.y}px,0)`
      dot.classList.toggle('is-pinch', out.pinching)
      dot.classList.toggle('is-hold', out.pinching && Boolean(hold && hold.element) && (hold.kind === 'resize' || director.owner === slot))
    })
    const part = hold && hold.element && hold.element.isConnected ? hold.element : null
    if (part) {
      placeLift(part.getBoundingClientRect())
      lift.classList.remove('is-gone')
      if (!tips.hidden) { tips.hidden = true; try { localStorage.setItem('we-hands-tips', '1') } catch { /* shown again next time */ } }
    }
    lift.classList.toggle('is-on', Boolean(part))
    lift.classList.toggle('is-resize', Boolean(part) && hold.kind === 'resize')
    if (!cam.classList.contains('is-small')) drawHands(hands, outs)
  }
  // The skeleton over the camera picture, mirrored like the picture.
  const drawHands = (hands, outs) => {
    const pen = sketch.getContext('2d')
    if (!pen) return
    const { width, height } = sketch
    pen.clearRect(0, 0, width, height)
    const lines = (vision && vision.HandLandmarker.HAND_CONNECTIONS) || []
    const closed = outs.some((out) => out.pinching)
    pen.lineCap = 'round'
    pen.lineJoin = 'round'
    for (const points of hands) {
      const at = (index) => [(1 - points[index].x) * width, points[index].y * height]
      pen.lineWidth = 3
      pen.strokeStyle = 'rgba(255,255,255,.92)'
      pen.shadowColor = 'rgba(18,94,232,.9)'
      pen.shadowBlur = 8
      pen.beginPath()
      for (const { start, end } of lines) { pen.moveTo(...at(start)); pen.lineTo(...at(end)) }
      pen.stroke()
      pen.shadowBlur = 0
      pen.fillStyle = '#125ee8'
      for (let index = 0; index < points.length; index++) { pen.beginPath(); pen.arc(...at(index), 3.2, 0, Math.PI * 2); pen.fill() }
      // Thumb tip and index tip: the two that pinch.
      pen.fillStyle = '#fff'
      pen.strokeStyle = '#125ee8'
      pen.lineWidth = 2.5
      for (const index of [4, 8]) { pen.beginPath(); pen.arc(...at(index), closed ? 5 : 6.5, 0, Math.PI * 2); pen.fill(); pen.stroke() }
    }
  }

  // ---- Living next to the real mouse and keyboard -----------------------------------------------------------------
  // These run before the editor's own listeners (window, capture). Only real events count here, never the ones made above.
  const onDown = (event) => {
    if (made.has(event)) return
    mouseDown = true
    // The mouse takes over: what a hand holds is put down first, so the editor never has two presses at once.
    if (hold || (director && director.mode !== 'idle')) letGo()
  }
  const onUp = (event) => {
    if (made.has(event)) return
    mouseDown = false
    // A real release also ends a press of ours in the editor: forget it here as well.
    if (hold) letGo()
  }
  const onMove = (event) => {
    if (made.has(event)) return
    if (!event.buttons) mouseDown = false
    // The editor moves what is held to wherever a pointermove says. While a hand holds a part, a nudge of the
    // mouse must not pull it away; a press of the mouse (above) takes it over properly.
    if (hold) event.stopImmediatePropagation()
  }
  const onKey = (event) => {
    if (!event.isTrusted) return
    // The card is a dialog: Tab stays inside it.
    if (event.key === 'Tab' && state === 'asking') {
      const stops = [later, go]
      const at = stops.indexOf(document.activeElement)
      event.preventDefault()
      stops[(at + (event.shiftKey ? stops.length - 1 : 1) + stops.length) % stops.length].focus()
      return
    }
    if (event.key !== 'Escape') {
      // Undo, Delete or any other key while a hand holds a part: the part is put down first, so the editor never
      // works on a move that is still going on.
      if (hold || (director && director.mode !== 'idle')) letGo()
      return
    }
    // With only the card open, Escape just closes it: nothing was on.
    if (stop() === 'asking') opener.focus()
    else status(say.off)
  }
  const onHidden = () => { if (document.hidden && state !== 'off') { stop(); status(say.hiddenOff, true) } }
  const listen = (on) => {
    const set = (type, handler) => window[on ? 'addEventListener' : 'removeEventListener'](type, handler, true)
    set('pointerdown', onDown)
    set('pointerup', onUp)
    set('pointercancel', onUp)
    set('pointermove', onMove)
    if (!on) mouseDown = false
  }
  // From the first click on: Escape, a hidden tab and leaving the page all turn the camera off, in every state.
  addEventListener('keydown', (event) => { if (state !== 'off') onKey(event) }, true)
  document.addEventListener('visibilitychange', onHidden)
  addEventListener('pagehide', () => {
    if (state !== 'off') stop()
    try { if (landmarker) landmarker.close() } catch { /* the page is going anyway */ }
    landmarker = null
  })
  // The owner looks at another window: what is held is put down, and a hand does nothing until they are back.
  addEventListener('blur', () => { if (state === 'on') letGo(true) })
  // A phone-width window has no room for this: the button is hidden there, and what was on goes off.
  addEventListener('resize', () => { if (state !== 'off' && innerWidth <= 760) { stop(); status(say.off) } })

  // ---- The button and the card --------------------------------------------------------------------------------------
  opener.addEventListener('click', () => {
    if (state !== 'off') { if (stop() !== 'asking') status(say.off); return }
    if (agreed) { start(); return }
    state = 'asking'
    card.hidden = false
    rootBox.classList.add('we-hand-asking')
    go.focus()
  })
  go.addEventListener('click', () => { agreed = true; state = 'off'; start() })
  later.addEventListener('click', () => { stop(); opener.focus() })
  card.addEventListener('click', (event) => { if (event.target === card) { stop(); opener.focus() } })
  camOff.addEventListener('click', () => { stop(); status(say.off) })
  camToggle.addEventListener('click', () => {
    const small = cam.classList.toggle('is-small')
    camToggle.textContent = small ? say.showCam : say.hideCam
    camToggle.title = small ? say.showCamTitle : say.hideCamTitle
  })
})()
