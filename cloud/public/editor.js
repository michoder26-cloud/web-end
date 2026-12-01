// The visual page editor of the back office. The page is shown with the site's own styles. Text is typed in
// place, sections are dragged into order, and photos are changed with a click. Changes save by themselves to
// the working copy; Publish makes them live. Every text is put in with textContent, never as HTML.
;(() => {
  'use strict'
  const data = JSON.parse(document.getElementById('editor-data').textContent)
  const root = document.getElementById('editor')
  const TH = data.lang === 'th'
  const W = TH
    ? {
        edit: 'แก้ไขเว็บ', page: 'หน้า', saved: 'บันทึกแล้ว', saving: 'กำลังบันทึก…', unsaved: 'ยังไม่ได้บันทึก', notSaved: 'บันทึกไม่ได้', retry: 'ลองอีกครั้ง',
        undo: 'เลิกทำ', publish: 'เผยแพร่', templates: 'แม่แบบ', back: 'แดชบอร์ด', keepKey: 'ที่อยู่หน้านี้คือกุญแจเดียวเข้าหลังบ้าน บุ๊กมาร์กไว้ หรือ', keepKeyLink: 'สร้างการเข้าสู่ระบบ', view: 'ดูหน้าเว็บ', library: 'เพิ่มส่วน', libraryHelp: 'ลากไปวางบนหน้า หรือกดเพื่อเพิ่มต่อท้าย',
        hint: 'คลิกข้อความเพื่อพิมพ์ทับ · จับปุ่ม ⠿ เพื่อลากสลับ · กดรูปเพื่อเปลี่ยน', gotIt: 'เข้าใจแล้ว',
        move: 'ลากเพื่อย้าย', up: 'เลื่อนขึ้น', down: 'เลื่อนลง', settings: 'ตั้งค่า', duplicate: 'ทำซ้ำ', remove: 'ลบ', addHere: 'เพิ่มส่วนตรงนี้', addSection: 'เพิ่มส่วน',
        addItem: 'เพิ่ม', removeItem: 'ลบรายการนี้', link: 'ลิงก์', linkHelp: 'ลิงก์ เช่น /about หรือ https://…', done: 'เสร็จ', close: 'ปิด',
        deleted: (n) => `ลบส่วน "${n}" แล้ว`, choosePhoto: 'เลือกรูป', upload: 'อัปโหลดรูปจากเครื่อง', uploading: 'กำลังอัปโหลด…', removePhoto: 'เอารูปออก', noPhotos: 'ยังไม่มีรูปในเว็บ อัปโหลดรูปแรกได้เลย',
        photoTooBig: 'รูปใหญ่เกิน 1 MB ระบบจะย่อให้อัตโนมัติ', addPhoto: 'เพิ่มรูป', photoAlt: 'คำอธิบายรูป (สำหรับคนที่มองไม่เห็นรูป)',
        locked: 'ส่วนนี้แก้ด้วยฟอร์ม', lockedHelp: 'ส่วนที่ต่อกับข้อมูล (ฟอร์ม สินค้า ตาราง โค้ด) ย้ายตำแหน่งได้ที่นี่ แก้รายละเอียดที่ปุ่มตั้งค่าหรือฟอร์มเดิม', openForm: 'เปิดฟอร์มแก้ไข',
        publishing: 'กำลังเผยแพร่…', leave: 'ยังมีการแก้ที่ไม่ได้บันทึก', hidden: 'หน้านี้ซ่อนอยู่', empty: 'หน้านี้ยังว่าง เพิ่มส่วนแรกได้เลย',
        type: 'พิมพ์ข้อความ', last: 'หน้าต้องมีอย่างน้อย 1 ส่วน', yes: 'ใช่', no: 'ไม่',
        needs: (n) => `ส่วน "${n}" ยังมีช่องที่ว่างอยู่ พิมพ์ข้อความลงไปก่อน แล้วระบบจะบันทึกเอง`,
        tabAdd: 'เพิ่ม', tabPages: 'หน้า', tabProducts: 'สินค้า', tabShop: 'ร้านค้า', tabSite: 'เว็บ', more: 'เมนูอื่น ๆ',
        pages: 'หน้าในเว็บ', newPage: 'เพิ่มหน้าใหม่', newPageName: 'ชื่อหน้าใหม่ เช่น เกี่ยวกับเรา', addPageItem: '＋ เพิ่มหน้าใหม่…', deletePageItem: 'ลบหน้านี้…', deleteSure: (title) => `ลบหน้า "${title}" ทิ้งเลยไหม? ถ้าหน้านี้เผยแพร่แล้ว คนจะยังเห็นอยู่จนกว่าจะกดเผยแพร่อีกครั้ง`, create: 'สร้าง', hiddenTag: 'ซ่อน',
        shopifyT: 'ดึงสินค้าจาก Shopify', shopifyHelp: 'ใส่ที่อยู่ร้าน Shopify ของคุณ สินค้าจะเข้ามาพร้อมรูป ราคา และปุ่มไปหน้าซื้อของร้าน กดซ้ำได้เพื่อดึงสินค้าใหม่และอัปเดตราคา', shopifyBox: 'เช่น my-shop.myshopify.com', shopifyGo: 'ดึงสินค้า', shopifyWork: 'กำลังดึงสินค้า…',
        shopifyDone: (a, u) => `เพิ่ม ${a} สินค้า${u ? ` · อัปเดตราคา ${u} สินค้า` : ''}`, shopifyNone: 'ไม่มีสินค้าใหม่ และราคาไม่เปลี่ยน', shopifyFull: 'เว็บมีสินค้าครบ 500 ชิ้นแล้ว สินค้าที่เหลือไม่ได้เข้ามา', dragItem: 'ลากสินค้าไปวางบนหน้าได้เลย หรือคลิกเพื่อแก้ไข', buy: 'ดูสินค้า',
        products: 'สินค้า', addProduct: 'เพิ่มสินค้า', noProducts: 'ยังไม่มีสินค้า', product: 'สินค้า', pName: 'ชื่อสินค้า', pPrice: 'ราคา เช่น ฿890', pCompare: 'ราคาเดิม (ถ้าลดราคา)',
        pCategory: 'หมวด', pStock: 'จำนวนคงเหลือ (เว้นว่าง = ไม่จำกัด)', pBody: 'รายละเอียด', pShown: 'แสดงในร้าน', save: 'บันทึก', del: 'ลบสินค้านี้', sure: 'ลบสินค้านี้เลยไหม', stockLeft: (n) => `เหลือ ${n}`, hiddenItem: 'ซ่อนอยู่',
        shop: 'ร้านค้าและการรับเงิน', cart: 'เปิดตะกร้าและสั่งซื้อ', accounts: 'ให้ลูกค้าสมัครสมาชิกและล็อกอิน', payHow: 'ลูกค้าจ่ายเงินได้ทางไหน',
        payTransfer: 'โอนเงินเข้าบัญชี', transferDetails: 'ธนาคาร ชื่อบัญชี เลขบัญชี', payPromptPay: 'พร้อมเพย์ (สแกน QR)', promptPayId: 'เบอร์มือถือหรือเลขบัตรที่ผูกพร้อมเพย์', promptPayName: 'ชื่อบัญชีพร้อมเพย์ (ไม่บังคับ)',
        payCod: 'เก็บเงินปลายทาง', shipping: 'ค่าส่งต่อออเดอร์', freeOver: 'ส่งฟรีเมื่อซื้อครบ', currency: 'สกุลเงิน',
        site: 'หน้าตาและข้อมูลเว็บ', sName: 'ชื่อร้าน', sTagline: 'คำโปรย', sStyle: 'สไตล์', sHeading: 'ฟอนต์หัวข้อ', sBody: 'ฟอนต์เนื้อหา', fromStyle: 'ตามสไตล์', sAccent: 'สีหลัก', sBg: 'สีพื้น', sText: 'สีตัวอักษร',
        sPhone: 'เบอร์โทร', sEmail: 'อีเมลติดต่อ', sAddress: 'ที่อยู่', sFooter: 'ข้อความท้ายเว็บ', savedNote: 'บันทึกแล้ว จะขึ้นเว็บจริงเมื่อกดเผยแพร่', ownerOnly: 'ส่วนนี้แก้ได้เฉพาะเจ้าของเว็บ',
        tabPay: 'รับเงิน', tabMembers: 'สมาชิก', tabForms: 'ข้อความ', tabData: 'ข้อมูล',
        emptyT: 'ยังไม่มีอะไรในเว็บนี้', emptyAi: 'เพิ่มส่วนแรกจากเครื่องมือ เลือกแม่แบบ หรือบอก AI ทางซ้ายว่าอยากได้เว็บแบบไหน เช่น ร้านขายของออนไลน์ หน้าสมัครสมาชิก หรือหน้าจองคิว', emptyOwn: 'เริ่มจากเพิ่มส่วนแรก หรือเลือกแม่แบบ แล้วเครื่องมือแก้ไขที่ตรงกับเว็บจะขึ้นมาเอง',
        card: 'บัตรเครดิต/เดบิต ผ่าน Stripe', cardReady: 'เชื่อม Stripe แล้ว', cardNot: 'ยังไม่ได้เชื่อม Stripe ตั้งค่าได้ที่', settingsLink: 'ตั้งค่าเพิ่มเติม', localPay: 'วิธีอื่น',
        members: 'สมาชิก', membersCount: (n) => `มีสมาชิก ${n} คน`, seeMembers: 'ดูรายชื่อสมาชิก', forms: 'ข้อความจากฟอร์ม', entriesCount: (n) => `มีข้อความ ${n} รายการ`, seeEntries: 'เปิดอ่านข้อความ',
        data: 'ข้อมูลและการจอง', tablesCount: (n) => `มี ${n} ตาราง`, seeData: 'เปิดดูข้อมูล', orders: (n) => `ออเดอร์ ${n} รายการ`, seeOrders: 'ดูออเดอร์',
        tabOrders: 'ออเดอร์', noOrders: 'ยังไม่มีออเดอร์', noMembers: 'ยังไม่มีสมาชิก', noMessages: 'ยังไม่มีข้อความ', newTag: 'ใหม่',
        status: { pending: 'รอชำระ', paid: 'จ่ายแล้ว', shipped: 'ส่งแล้ว', done: 'เสร็จ', cancelled: 'ยกเลิก' },
        payTitle: 'ลูกค้าจ่ายเงินได้ทางไหน', payHelp: 'เปิดวิธีที่ใช้ได้ แล้วระบบบันทึกให้เอง เปิดอย่างน้อย 1 วิธีเพื่อให้ลูกค้าสั่งซื้อได้',
        cardDesc: 'บัตรเครดิต เดบิต Apple Pay Google Pay เงินเข้าบัญชี Stripe ของคุณ', cardLater: 'ยังเชื่อม Stripe ไม่ได้จากตรงนี้ เรากำลังทำปุ่มเชื่อมแบบกดครั้งเดียว ระหว่างนี้เปิดโอนเงินหรือเก็บเงินปลายทางได้เลย',
        transferDesc: 'ลูกค้าโอนเข้าบัญชีของคุณ แล้วคุณกดว่าได้รับเงินแล้วในแท็บออเดอร์', codDesc: 'ลูกค้าจ่ายตอนได้รับของ', promptDesc: 'ลูกค้าสแกน QR จ่ายด้วยแอปธนาคารไทย',
        delivery: 'ค่าส่ง', savedTick: 'บันทึกแล้ว ✓', noPay: 'ยังไม่ได้เปิดวิธีรับเงิน ลูกค้ายังสั่งซื้อไม่ได้', openTable: 'เปิดตารางเต็ม',
        published: 'เผยแพร่แล้ว เว็บจริงเป็นแบบนี้แล้ว', openLive: 'เปิดดูเว็บ', problemsT: 'ก่อนเผยแพร่ ลองดูเรื่องเหล่านี้', publishAnyway: 'เผยแพร่เลย', fixFirst: 'กลับไปแก้ก่อน', waiting: (n) => `มี ${n} อย่างรอเผยแพร่`, upToDate: 'เว็บจริงตรงกับที่แก้แล้ว',
      }
    : {
        edit: 'Edit site', page: 'Page', saved: 'Saved', saving: 'Saving…', unsaved: 'Not saved yet', notSaved: 'Not saved', retry: 'Try again',
        undo: 'Undo', publish: 'Publish', templates: 'Templates', back: 'Dashboard', keepKey: 'This page’s address is your only key to the back office. Bookmark it, or', keepKeyLink: 'create a sign-in', view: 'Preview', library: 'Add a section', libraryHelp: 'Drag onto the page, or click to add at the end',
        hint: 'Click any text to type over it · drag ⠿ to reorder · click a photo to change it', gotIt: 'Got it',
        move: 'Drag to move', up: 'Move up', down: 'Move down', settings: 'Settings', duplicate: 'Duplicate', remove: 'Delete', addHere: 'Add a section here', addSection: 'Add a section',
        addItem: 'Add', removeItem: 'Remove this item', link: 'Link', linkHelp: 'Link, such as /about or https://…', done: 'Done', close: 'Close',
        deleted: (n) => `Deleted "${n}"`, choosePhoto: 'Choose a photo', upload: 'Upload a photo', uploading: 'Uploading…', removePhoto: 'Remove photo', noPhotos: 'No photos yet. Upload the first one.',
        photoTooBig: 'Photos over 1 MB are made smaller for you', addPhoto: 'Add a photo', photoAlt: 'Photo description (for people who can’t see it)',
        locked: 'Edited with a form', lockedHelp: 'Sections tied to data (forms, products, tables, code) can be moved here. Change their details in Settings or the form editor.', openForm: 'Open the form editor',
        publishing: 'Publishing…', leave: 'You have unsaved changes', hidden: 'This page is hidden', empty: 'This page is empty. Add the first section.',
        type: 'Type here', last: 'A page needs at least one section', yes: 'Yes', no: 'No',
        needs: (n) => `The "${n}" section has an empty box that needs text. Type something and it saves by itself.`,
        tabAdd: 'Add', tabPages: 'Pages', tabProducts: 'Products', tabShop: 'Shop', tabSite: 'Site', more: 'More',
        pages: 'Pages', newPage: 'Add a page', newPageName: 'Name of the new page, such as About us', addPageItem: '＋ Add a page…', deletePageItem: 'Delete this page…', deleteSure: (title) => `Delete the page "${title}"? If it is published, visitors still see it until you publish again.`, create: 'Create', hiddenTag: 'hidden',
        shopifyT: 'Bring products from Shopify', shopifyHelp: 'Enter the address of your Shopify shop. Products come in with their photo, price and a button to the shop page where people buy. Press it again to get new products and price changes.', shopifyBox: 'Such as my-shop.myshopify.com', shopifyGo: 'Bring products in', shopifyWork: 'Bringing products in…',
        shopifyDone: (a, u) => `${a} added${u ? ` · ${u} prices updated` : ''}`, shopifyNone: 'Nothing new, and no price changed', shopifyFull: 'This site has its 500 products. The rest did not come in.', dragItem: 'Drag a product onto the page, or click it to change it', buy: 'View product',
        products: 'Products', addProduct: 'Add a product', noProducts: 'No products yet', product: 'Product', pName: 'Name', pPrice: 'Price, such as €12', pCompare: 'Former price (for a sale)',
        pCategory: 'Category', pStock: 'In stock (empty = no limit)', pBody: 'Description', pShown: 'Show in the shop', save: 'Save', del: 'Delete this product', sure: 'Delete this product?', stockLeft: (n) => `${n} left`, hiddenItem: 'hidden',
        shop: 'Shop and payment', cart: 'Turn on the cart and orders', accounts: 'Let customers sign up and log in', payHow: 'How customers can pay',
        payTransfer: 'Bank transfer', transferDetails: 'Bank, account name, account number', payPromptPay: 'PromptPay (QR code)', promptPayId: 'Mobile number or ID linked to PromptPay', promptPayName: 'Name on the PromptPay account (optional)',
        payCod: 'Pay on delivery', shipping: 'Delivery fee per order', freeOver: 'Free delivery from', currency: 'Currency',
        site: 'Look and details', sName: 'Site name', sTagline: 'Tagline', sStyle: 'Style', sHeading: 'Heading font', sBody: 'Text font', fromStyle: 'From the style', sAccent: 'Main colour', sBg: 'Background', sText: 'Text colour',
        sPhone: 'Phone', sEmail: 'Contact email', sAddress: 'Address', sFooter: 'Footer text', savedNote: 'Saved. It goes live when you publish.', ownerOnly: 'Only the site owner can change this.',
        tabPay: 'Payments', tabMembers: 'Members', tabForms: 'Messages', tabData: 'Data',
        emptyT: 'Nothing here yet', emptyAi: 'Add a first section from the tools, pick a template, or tell the AI on the left what you want: an online shop, a sign-up page, bookings, anything.', emptyOwn: 'Add a first section or pick a template. The editing tools that fit your site appear as you build.',
        card: 'Cards with Stripe', cardReady: 'Stripe is connected', cardNot: 'Stripe is not connected yet. Set it up in', settingsLink: 'More settings', localPay: 'Other ways to pay',
        members: 'Members', membersCount: (n) => `${n} member${n === 1 ? '' : 's'}`, seeMembers: 'See members', forms: 'Messages from forms', entriesCount: (n) => `${n} message${n === 1 ? '' : 's'}`, seeEntries: 'Read messages',
        data: 'Data and bookings', tablesCount: (n) => `${n} table${n === 1 ? '' : 's'}`, seeData: 'Open the data', orders: (n) => `${n} order${n === 1 ? '' : 's'}`, seeOrders: 'See orders',
        tabOrders: 'Orders', noOrders: 'No orders yet', noMembers: 'No members yet', noMessages: 'No messages yet', newTag: 'new',
        status: { pending: 'Waiting for payment', paid: 'Paid', shipped: 'Shipped', done: 'Done', cancelled: 'Cancelled' },
        payTitle: 'How customers pay', payHelp: 'Switch on the ways you accept. Changes save by themselves. Turn on at least one so customers can order.',
        cardDesc: 'Credit and debit cards, Apple Pay and Google Pay, paid into your own Stripe account', cardLater: 'Stripe can’t be connected from here yet. A one-click connect button is on its way. Until then, switch on bank transfer or pay on delivery.',
        transferDesc: 'Customers pay into your bank account; you mark the order paid in Orders', codDesc: 'Customers pay when they receive the order', promptDesc: 'Customers scan a QR code with a Thai banking app',
        delivery: 'Delivery', savedTick: 'Saved ✓', noPay: 'No way to pay is on yet, so customers can’t order.', openTable: 'Open the full table',
        published: 'Published. The live site looks like this now.', openLive: 'Open the site', problemsT: 'Before you publish, have a look at these', publishAnyway: 'Publish anyway', fixFirst: 'Go back and fix', waiting: (n) => `${n} change${n === 1 ? '' : 's'} waiting to go live`, upToDate: 'The live site matches your edits',
      }
  const NAMES_TH = { statement: 'ประโยคเด่น', index: 'รายการผลงาน', hero: 'หัวเว็บ', text: 'ข้อความ', split: 'ข้อความคู่รูป', features: 'จุดเด่น', steps: 'ขั้นตอน', stats: 'ตัวเลข', pricing: 'ราคา', testimonials: 'คำชมจากลูกค้า', team: 'ทีมงาน', gallery: 'แกลเลอรี', info: 'ข้อมูล เช่น เวลาเปิด', faq: 'คำถามที่พบบ่อย', links: 'ลิงก์', cta: 'แถบเชิญชวน', form: 'ฟอร์ม', collection: 'สินค้าหรือรายการ', records: 'ข้อมูลจากตาราง', table: 'ตาราง', 'record-form': 'ฟอร์มเพิ่มข้อมูล', record: 'แก้ข้อมูลของตัวเอง', html: 'โค้ดเอง' }
  const DESC_TH = { statement: 'ประโยคเดียวตัวใหญ่', index: 'ผลงานเป็นแถวเต็มจอ', hero: 'หัวข้อใหญ่ รูป และปุ่ม', text: 'ย่อหน้าข้อความ', split: 'รูปด้านหนึ่ง ข้อความอีกด้าน', features: 'การ์ดหลายช่อง', steps: 'ลำดับ 1 2 3', stats: 'ตัวเลขเด่น', pricing: 'แพ็กเกจและราคา', testimonials: 'คำพูดจริงของลูกค้า', team: 'รูปและชื่อคนในทีม', gallery: 'รูปหลายรูป', info: 'เวลาเปิด ที่อยู่ เบอร์โทร', faq: 'คำถามกับคำตอบ', links: 'ลิงก์ไปหน้าอื่น', cta: 'ข้อความเด่นกับปุ่ม', form: 'ติดต่อ จองคิว สมัคร' }
  const DESC_EN = { statement: 'One sentence set large', index: 'Projects as full-width rows', hero: 'Big heading, photo and button', text: 'Paragraphs of text', split: 'Photo beside text', features: 'Cards in a row', steps: 'Numbered steps', stats: 'Key numbers', pricing: 'Plans and prices', testimonials: 'Real customer quotes', team: 'People with photos', gallery: 'A set of photos', info: 'Hours, address, phone', faq: 'Questions and answers', links: 'Links to other pages', cta: 'A strong line and a button', form: 'Contact, booking, sign-up' }
  const nameOf = (type) => (TH ? NAMES_TH[type] : data.catalog[type]?.label) || type
  // The sections the editor shows as the site does and edits in place. The rest can be moved and set up, but not typed into.
  const INLINE = ['hero', 'text', 'split', 'features', 'steps', 'stats', 'pricing', 'testimonials', 'team', 'gallery', 'info', 'faq', 'links', 'cta', 'statement', 'index']
  const LIBRARY = ['hero', 'statement', 'index', 'split', 'features', 'gallery', 'info', 'pricing', 'testimonials', 'faq', 'steps', 'stats', 'team', 'text', 'cta', 'links', 'form']
  // New items for each list, and the field that holds an item's link, if any.
  const LISTS = {
    features: ['items', () => ({ title: TH ? 'หัวข้อใหม่' : 'New item', text: TH ? 'รายละเอียดสั้น ๆ' : 'A short description' })],
    steps: ['items', () => ({ title: TH ? 'ขั้นตอนใหม่' : 'New step' })],
    stats: ['items', () => ({ value: '1', label: TH ? 'คำอธิบาย' : 'Label' })],
    pricing: ['plans', () => ({ name: TH ? 'แพ็กเกจใหม่' : 'New plan', price: '0' }), 'buttonHref'],
    testimonials: ['items', () => ({ quote: TH ? 'คำพูดจริงของลูกค้า' : 'A real quote', name: TH ? 'ชื่อ' : 'Name' })],
    team: ['members', () => ({ name: TH ? 'ชื่อ' : 'Name' })],
    gallery: ['images', () => ({ imageUrl: 'https://', imageAlt: TH ? 'รูป' : 'Photo' })],
    info: ['items', () => ({ label: TH ? 'หัวข้อ' : 'Label', value: TH ? 'ข้อมูล' : 'Value' })],
    faq: ['items', () => ({ question: TH ? 'คำถาม' : 'Question', answer: TH ? 'คำตอบ' : 'Answer' })],
    links: ['items', () => ({ label: TH ? 'ลิงก์ใหม่' : 'New link', href: '/' }), 'href'],
    index: ['items', () => ({ title: TH ? 'ชื่อผลงาน' : 'Project name', kind: TH ? 'ประเภท' : 'Kind', year: String(new Date().getFullYear()) }), 'href'],
  }
  const STARTS = {
    hero: { type: 'hero', eyebrow: TH ? 'คำโปรยสั้น ๆ' : 'A short line', heading: TH ? 'หัวข้อหลัก' : 'Your main heading', text: TH ? 'อธิบายสั้น ๆ ว่าคุณทำอะไร' : 'Say in a sentence what you do.', buttonLabel: TH ? 'ติดต่อเรา' : 'Contact us', buttonHref: '#contact' },
    statement: { type: 'statement', label: TH ? 'เกี่ยวกับเรา' : 'About', text: TH ? 'ประโยคเดียวที่บอกว่าคุณทำอะไร' : 'One sentence that says what you do and for whom.' },
    index: { type: 'index', heading: TH ? 'ผลงาน' : 'Selected work', items: [1, 2, 3].map(() => LISTS.index[1]()) },
    text: { type: 'text', heading: TH ? 'หัวข้อ' : 'Heading', body: TH ? 'พิมพ์ข้อความของคุณที่นี่' : 'Write your text here.' },
    split: { type: 'split', heading: TH ? 'เรื่องราวของเรา' : 'Our story', body: TH ? 'เล่าที่มาของร้านด้วยคำของคุณเอง' : 'Tell your story in your own words.', imageUrl: 'https://', imageAlt: TH ? 'รูป' : 'Photo' },
    features: { type: 'features', heading: TH ? 'สิ่งที่เรามีให้' : 'What we offer', items: [1, 2, 3].map(() => LISTS.features[1]()) },
    steps: { type: 'steps', heading: TH ? 'ขั้นตอน' : 'How it works', items: [1, 2, 3].map((n) => ({ title: TH ? `ขั้นตอนที่ ${n}` : `Step ${n}` })) },
    stats: { type: 'stats', heading: TH ? 'ตัวเลขของเรา' : 'In numbers', items: [LISTS.stats[1]()] },
    pricing: { type: 'pricing', heading: TH ? 'ราคา' : 'Prices', plans: [LISTS.pricing[1](), LISTS.pricing[1]()] },
    testimonials: { type: 'testimonials', heading: TH ? 'ลูกค้าพูดถึงเรา' : 'What customers say', items: [LISTS.testimonials[1]()] },
    team: { type: 'team', heading: TH ? 'ทีมของเรา' : 'Our team', members: [LISTS.team[1](), LISTS.team[1]()] },
    gallery: { type: 'gallery', heading: TH ? 'แกลเลอรี' : 'Gallery', images: [1, 2, 3].map(() => LISTS.gallery[1]()) },
    info: { type: 'info', id: 'hours', heading: TH ? 'เวลาเปิด' : 'Opening hours', items: [{ label: TH ? 'จันทร์–ศุกร์' : 'Mon–Fri', value: '09:00–18:00' }, { label: TH ? 'เสาร์–อาทิตย์' : 'Sat–Sun', value: '10:00–16:00' }] },
    faq: { type: 'faq', heading: TH ? 'คำถามที่พบบ่อย' : 'Questions', items: [LISTS.faq[1]()] },
    links: { type: 'links', heading: TH ? 'ลิงก์' : 'Links', items: [LISTS.links[1]()] },
    cta: { type: 'cta', heading: TH ? 'ข้อความเชิญชวน' : 'Ready to start?', buttonLabel: TH ? 'เริ่มเลย' : 'Get started', buttonHref: '#contact' },
  }
  const startFor = (type) => structuredClone(STARTS[type] || data.catalog[type]?.start || { type })

  // ---- state ----------------------------------------------------------------------------------
  let blocks = data.blocks
  const history = []
  let selected = -1
  let dirty = false
  let saving = false
  let saveTimer = null

  const snapshot = () => JSON.stringify(blocks)
  function changed(before) {
    history.push(before)
    if (history.length > 50) history.shift()
    els.undo.disabled = false
    dirty = true
    setStatus('unsaved')
    clearTimeout(saveTimer)
    saveTimer = setTimeout(save, 1200)
  }
  function edit(fn, { rerender = true } = {}) {
    const before = snapshot()
    fn()
    if (snapshot() === before) return
    changed(before)
    if (rerender) render()
  }
  function undo() {
    const last = history.pop()
    if (!last) return
    blocks = JSON.parse(last)
    els.undo.disabled = history.length === 0
    dirty = true
    setStatus('unsaved')
    clearTimeout(saveTimer)
    saveTimer = setTimeout(save, 800)
    render()
    hideToast()
  }

  // ---- saving ---------------------------------------------------------------------------------
  function setStatus(state, message) {
    els.status.dataset.state = state
    els.status.textContent = state === 'saved' ? W.saved : state === 'saving' ? W.saving : state === 'error' ? `${W.notSaved}: ${message}` : W.unsaved
  }
  async function save() {
    clearTimeout(saveTimer)
    if (saving) { saveTimer = setTimeout(save, 600); return false }
    if (!dirty) return true
    saving = true
    setStatus('saving')
    const sent = snapshot()
    try {
      const response = await fetch(`${data.base}/editor/${data.slug}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ blocks }) })
      const body = await response.json().catch(() => ({}))
      if (!response.ok) {
        // A section with an empty required box: say which one in plain words and show it.
        if (typeof body.block === 'number' && blocks[body.block]) {
          select(body.block, true)
          throw new Error(W.needs(nameOf(blocks[body.block].type)))
        }
        throw new Error(body.error || `${response.status}`)
      }
      if (snapshot() === sent) { dirty = false; setStatus('saved') } else saveTimer = setTimeout(save, 600)
      return true
    } catch (error) {
      setStatus('error', String(error.message || error))
      return false
    } finally {
      saving = false
    }
  }
  addEventListener('beforeunload', (event) => { if (dirty) { event.preventDefault(); event.returnValue = W.leave } })

  // ---- small DOM helpers ----------------------------------------------------------------------------
  function h(tag, attrs, ...children) {
    const el = document.createElement(tag)
    for (const [key, value] of Object.entries(attrs || {})) {
      if (value == null || value === false) continue
      if (key === 'class') el.className = value
      else if (key === 'text') el.textContent = value
      else if (key.startsWith('on')) el.addEventListener(key.slice(2), value)
      else el.setAttribute(key, value === true ? '' : value)
    }
    for (const child of children.flat()) if (child != null && child !== false) el.append(child)
    return el
  }
  const ICONS = {
    grip: 'M9 5.5a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0Zm9 0a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0ZM9 12a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0Zm9 0a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0ZM9 18.5a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0Zm9 0a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0Z',
    up: 'M12 19V5M5 12l7-7 7 7', down: 'M12 5v14M5 12l7 7 7-7', gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z',
    dup: 'M9 9h11v11H9zM5 15V4h11', del: 'M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3', plus: 'M12 5v14M5 12h14', x: 'M6 6l12 12M18 6 6 18', link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
  }
  const icon = (name) => {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    svg.setAttribute('viewBox', '0 0 24 24')
    svg.setAttribute('class', `ed-i${name === 'grip' ? ' ed-i--fill' : ''}`)
    svg.setAttribute('aria-hidden', 'true')
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path')
    path.setAttribute('d', ICONS[name])
    svg.append(path)
    return svg
  }
  const getPath = (obj, path) => path.split('.').reduce((value, key) => (value == null ? undefined : value[key]), obj)
  function setPath(obj, path, value) {
    const keys = path.split('.')
    const last = keys.pop()
    const target = keys.reduce((value, key) => value[key], obj)
    if (value === '' || value == null) delete target[last]
    else target[last] = value
  }
  // Uploaded photos are shown through the back office, so they appear before the site's first publish too.
  const shown = (url) => (/^\/media\/\d+$/.test(url) ? `${data.base}/editor/${data.slug}/media/${url.split('/')[2]}` : url)
  const goodImage = (url) => typeof url === 'string' && (/^\/media\/\d+$/.test(url) || (url.startsWith('https://') && url.length > 8))

  // ---- rendering one section as the site does, with editable text ---------------------------------
  // f(): an editable text. Empty optional texts show only while their section is selected.
  function f(tag, cls, block, path, { multi = false } = {}) {
    const value = getPath(block, path)
    const el = h(tag, { class: `${cls || ''} ed-text${value ? '' : ' ed-empty'}`.trim(), contenteditable: 'true', spellcheck: 'false', 'data-f': path, 'data-ph': W.type })
    if (multi) el.dataset.multi = ''
    el.textContent = value == null ? '' : String(value)
    return el
  }
  function photo(block, path, altPath, cls) {
    const url = getPath(block, path)
    const has = goodImage(url)
    const el = h('div', { class: `ed-photo ${cls || ''}${has ? '' : ' ed-photo--empty'}`, role: 'button', tabindex: '0', 'data-img': path, 'data-alt': altPath, 'aria-label': W.choosePhoto })
    if (has) el.append(h('img', { src: shown(url), alt: getPath(block, altPath) || '', loading: 'lazy', referrerpolicy: 'no-referrer' }))
    else el.append(h('span', { text: W.addPhoto }))
    return el
  }
  const btn = (block, path = 'buttonLabel') => f('span', 'button', block, path)
  const sec = (name, tone, ...inner) => h('section', { class: `block block--${name} tone-${['tint', 'dark'].includes(tone) ? tone : 'plain'}` }, ...inner)
  const headOf = (block) => h('div', { class: 'section-head' }, f('h2', '', block, 'heading'), 'intro' in (data.catalog[block.type]?.fields.reduce((all, field) => ({ ...all, [field.key]: 1 }), {}) || {}) ? f('p', 'intro', block, 'intro', { multi: true }) : null)
  function list(block, make, wrap) {
    const [key] = LISTS[block.type]
    const items = Array.isArray(block[key]) ? block[key] : []
    const children = items.map((item, index) => {
      const el = make(item, `${key}.${index}`, index)
      el.classList.add('ed-item')
      el.dataset.item = `${key}.${index}`
      return el
    })
    wrap.append(...children, h('button', { type: 'button', class: 'ed-add-item', 'data-act': 'add-item', 'data-list': key }, icon('plus'), W.addItem))
    return wrap
  }
  const R = {
    hero(b, first) {
      const layout = goodImage(b.imageUrl) ? b.layout || 'split' : b.layout === 'centered' ? 'centered' : 'plain'
      const copy = h('div', { class: 'hero__copy' }, f('p', 'eyebrow', b, 'eyebrow'), f(first ? 'h1' : 'h2', '', b, 'heading'), f('p', 'lead', b, 'text', { multi: true }), btn(b))
      const display = b.layout === 'display'
      const image = photo(b, 'imageUrl', 'imageAlt', display ? 'hero__wide' : layout === 'cover' ? 'hero__media' : 'hero__image')
      if (display) return h('section', { class: `block block--hero hero--display tone-${b.tone || 'plain'}` }, h('div', { class: 'wrap hero' }, copy), image)
      return h('section', { class: `block block--hero hero--${layout} tone-${b.tone || 'plain'}` }, layout === 'cover' ? image : null, h('div', { class: 'wrap hero' }, copy, layout === 'cover' ? null : image))
    },
    statement: (b) => sec('statement', b.tone, h('div', { class: 'wrap statement' }, f('p', 'eyebrow', b, 'label'), h('div', {}, f('p', 'statement__text', b, 'text', { multi: true }), btn(b)))),
    index: (b) => sec('index', b.tone, h('div', { class: 'wrap' }, headOf(b), list(b, (item, p, i) => h('div', { class: 'index__row' }, h('span', { class: 'index__no', text: String(i + 1).padStart(2, '0') }), f('span', 'index__title', b, `${p}.title`), f('span', 'index__kind', b, `${p}.kind`), f('span', 'index__year', b, `${p}.year`)), h('div', { class: 'index' })))),
    text: (b) => sec('text', b.tone, h('div', { class: 'wrap prose' }, f('h2', '', b, 'heading'), f('div', 'pre-line ed-paras', b, 'body', { multi: true }))),
    split: (b) => sec('split', b.tone, h('div', { class: `wrap split split--image-${b.imageSide === 'left' ? 'left' : 'right'}` }, h('div', { class: 'split__copy' }, f('h2', '', b, 'heading'), f('div', 'pre-line ed-paras', b, 'body', { multi: true }), btn(b)), photo(b, 'imageUrl', 'imageAlt', 'split__image'))),
    features: (b) => sec('features', b.tone, h('div', { class: 'wrap' }, headOf(b), list(b, (item, p) => h('article', { class: 'card' }, f('h3', '', b, `${p}.title`), f('p', 'pre-line', b, `${p}.text`, { multi: true })), h('div', { class: 'grid features' })))),
    steps: (b) => sec('steps', b.tone, h('div', { class: 'wrap' }, headOf(b), list(b, (item, p) => h('li', {}, f('h3', '', b, `${p}.title`), f('p', 'pre-line', b, `${p}.text`, { multi: true })), h('ol', { class: 'steps' })))),
    stats: (b) => sec('stats', b.tone, h('div', { class: 'wrap' }, headOf(b), list(b, (item, p) => h('div', {}, f('dd', '', b, `${p}.value`), f('dt', '', b, `${p}.label`)), h('dl', { class: 'stats' })))),
    pricing: (b) => sec('pricing', b.tone, h('div', { class: 'wrap' }, headOf(b), list(b, (item, p) => h('article', { class: `card plan${item.highlighted ? ' plan--highlighted' : ''}` }, f('h3', '', b, `${p}.name`), f('p', 'plan__price', b, `${p}.price`), f('p', 'plan__note', b, `${p}.note`), f('div', 'pre-line ed-lines', b, `${p}.features`, { multi: true }), f('span', 'button', b, `${p}.buttonLabel`)), h('div', { class: 'grid pricing' })))),
    testimonials: (b) => sec('testimonials', b.tone, h('div', { class: 'wrap' }, headOf(b), list(b, (item, p) => h('figure', { class: 'card quote' }, f('blockquote', '', b, `${p}.quote`, { multi: true }), h('figcaption', {}, f('strong', '', b, `${p}.name`), f('span', '', b, `${p}.role`))), h('div', { class: 'grid testimonials' })))),
    team: (b) => sec('team', b.tone, h('div', { class: 'wrap' }, headOf(b), list(b, (item, p) => h('article', {}, photo(b, `${p}.imageUrl`, `${p}.name`, 'team__photo'), f('h3', '', b, `${p}.name`), f('p', 'team__role', b, `${p}.role`), f('p', 'pre-line', b, `${p}.text`, { multi: true })), h('div', { class: 'grid team' })))),
    // Edge-to-edge tiles look as visitors see them: the caption and the button sit on the photo.
    gallery: (b) =>
      b.layout === 'bleed'
        ? sec('gallery block--bleed', b.tone, h('div', { class: 'wrap' }, headOf(b)), list(b, (item, p) => h('figure', { class: 'tile' }, photo(b, `${p}.imageUrl`, `${p}.imageAlt`), h('span', { class: 'tile__words' }, f('span', 'tile__caption', b, `${p}.caption`), f('span', 'tile__button', b, `${p}.buttonLabel`))), h('div', { class: `tiles tiles--${Math.min(Math.max((b.images || []).length, 1), 3)}` })))
        : sec('gallery', b.tone, h('div', { class: 'wrap' }, headOf(b), list(b, (item, p) => h('figure', {}, photo(b, `${p}.imageUrl`, `${p}.imageAlt`), f('figcaption', '', b, `${p}.caption`)), h('div', { class: 'gallery' })))),
    info: (b) => sec('info', b.tone, h('div', { class: 'wrap info' }, f('h2', '', b, 'heading'), h('div', {}, list(b, (item, p) => h('div', {}, f('dt', '', b, `${p}.label`), f('dd', 'pre-line', b, `${p}.value`, { multi: true })), h('dl', {})), btn(b)))),
    faq: (b) => sec('faq', b.tone, h('div', { class: 'wrap info' }, f('h2', '', b, 'heading'), list(b, (item, p) => h('div', { class: 'ed-faq' }, f('p', 'ed-faq__q', b, `${p}.question`), f('div', 'pre-line', b, `${p}.answer`, { multi: true })), h('div', {})))),
    links: (b) => sec('links', b.tone, h('div', { class: 'wrap' }, headOf(b), list(b, (item, p) => h('div', { class: 'card link-card' }, f('h3', '', b, `${p}.label`), f('p', 'pre-line', b, `${p}.text`, { multi: true })), h('div', { class: 'grid' })))),
    cta: (b) => sec('cta', b.tone || 'dark', h('div', { class: 'wrap cta' }, h('div', {}, f('h2', '', b, 'heading'), f('p', 'pre-line', b, 'text', { multi: true })), btn(b))),
  }
  function locked(b) {
    const title = b.heading || b.title || b.name || b.collection || b.table || ''
    return sec('ed-locked', 'plain', h('div', { class: 'wrap ed-locked' }, h('p', { class: 'ed-locked__kind', text: `${nameOf(b.type)} · ${W.locked}` }), title ? h('h2', { text: title }) : null, h('p', { class: 'ed-locked__help', text: W.lockedHelp }), h('a', { class: 'button button--ghost', href: `${data.base}/page/${data.slug}` , text: W.openForm })))
  }

  function blockTools(index, type) {
    const tb = (act, name, label, extra = {}) => h('button', { type: 'button', 'data-act': act, title: label, 'aria-label': label, ...extra }, icon(name))
    return h('div', { class: 'ed-tools', contenteditable: 'false' },
      h('button', { type: 'button', class: 'ed-grip', 'data-drag': String(index), title: W.move, 'aria-label': `${W.move}: ${nameOf(type)}` }, icon('grip')),
      h('span', { class: 'ed-tools__name', text: nameOf(type) }),
      tb('up', 'up', W.up), tb('down', 'down', W.down), tb('settings', 'gear', W.settings), tb('dup', 'dup', W.duplicate), tb('del', 'del', W.remove))
  }
  function render() {
    const scroll = els.stage.scrollTop
    const nodes = blocks.map((block, index) => {
      const inner = INLINE.includes(block.type) ? R[block.type](block, index === blocks.findIndex((b) => b.type === 'hero')) : locked(block)
      const wrap = h('div', { class: `ed-blk${index === selected ? ' is-sel' : ''}`, 'data-i': String(index), 'data-type': block.type }, blockTools(index, block.type), inner,
        h('button', { type: 'button', class: 'ed-add-between', 'data-act': 'add-after', title: W.addHere }, icon('plus'), W.addSection))
      return wrap
    })
    els.page.replaceChildren(...nodes)
    if (!blocks.length) els.page.append(h('p', { class: 'ed-empty-page', text: W.empty }))
    els.stage.scrollTop = scroll
  }

  Object.assign(W, TH
    ? { history: 'ประวัติ', hHint: 'ทุกครั้งที่บันทึกจะเก็บไว้ คลิกเพื่อดู แล้วกู้คืนได้ในคลิกเดียว', hPage: 'หน้านี้', hSite: 'ทั้งเว็บ · ที่เคยเผยแพร่', hNow: 'ตอนนี้', hLive: 'ออนไลน์อยู่', hEmpty: 'ยังไม่มีประวัติ แก้หน้าแล้วจะเริ่มเก็บ', hRestore: 'กู้คืนแบบนี้', hBack: 'กลับไปแก้ต่อ', hSaved: 'บันทึกเมื่อ {when}', hKept: 'หน้าตอนนี้จะเก็บไว้ในประวัติ ย้อนกลับได้เสมอ', hSiteAsk: 'ย้อนทั้งเว็บกลับไปเป็นแบบที่เผยแพร่เมื่อ {when}?\nคนที่เข้าเว็บจะเห็นแบบนั้นทันที ส่วนหน้าตอนนี้จะเก็บไว้ในประวัติของแต่ละหน้า', hRestoring: 'กำลังกู้คืน…', justNow: 'เมื่อสักครู่', minutesAgo: '{n} นาทีที่แล้ว', today: 'วันนี้ {time}', yesterday: 'เมื่อวาน {time}' }
    : { history: 'History', hHint: 'Every save is kept. Click one to see it, and put it back in one click.', hPage: 'This page', hSite: 'Whole site · published versions', hNow: 'Now', hLive: 'Live', hEmpty: 'No history yet. It starts with your first change.', hRestore: 'Restore this version', hBack: 'Back to editing', hSaved: 'Saved {when}', hKept: 'The page as it is now stays in the history, so you can always go back.', hSiteAsk: 'Put the whole site back to the version published {when}?\nVisitors see it at once. The pages as they are now are kept in each page’s history.', hRestoring: 'Restoring…', justNow: 'just now', minutesAgo: '{n} min ago', today: 'Today {time}', yesterday: 'Yesterday {time}' })

  // ---- the frame: top bar, library, stage --------------------------------------------------------
  const els = {}
  function frame() {
    els.status = h('span', { class: 'ed-status', role: 'status', 'data-state': 'saved', text: W.saved })
    els.undo = h('button', { type: 'button', class: 'ed-btn', disabled: true, onclick: undo, text: W.undo })
    // The page list, with adding a page and deleting this one at its end, so both are always one click away.
    const pagePick = h('select', { class: 'ed-select', 'aria-label': W.page, onchange: async (event) => {
      const chosen = event.target.value
      event.target.value = data.slug
      try {
        if (chosen === '__add') {
          const title = (prompt(W.newPageName) || '').trim()
          if (!title || !(await save())) return
          location.href = (await post('new-page', { title })).url
        } else if (chosen === '__delete') {
          const here = data.pages.find((page) => page.slug === data.slug)
          if (!confirm(W.deleteSure(here?.title || data.slug))) return
          await post('delete-page', {})
          location.href = `${data.base}/editor/home`
        } else if (await save()) location.href = `${data.base}/editor/${chosen}`
      } catch (error) { alert(String(error.message || error)) }
    } },
      (data.pages.some((page) => page.slug === 'home') ? data.pages : [{ slug: 'home', title: data.siteName }, ...data.pages]).map((page) => h('option', { value: page.slug, selected: page.slug === data.slug || null, text: `${page.title} (/${page.slug === 'home' ? '' : page.slug})` })),
      h('option', { value: '__add', text: W.addPageItem }),
      data.slug !== 'home' && data.pages.some((page) => page.slug === data.slug) ? h('option', { value: '__delete', text: W.deletePageItem }) : null)
    els.publish = data.canPublish ? h('button', { type: 'button', class: 'ed-btn ed-btn--primary', onclick: () => publish(false), text: W.publish }) : null
    const bar = h('header', { class: 'ed-bar' },
      h('a', { class: 'ed-mark', href: data.dashboard || data.base, title: W.back, text: 'WE' }),
      h('div', { class: 'ed-bar__site' }, h('strong', { text: data.siteName }), h('span', { class: 'ed-bar__page' }, pagePick, data.published ? null : h('em', { text: W.hidden }))),
      els.status,
      h('div', { class: 'ed-bar__acts' }, h('a', { class: 'ed-btn', href: data.dashboard || data.base, text: W.more }), els.undo,
        h('button', { type: 'button', class: 'ed-btn', onclick: openHistory, text: W.history }),
        h('a', { class: 'ed-btn', href: `${data.base}/preview${data.slug === 'home' ? '' : `/${data.slug}`}`, target: '_blank', rel: 'noopener', text: W.view }),
        h('a', { class: 'ed-btn ed-btn--wide', href: `${data.base}/starters`, text: W.templates }), els.publish))
    els.addPanel = h('div', { class: 'ed-panel', 'data-panel': 'add' }, h('h2', { text: W.library }), h('p', { text: W.libraryHelp }),
      h('ul', {}, LIBRARY.filter((type) => data.catalog[type]).map((type) => h('li', {}, libCard(type)))), els.addShop = h('div', {}))
    els.tabs = h('nav', { class: 'ed-tabs', 'aria-label': W.more })
    els.panelBody = h('div', { class: 'ed-panel-body' }, els.addPanel)
    els.lib = h('aside', { class: 'ed-lib', 'aria-label': W.library }, els.tabs, els.panelBody)
    els.page = h('div', { class: 'ed-page', id: 'ed-page' })
    let hintSeen = false
    try { hintSeen = localStorage.getItem('we-editor-hint') === '1' } catch {}
    const hint = hintSeen ? null : h('p', { class: 'ed-hint' }, h('span', { text: W.hint }), h('button', { type: 'button', text: W.gotIt, onclick: (event) => { event.target.parentElement.remove(); try { localStorage.setItem('we-editor-hint', '1') } catch {} } }))
    const keep = data.keepKey ? h('p', { class: 'ed-keep' }, h('span', { text: `${W.keepKey} ` }), h('a', { href: `${data.dashboard}#owner-account`, text: W.keepKeyLink })) : null
    els.stage = h('main', { class: 'ed-stage' }, keep, hint, h('div', { class: 'ed-site' }, els.page),
      h('button', { type: 'button', class: 'ed-add-end', 'data-act': 'add-end' }, icon('plus'), W.addSection))
    els.toast = h('div', { class: 'ed-toast', role: 'status', hidden: true }, h('span'), h('button', { type: 'button', text: W.undo, onclick: undo }))
    // Inside the Edit with AI page that page has its own bar, so the editor's few controls go to the top of the side panel
    // and the website gets the whole canvas.
    if (window.top !== window) {
      root.classList.add('ed-framed')
      els.lib.prepend(bar)
      root.replaceChildren(h('div', { class: 'ed-work' }, els.lib, els.stage), els.toast)
    } else root.replaceChildren(bar, h('div', { class: 'ed-work' }, els.lib, els.stage), els.toast)
  }
  function libCard(type, asButton = false) {
    const desc = (TH ? DESC_TH : DESC_EN)[type] || ''
    return h(asButton ? 'button' : 'div', { class: 'ed-card', 'data-new': type, ...(asButton ? { type: 'button' } : { role: 'button', tabindex: '0' }) }, h('b', { text: nameOf(type) }), h('small', { text: desc }))
  }

  // ---- history: the page's saved copies and the site's published versions ---------------------------
  // A copy opens full screen as visitors would see it; putting it back keeps the page as it is now in the history.
  const fill = (text, values) => String(text).replace(/\{(\w+)\}/g, (_, key) => values[key] ?? '')
  const ago = (at) => {
    const date = new Date(at)
    if (Number.isNaN(date.getTime())) return ''
    const minutes = Math.round((Date.now() - date.getTime()) / 60000)
    const time = date.toLocaleTimeString(TH ? 'th-TH' : 'en-GB', { hour: '2-digit', minute: '2-digit' })
    if (minutes < 1) return W.justNow
    if (minutes < 60) return fill(W.minutesAgo, { n: minutes })
    const day = (value) => new Date(value.getFullYear(), value.getMonth(), value.getDate()).getTime()
    const days = Math.round((day(new Date()) - day(date)) / 86400000)
    if (days === 0) return fill(W.today, { time })
    if (days === 1) return fill(W.yesterday, { time })
    return `${date.toLocaleDateString(TH ? 'th-TH' : 'en-GB', { day: 'numeric', month: 'short', ...(days > 300 ? { year: 'numeric' } : {}) })} ${time}`
  }
  const histTag = (text) => (text ? h('span', { class: 'ed-tag', text }) : null)
  async function openHistory() {
    let list
    try {
      if (!(await save())) return
      const response = await fetch(`${data.base}/editor/${data.slug}/history`)
      list = await response.json()
      if (!response.ok) throw new Error(list.error || response.statusText)
    } catch (error) {
      toast(error.message)
      return
    }
    const row = (label, tags, onclick, note) => h('li', {}, h(onclick ? 'button' : 'div', { class: `ed-list__row ed-hist${onclick ? '' : ' is-here'}`, ...(onclick ? { type: 'button', onclick } : {}) },
      h('span', { class: 'ed-hist__top' }, h('b', { text: label }), ...tags), note ? h('small', { text: note }) : null))
    const versions = list.site?.versions ?? []
    openSheet(W.history, [
      h('p', { class: 'ed-note', text: W.hHint }),
      h('h3', { class: 'ed-hist__head', text: W.hPage }),
      h('ul', { class: 'ed-hist__list' },
        row(W.hNow, [histTag(list.current?.live ? W.hLive : '')]),
        list.pages.map((copy) => row(ago(copy.at), [histTag(copy.live ? W.hLive : ''), histTag(copy.published ? '' : W.hidden)], () => showCopy(copy)))),
      list.pages.length ? null : h('p', { class: 'ed-note', text: W.hEmpty }),
      versions.length ? h('h3', { class: 'ed-hist__head', text: W.hSite }) : null,
      versions.length ? h('ul', { class: 'ed-hist__list' }, versions.map((version) => row(ago(version.created_at), [histTag(version.id === list.site.live ? W.hLive : '')], () => restoreSite(version), version.note))) : null,
    ])
  }
  let historyView = null
  function showCopy(copy) {
    closeSheet()
    closeCopy()
    historyView = h('div', { class: 'ed-hview', role: 'dialog', 'aria-modal': 'true', 'aria-label': W.history },
      h('div', { class: 'ed-hview__bar' },
        h('button', { type: 'button', class: 'ed-btn', onclick: closeCopy, text: `← ${W.hBack}` }),
        h('span', { class: 'ed-hview__what' }, h('b', { text: fill(W.hSaved, { when: ago(copy.at) }) }), h('small', { text: W.hKept })),
        h('button', { type: 'button', class: 'ed-btn ed-btn--primary', onclick: () => putBack({ id: copy.id }), text: W.hRestore })),
      h('iframe', { src: `${data.base}/editor/${data.slug}/history?show=${copy.id}`, title: W.history }))
    document.body.append(historyView)
  }
  function closeCopy() { historyView?.remove(); historyView = null }
  async function putBack(body) {
    try {
      if (!(await save())) return
      toast(W.hRestoring)
      const response = await fetch(`${data.base}/editor/${data.slug}/restore`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      const answer = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(answer.error || response.statusText)
      location.reload()
    } catch (error) {
      toast(error.message)
    }
  }
  function restoreSite(version) {
    if (confirm(fill(W.hSiteAsk, { when: ago(version.created_at) }))) { closeSheet(); putBack({ id: version.id, site: true }) }
  }
  addEventListener('keydown', (event) => { if (event.key === 'Escape' && historyView) closeCopy() })

  // ---- toast ----------------------------------------------------------------------------------------
  let toastTimer
  function toast(text, withUndo = false) {
    els.toast.firstChild.textContent = text
    els.toast.lastChild.hidden = !withUndo
    els.toast.hidden = false
    clearTimeout(toastTimer)
    toastTimer = setTimeout(hideToast, 6000)
  }
  const hideToast = () => { els.toast.hidden = true }

  // ---- sheets: add a section, photos, settings, links ---------------------------------------------
  let sheet = null
  function openSheet(title, body, onClose) {
    closeSheet()
    const close = h('button', { type: 'button', class: 'ed-x', 'aria-label': W.close, onclick: closeSheet }, icon('x'))
    sheet = h('div', { class: 'ed-veil', onclick: (event) => { if (event.target === sheet) closeSheet() } },
      h('div', { class: 'ed-sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': title }, h('header', {}, h('h2', { text: title }), close), h('div', { class: 'ed-sheet__body' }, body)))
    sheet.onClose = onClose
    sheet.returnTo = document.activeElement
    document.body.append(sheet)
    close.focus()
  }
  function closeSheet() {
    if (!sheet) return
    const was = sheet
    sheet = null
    was.remove()
    was.onClose?.()
    was.returnTo?.focus?.()
  }
  addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && sheet) closeSheet()
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z' && !event.shiftKey && !event.target.closest?.('[contenteditable="true"], input, textarea')) { event.preventDefault(); undo() }
  })

  function insertAt(index, type) {
    document.body.classList.remove('ed-is-empty')
    document.querySelector('.ed-start')?.remove()
    edit(() => blocks.splice(index, 0, startFor(type)))
    select(index, true)
  }
  function openAdd(index) {
    const grid = h('div', { class: 'ed-cards' }, LIBRARY.filter((type) => data.catalog[type]).map((type) => libCard(type, true)))
    grid.addEventListener('click', (event) => {
      const card = event.target.closest('[data-new]')
      if (!card) return
      closeSheet()
      insertAt(index, card.dataset.new)
    })
    openSheet(W.addSection, grid)
  }

  function openPhotos(path, altPath) {
    const index = selected
    const status = h('p', { class: 'ed-note', text: W.photoTooBig })
    const file = h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp,image/gif', hidden: true })
    const choose = (url) => { closeSheet(); edit(() => setPath(blocks[index], path, url)) }
    const grid = h('div', { class: 'ed-photos' }, data.media.length ? data.media.map((image) => h('button', { type: 'button', class: 'ed-photo-pick', title: image.name, onclick: () => choose(image.url) }, h('img', { src: shown(image.url), alt: image.name, loading: 'lazy' }))) : h('p', { class: 'ed-note', text: W.noPhotos }))
    const alt = h('input', { class: 'ed-input', value: getPath(blocks[index], altPath) || '', maxlength: '200' })
    const upload = h('button', { type: 'button', class: 'ed-btn ed-btn--primary', text: W.upload, onclick: () => file.click() })
    file.addEventListener('change', async () => {
      const chosen = file.files?.[0]
      if (!chosen) return
      upload.disabled = true
      status.textContent = W.uploading
      try {
        const body = new FormData()
        body.append('file', await shrink(chosen), chosen.name.replace(/\.[^.]+$/, '') + '.jpg')
        const response = await fetch(`${data.base}/editor/${data.slug}/image`, { method: 'POST', body })
        const result = await response.json().catch(() => ({}))
        if (!response.ok || !result.url) throw new Error(result.error || `${response.status}`)
        data.media.unshift({ name: chosen.name, url: result.url })
        choose(result.url)
      } catch (error) {
        status.textContent = String(error.message || error)
        upload.disabled = false
      }
    })
    const hasPhoto = goodImage(getPath(blocks[index], path))
    openSheet(W.choosePhoto, [grid, h('div', { class: 'ed-row' }, upload, file, hasPhoto ? h('button', { type: 'button', class: 'ed-btn', text: W.removePhoto, onclick: () => choose(required(blocks[index].type, path) ? 'https://' : '') }) : null), status,
      altPath ? h('label', { class: 'ed-field' }, h('span', { text: W.photoAlt }), alt) : null], () => {
      if (altPath && blocks[index] && alt.value.trim() !== (getPath(blocks[index], altPath) || '')) edit(() => setPath(blocks[index], altPath, alt.value.trim()))
    })
  }
  // A photo these sections can't be without: removing it leaves an empty link, which shows no picture.
  const required = (type, path) => (type === 'split' && path === 'imageUrl') || (type === 'gallery' && /^images\.\d+\.imageUrl$/.test(path))
  // Photos are made at most 1600px wide as JPEG, so a phone photo fits the 1 MB limit.
  function shrink(file) {
    return new Promise((resolve) => {
      if (file.type === 'image/gif' || file.size < 400_000) return resolve(file)
      const image = new Image()
      const url = URL.createObjectURL(file)
      image.onload = () => {
        URL.revokeObjectURL(url)
        const scale = Math.min(1, 1600 / Math.max(image.width, image.height))
        const canvas = h('canvas', { width: String(Math.round(image.width * scale)), height: String(Math.round(image.height * scale)) })
        canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height)
        canvas.toBlob((blob) => resolve(blob || file), 'image/jpeg', 0.84)
      }
      image.onerror = () => { URL.revokeObjectURL(url); resolve(file) }
      image.src = url
    })
  }

  function openSettings(index) {
    const block = blocks[index]
    const fields = data.catalog[block.type]?.fields || []
    const inputs = fields.map((field) => {
      const value = block[field.key]
      let input
      if (field.kind === 'bool') input = h('input', { type: 'checkbox', checked: value ? true : null })
      else if (field.kind === 'select') input = h('select', { class: 'ed-input' }, (field.options || []).map((option) => h('option', { value: option.value, selected: option.value === (value ?? '') || null, text: option.label || '—' })))
      else if (field.kind === 'long' || field.kind === 'lines') input = h('textarea', { class: 'ed-input', rows: '3' })
      else input = h('input', { class: 'ed-input', type: field.kind === 'number' ? 'number' : 'text' })
      if (field.kind === 'lines') input.value = Array.isArray(value) ? value.join('\n') : ''
      else if (field.kind !== 'bool' && field.kind !== 'select') input.value = value ?? ''
      input.dataset.key = field.key
      input.dataset.kind = field.kind
      return h('label', { class: field.kind === 'bool' ? 'ed-check' : 'ed-field' }, field.kind === 'bool' ? [input, h('span', { text: field.label })] : [h('span', { text: field.label }), input])
    })
    const apply = h('button', { type: 'button', class: 'ed-btn ed-btn--primary', text: W.done, onclick: () => closeSheet() })
    const extra = INLINE.includes(block.type) ? null : h('a', { class: 'ed-btn', href: `${data.base}/page/${data.slug}`, text: W.openForm })
    openSheet(`${W.settings}: ${nameOf(block.type)}`, [h('div', { class: 'ed-form' }, inputs), h('div', { class: 'ed-row' }, apply, extra)], () => {
      if (!blocks[index]) return
      edit(() => {
        for (const input of sheetInputs(inputs)) {
          const { key, kind } = input.dataset
          let value = kind === 'bool' ? (input.checked ? true : undefined) : input.value.trim()
          if (kind === 'number') value = value === '' ? undefined : Number(value)
          if (kind === 'lines') value = value ? value.split('\n').map((line) => line.trim()).filter(Boolean) : undefined
          if (value === undefined || value === '' || (Array.isArray(value) && !value.length)) delete blocks[index][key]
          else blocks[index][key] = value
        }
      })
    })
  }
  const sheetInputs = (labels) => labels.map((label) => label.querySelector('[data-key]')).filter(Boolean)

  function openLink(index, path) {
    const input = h('input', { class: 'ed-input', value: getPath(blocks[index], path) || '', placeholder: '/about' })
    openSheet(W.link, [h('label', { class: 'ed-field' }, h('span', { text: W.linkHelp }), input), h('div', { class: 'ed-row' }, h('button', { type: 'button', class: 'ed-btn ed-btn--primary', text: W.done, onclick: closeSheet }))], () => {
      if (blocks[index]) edit(() => setPath(blocks[index], path, input.value.trim()))
    })
    input.focus()
  }

  // ---- clicks, typing ---------------------------------------------------------------------------------
  function select(index, scroll = false) {
    selected = index
    for (const el of els.page.querySelectorAll('.ed-blk')) el.classList.toggle('is-sel', Number(el.dataset.i) === index)
    const el = els.page.querySelector(`.ed-blk[data-i="${index}"]`)
    if (el && scroll) {
      el.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
      el.classList.add('ed-flash')
      setTimeout(() => el.classList.remove('ed-flash'), 900)
    }
  }
  let ignoreClick = false
  function onClick(event) {
    if (ignoreClick) { ignoreClick = false; return }
    const add = event.target.closest('[data-act="add-end"]')
    if (add) return openAdd(blocks.length)
    const card = event.target.closest('.ed-lib [data-new]')
    if (card) return insertAt(blocks.length, card.dataset.new)
    const wrap = event.target.closest('.ed-blk')
    if (!wrap) { if (!event.target.closest('.ed-veil, .ed-bar, .ed-toast')) select(-1); return }
    const index = Number(wrap.dataset.i)
    const act = event.target.closest('[data-act]')?.dataset.act
    if (act === 'up' && index > 0) { edit(() => blocks.splice(index - 1, 0, ...blocks.splice(index, 1))); return select(index - 1, true) }
    if (act === 'down' && index < blocks.length - 1) { edit(() => blocks.splice(index + 1, 0, ...blocks.splice(index, 1))); return select(index + 1, true) }
    if (act === 'dup') { edit(() => blocks.splice(index + 1, 0, structuredClone(blocks[index]))); return select(index + 1, true) }
    if (act === 'del') {
      if (blocks.length === 1) return toast(W.last)
      const name = nameOf(blocks[index].type)
      edit(() => blocks.splice(index, 1))
      select(-1)
      return toast(W.deleted(name), true)
    }
    if (act === 'settings') return openSettings(index)
    if (act === 'add-after') return openAdd(index + 1)
    if (act === 'add-item') {
      const [key, make] = LISTS[blocks[index].type]
      edit(() => { blocks[index][key] = [...(blocks[index][key] || []), make()] })
      return select(index)
    }
    if (act === 'remove-item' || act === 'item-link') {
      const path = event.target.closest('[data-item]').dataset.item
      if (act === 'item-link') return openLink(index, `${path}.${LISTS[blocks[index].type][2]}`)
      const [key, at] = path.split('.')
      edit(() => blocks[index][key].splice(Number(at), 1))
      return select(index)
    }
    const pic = event.target.closest('[data-img]')
    if (pic) { select(index); return openPhotos(pic.dataset.img, pic.dataset.alt) }
    if (event.target.closest('.button[data-f]') && !event.target.closest('[data-item]')) select(index)
    if (index !== selected) select(index)
  }
  function onKey(event) {
    const text = event.target.closest?.('[data-f]')
    if (text && event.key === 'Enter' && !('multi' in text.dataset)) { event.preventDefault(); text.blur() }
    const pic = event.target.closest?.('[data-img]')
    if (!text && pic && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); select(Number(pic.closest('.ed-blk').dataset.i)); openPhotos(pic.dataset.img, pic.dataset.alt) }
    const card = event.target.closest?.('.ed-lib [data-new]')
    if (card && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); insertAt(blocks.length, card.dataset.new) }
  }
  let typingBefore = null
  function onFocusIn(event) {
    const text = event.target.closest?.('[data-f]')
    if (!text) return
    typingBefore = snapshot()
    const wrap = text.closest('.ed-blk')
    if (wrap && Number(wrap.dataset.i) !== selected) select(Number(wrap.dataset.i))
  }
  function onInput(event) {
    const text = event.target.closest?.('[data-f]')
    const wrap = text?.closest('.ed-blk')
    if (!text || !wrap) return
    const value = ('multi' in text.dataset ? text.innerText : text.textContent).replace(/ /g, ' ').replace(/\n{3,}/g, '\n\n').trim()
    setPath(blocks[Number(wrap.dataset.i)], text.dataset.f, value)
    text.classList.toggle('ed-empty', !value)
    dirty = true
    setStatus('unsaved')
    clearTimeout(saveTimer)
    saveTimer = setTimeout(save, 1500)
  }
  function onFocusOut(event) {
    const text = event.target.closest?.('[data-f]')
    if (!text || typingBefore == null) return
    if (snapshot() !== typingBefore) { history.push(typingBefore); els.undo.disabled = false }
    typingBefore = null
  }
  function onPaste(event) {
    const text = event.target.closest?.('[data-f]')
    if (!text) return
    event.preventDefault()
    let pasted = event.clipboardData?.getData('text/plain') || ''
    if (!('multi' in text.dataset)) pasted = pasted.replace(/\s*\n\s*/g, ' ')
    document.execCommand('insertText', false, pasted)
  }

  // ---- dragging sections, from the page or the library ------------------------------------------------
  let drag = null
  function onPointerDown(event) {
    if (event.button !== 0) return
    const grip = event.target.closest('.ed-grip')
    const card = event.target.closest('.ed-lib [data-new]')
    const row = event.target.closest('.ed-lib [data-item]')
    const item = row ? (panel?.items || []).find((one) => String(one.id) === row.dataset.item) : null
    if (!grip && !card && !item) return
    event.preventDefault()
    const from = grip ? Number(grip.dataset.drag) : null
    const type = item ? 'split' : card ? card.dataset.new : blocks[from].type
    drag = { from, type, item, startX: event.clientX, startY: event.clientY, moved: false, pointer: event.pointerId, card }
    ;(grip || card || row).setPointerCapture?.(event.pointerId)
  }
  function onPointerMove(event) {
    if (!drag || event.pointerId !== drag.pointer) return
    if (!drag.moved) {
      if (Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) < 5) return
      drag.moved = true
      document.body.classList.add('ed-dragging')
      drag.ghost = h('div', { class: 'ed-ghost', text: drag.item ? drag.item.title : nameOf(drag.type) })
      drag.line = h('div', { class: 'ed-drop-line' })
      document.body.append(drag.ghost)
      if (drag.from != null) els.page.querySelector(`.ed-blk[data-i="${drag.from}"]`)?.classList.add('is-dragged')
    }
    drag.ghost.style.transform = `translate(${event.clientX + 12}px, ${event.clientY + 12}px)`
    const rect = els.stage.getBoundingClientRect()
    const overPage = event.clientX >= rect.left && event.clientX <= rect.right && event.clientY >= rect.top && event.clientY <= rect.bottom
    drag.to = null
    if (overPage) {
      const wraps = [...els.page.querySelectorAll('.ed-blk')]
      let to = wraps.length
      for (const wrap of wraps) {
        const box = wrap.getBoundingClientRect()
        if (event.clientY < box.top + box.height / 2) { to = Number(wrap.dataset.i); break }
      }
      drag.to = to
      const anchor = wraps.find((wrap) => Number(wrap.dataset.i) === to)
      if (anchor) anchor.before(drag.line)
      else els.page.append(drag.line)
    } else drag.line.remove()
    // Scrolling while near the top or bottom of the page area.
    const edge = 70
    drag.scroll = event.clientY < rect.top + edge ? -1 : event.clientY > rect.bottom - edge ? 1 : 0
    if (drag.scroll && !drag.scrolling) {
      drag.scrolling = true
      const step = () => { if (!drag || !drag.scroll) { if (drag) drag.scrolling = false; return } els.stage.scrollTop += drag.scroll * 14; requestAnimationFrame(step) }
      requestAnimationFrame(step)
    }
  }
  function onPointerUp(event) {
    if (!drag || event.pointerId !== drag.pointer) return
    const done = drag
    drag = null
    document.body.classList.remove('ed-dragging')
    done.ghost?.remove()
    done.line?.remove()
    els.page.querySelector('.is-dragged')?.classList.remove('is-dragged')
    // A plain click on a library card is handled by the click that follows. After a drag that click is ignored.
    if (!done.moved) return
    ignoreClick = true
    setTimeout(() => { ignoreClick = false }, 0)
    if (done.to == null) return
    if (done.item) return insertBlock(done.to, blockFromItem(done.item))
    if (done.from == null) return insertAt(done.to, done.type)
    let to = done.to > done.from ? done.to - 1 : done.to
    if (to === done.from) return
    edit(() => blocks.splice(to, 0, ...blocks.splice(done.from, 1)))
    select(to, true)
  }

  // ---- publish, right here ---------------------------------------------------------------------------
  async function publish(anyway = false) {
    if (!(await save())) return
    await loadPanel()
    if (!anyway && panel?.problems?.length) {
      return openSheet(W.problemsT, [h('ul', { class: 'ed-problems' }, panel.problems.slice(0, 12).map((problem) => h('li', { text: problem }))),
        h('div', { class: 'ed-row' }, h('button', { type: 'button', class: 'ed-btn ed-btn--primary', text: W.publishAnyway, onclick: () => { closeSheet(); publish(true) } }), h('button', { type: 'button', class: 'ed-btn', text: W.fixFirst, onclick: closeSheet }))])
    }
    els.publish.disabled = true
    els.publish.textContent = W.publishing
    try {
      await post('publish', {})
      toast(W.published)
      els.toast.firstChild.append(' ', h('a', { href: liveUrl(), target: '_blank', rel: 'noopener', text: W.openLive }))
    } catch (error) {
      toast(String(error.message || error))
    } finally {
      els.publish.disabled = false
      await loadPanel()
    }
  }
  const liveUrl = () => (data.slug === 'home' ? '/' : `/${data.slug}`)

  // ---- the side panel: pages, products, shop, site ----------------------------------------------------
  let panel = null
  let tab = 'add'
  async function post(action, body) {
    const response = await fetch(`${data.base}/editor/${data.slug}/${action}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    const answer = await response.json().catch(() => ({}))
    if (!response.ok) throw Object.assign(new Error(answer.error || `${response.status}`), { field: answer.field })
    return answer
  }
  async function loadPanel() {
    try { panel = await post('panel', {}) } catch { return }
    if (els.publish) {
      const n = panel.waiting
      els.publish.textContent = n ? `${W.publish} (${n})` : W.publish
      els.publish.title = n === 0 ? W.upToDate : n ? W.waiting(n) : ''
    }
    drawTabs()
    if (els.addShop && !els.addShop.firstChild && panel.canProducts && !panel.has?.shop) els.addShop.append(shopifyBox())
    if (els.addShop && panel.has?.shop) els.addShop.replaceChildren()
    if (tab !== 'add') showTab(tab)
  }
  function drawTabs() {
    const has = panel?.has || {}
    // An empty site keeps its tools; the page area says how to start.
    document.body.classList.toggle('ed-is-empty', Boolean(has.empty && !blocks.length))
    if (has.empty && !blocks.length) showEmpty()
    else document.querySelector('.ed-start')?.remove()
    const tabs = [['add', W.tabAdd], ['pages', W.tabPages],
      ...(has.shop && panel?.canProducts ? [['products', W.tabProducts]] : []), ...(has.shop && panel?.owner ? [['shop', W.tabPay]] : []), ...(has.shop && panel?.orders ? [['orders', W.tabOrders]] : []),
      ...(has.members && panel?.owner ? [['members', W.tabMembers]] : []), ...(has.forms ? [['forms', W.tabForms]] : []), ...(has.data && panel?.owner ? [['data', W.tabData]] : []),
      ...(panel?.owner ? [['site', W.tabSite]] : [])]
    if (!tabs.some(([key]) => key === tab)) tab = 'add'
    els.tabs.replaceChildren(...tabs.map(([key, label]) => h('button', { type: 'button', class: 'ed-tab', 'aria-pressed': String(key === tab), onclick: () => showTab(key), text: label })))
  }
  function showTab(key) {
    tab = key
    drawTabs()
    const body = key === 'add' ? els.addPanel : key === 'pages' ? pagesPanel() : key === 'products' ? productsPanel() : key === 'shop' ? shopPanel()
      : key === 'orders' ? ordersPanel() : key === 'members' ? membersPanel() : key === 'forms' ? messagesPanel()
      : key === 'data' ? infoPanel(W.data, [W.tablesCount(panel.has.tables)], null, null, [`${data.base}/data`, W.openTable]) : sitePanel()
    els.panelBody.replaceChildren(body)
  }
  const field = (label, input, note) => h('label', { class: 'ed-field' }, h('span', { text: label }), input, note ? h('small', { class: 'ed-note', text: note }) : null)
  const check = (label, input) => h('label', { class: 'ed-check' }, input, h('span', { text: label }))
  const input = (value, attrs = {}) => { const el = h('input', { class: 'ed-input', ...attrs }); el.value = value ?? ''; return el }
  const area = (value) => { const el = h('textarea', { class: 'ed-input', rows: '3' }); el.value = value ?? ''; return el }
  const box = (on) => h('input', { type: 'checkbox', checked: on ? true : null })

  function pagesPanel() {
    const name = input('', { placeholder: W.newPageName, maxlength: '120' })
    const status = h('p', { class: 'ed-note' })
    const create = h('button', { type: 'button', class: 'ed-btn ed-btn--primary', text: W.create, onclick: async () => {
      if (!name.value.trim()) return name.focus()
      create.disabled = true
      try {
        const made = await post('new-page', { title: name.value.trim() })
        if (await save()) location.href = made.url
      } catch (error) { status.textContent = String(error.message || error); create.disabled = false }
    } })
    return h('div', { class: 'ed-panel' }, h('h2', { text: W.pages }),
      h('ul', { class: 'ed-list' }, (panel?.pages || data.pages).map((page) => h('li', {}, h('a', { class: `ed-list__row${page.slug === data.slug ? ' is-here' : ''}`, href: `${data.base}/editor/${page.slug}`, onclick: async (event) => { event.preventDefault(); if (await save()) location.href = `${data.base}/editor/${page.slug}` } },
        h('b', { text: page.title }), h('small', { text: `/${page.slug === 'home' ? '' : page.slug}${page.published === false ? ` · ${W.hiddenTag}` : ''}` }))))),
      h('h3', { text: W.newPage }), name, h('div', { class: 'ed-row' }, create), status)
  }

  function productsPanel() {
    const items = panel?.items || []
    return h('div', { class: 'ed-panel' }, h('h2', { text: W.products }),
      h('button', { type: 'button', class: 'ed-btn ed-btn--primary ed-wide', text: `+ ${W.addProduct}`, onclick: () => openProduct({ published: 1 }) }),
      items.length ? h('p', { class: 'ed-note', text: W.dragItem }) : null,
      items.length ? h('ul', { class: 'ed-list' }, items.map((item) => h('li', {}, h('button', { type: 'button', class: 'ed-list__row ed-list__row--item', 'data-item': String(item.id), onclick: () => { if (!ignoreClick) openProduct(item) } },
        goodImage(item.imageUrl) ? h('img', { src: shown(item.imageUrl), alt: '', loading: 'lazy' }) : h('span', { class: 'ed-list__ph' }),
        h('span', {}, h('b', { text: item.title }), h('small', { text: [item.price, item.stock != null ? W.stockLeft(item.stock) : '', item.published ? '' : W.hiddenItem].filter(Boolean).join(' · ') })))))) : h('p', { class: 'ed-note', text: W.noProducts }),
      shopifyBox())
  }
  // The owner's Shopify shop: its products come in page by page, then show in the list above.
  function shopifyBox() {
    let saved = ''
    try { saved = localStorage.getItem('we-shopify') || '' } catch { /* private mode */ }
    const shop = input(saved, { maxlength: '200', placeholder: W.shopifyBox, 'aria-label': W.shopifyBox })
    const status = h('p', { class: 'ed-note' })
    const go = h('button', { type: 'button', class: 'ed-btn ed-wide', text: W.shopifyGo, onclick: async () => {
      go.disabled = true
      status.textContent = W.shopifyWork
      let added = 0
      let updated = 0
      let full = false
      try {
        for (let page = 1; page <= 10; page++) {
          const answer = await post('shopify', { shop: shop.value, page })
          added += answer.added
          updated += answer.priceUpdated
          full = full || answer.noRoom > 0
          status.textContent = `${W.shopifyWork} ${added}`
          if (!answer.more) break
        }
        try { localStorage.setItem('we-shopify', shop.value.trim()) } catch { /* private mode */ }
        status.textContent = ''
        go.disabled = false
        await loadPanel()
        if (panel?.has?.shop && panel.canProducts) showTab('products')
        toast(full ? W.shopifyFull : added || updated ? W.shopifyDone(added, updated) : W.shopifyNone)
      } catch (error) {
        status.textContent = String(error.message || error)
        go.disabled = false
      }
    } })
    shop.addEventListener('keydown', (event) => { if (event.key === 'Enter') go.click() })
    return h('div', { class: 'ed-form ed-shopify' }, h('h3', { text: W.shopifyT }), h('p', { class: 'ed-note', text: W.shopifyHelp }), shop, go, status)
  }
  // A product dropped on the page becomes a section about it, with a button to where it is bought.
  function blockFromItem(item) {
    const words = [item.price, item.body].filter(Boolean).join('\n\n') || item.title
    const button = { buttonLabel: String(item.linkLabel || W.buy).slice(0, 60), buttonHref: item.linkHref || `/product/${item.id}` }
    return goodImage(item.imageUrl)
      ? { type: 'split', heading: item.title, body: words.slice(0, 3000), imageUrl: item.imageUrl, imageAlt: String(item.imageAlt || item.title).slice(0, 200), ...button }
      : { type: 'cta', heading: item.title, text: words.slice(0, 600), ...button }
  }
  function insertBlock(index, block) {
    document.body.classList.remove('ed-is-empty')
    document.querySelector('.ed-start')?.remove()
    edit(() => blocks.splice(index, 0, block))
    select(index, true)
  }

  function openProduct(item) {
    let imageUrl = item.imageUrl || ''
    const pic = h('button', { type: 'button', class: 'ed-product-photo' })
    const drawPic = () => pic.replaceChildren(goodImage(imageUrl) ? h('img', { src: shown(imageUrl), alt: '' }) : h('span', { text: W.addPhoto }))
    drawPic()
    pic.addEventListener('click', () => pickPhoto((url) => { imageUrl = url; drawPic() }))
    const f = { title: input(item.title, { maxlength: '160' }), price: input(item.price, { maxlength: '40' }), comparePrice: input(item.comparePrice, { maxlength: '40' }), category: input(item.category, { maxlength: '60' }),
      stock: input(item.stock ?? '', { type: 'number', min: '0' }), body: area(item.body), published: box(item.published !== 0 && item.published !== false) }
    const status = h('p', { class: 'ed-note' })
    const saveIt = h('button', { type: 'button', class: 'ed-btn ed-btn--primary', text: W.save, onclick: async () => {
      saveIt.disabled = true
      const body = { title: f.title.value.trim(), price: f.price.value.trim(), comparePrice: f.comparePrice.value.trim(), category: f.category.value.trim(), body: f.body.value.trim(),
        stock: f.stock.value === '' ? null : Number(f.stock.value), published: f.published.checked, imageUrl: goodImage(imageUrl) ? imageUrl : '', imageAlt: f.title.value.trim().slice(0, 200) }
      for (const key of ['price', 'comparePrice', 'category', 'body']) if (!body[key]) delete body[key]
      try {
        await post('product', item.id ? { id: item.id, ...body } : body)
        closeSheet()
        await loadPanel()
        showTab('products')
      } catch (error) { status.textContent = String(error.message || error); saveIt.disabled = false }
    } })
    const remove = item.id ? h('button', { type: 'button', class: 'ed-btn ed-btn--danger', text: W.del, onclick: async () => {
      if (!confirm(W.sure)) return
      try { await post('product', { id: item.id, delete: true }); closeSheet(); await loadPanel(); showTab('products') } catch (error) { status.textContent = String(error.message || error) }
    } }) : null
    openSheet(item.id ? item.title : W.addProduct, [h('div', { class: 'ed-form' }, pic, field(W.pName, f.title), field(W.pPrice, f.price), field(W.pCompare, f.comparePrice), field(W.pCategory, f.category), field(W.pStock, f.stock), field(W.pBody, f.body), check(W.pShown, f.published)),
      h('div', { class: 'ed-row' }, saveIt, remove), status])
    f.title.focus()
  }
  // Choosing a photo from the site's photos or uploading one, for things other than a section.
  function pickPhoto(done) {
    const file = h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp,image/gif', hidden: true })
    const status = h('p', { class: 'ed-note', text: W.photoTooBig })
    const inner = h('div', { class: 'ed-photo-picker' })
    const close = () => inner.remove()
    const grid = h('div', { class: 'ed-photos' }, data.media.map((image) => h('button', { type: 'button', class: 'ed-photo-pick', title: image.name, onclick: () => { done(image.url); close() } }, h('img', { src: shown(image.url), alt: image.name, loading: 'lazy' }))))
    const upload = h('button', { type: 'button', class: 'ed-btn ed-btn--primary', text: W.upload, onclick: () => file.click() })
    file.addEventListener('change', async () => {
      const chosen = file.files?.[0]
      if (!chosen) return
      upload.disabled = true
      status.textContent = W.uploading
      try {
        const body = new FormData()
        body.append('file', await shrink(chosen), chosen.name.replace(/\.[^.]+$/, '') + '.jpg')
        const response = await fetch(`${data.base}/editor/${data.slug}/image`, { method: 'POST', body })
        const result = await response.json().catch(() => ({}))
        if (!response.ok || !result.url) throw new Error(result.error || `${response.status}`)
        data.media.unshift({ name: chosen.name, url: result.url })
        done(result.url)
        close()
      } catch (error) { status.textContent = String(error.message || error); upload.disabled = false }
    })
    inner.append(grid, h('div', { class: 'ed-row' }, upload, file, h('button', { type: 'button', class: 'ed-btn', text: W.close, onclick: close })), status)
    document.querySelector('.ed-sheet__body')?.prepend(inner)
  }

  // Shop and payment, and the site's look: saved to the working copy, live after Publish.
  function settingsPanel(title, rows, keys, after) {
    const status = h('p', { class: 'ed-note' })
    const saveIt = h('button', { type: 'button', class: 'ed-btn ed-btn--primary', text: W.save, onclick: async () => {
      saveIt.disabled = true
      const body = {}
      for (const [key, el] of Object.entries(keys)) {
        if (el.closest('[hidden]')) continue
        if (el.type === 'checkbox') body[key] = el.checked
        else if (el.type === 'number') body[key] = el.value === '' ? null : Number(el.value)
        else body[key] = el.value.trim() === '' ? null : el.value.trim()
      }
      try {
        await post('settings', body)
        status.textContent = W.savedNote
        await loadPanel()
        after?.()
      } catch (error) {
        status.textContent = String(error.message || error)
        if (error.field && keys[error.field]) keys[error.field].focus()
      } finally { saveIt.disabled = false }
    } })
    return h('div', { class: 'ed-panel' }, h('h2', { text: title }), h('div', { class: 'ed-form' }, rows), h('div', { class: 'ed-row' }, saveIt), status)
  }
  // Prices in any currency. Cards through the owner's own Stripe come first; PromptPay only for Thai baht.
  const CURRENCIES = ['usd', 'eur', 'gbp', 'chf', 'cad', 'aud', 'nzd', 'jpy', 'sgd', 'hkd', 'inr', 'brl', 'mxn', 'sek', 'nok', 'dkk', 'pln', 'czk', 'huf', 'zar', 'aed', 'thb', 'myr', 'idr', 'php', 'vnd', 'krw']
  function shopPanel() {
    const s = panel?.settings || {}
    const status = h('p', { class: 'ed-note ed-saved', role: 'status' })
    let timer
    const saveNow = async (body) => {
      try {
        await post('settings', body)
        Object.assign(panel.settings, body)
        status.textContent = W.savedTick
        clearTimeout(timer)
        timer = setTimeout(() => { status.textContent = '' }, 2500)
        warn()
        const n = await post('panel', {}).catch(() => null)
        if (n) { panel.waiting = n.waiting; panel.problems = n.problems; if (els.publish) els.publish.textContent = n.waiting ? `${W.publish} (${n.waiting})` : W.publish }
      } catch (error) { status.textContent = String(error.message || error) }
    }
    const later = (key, el) => el.addEventListener('change', () => saveNow({ [key]: el.value.trim() === '' ? null : el.type === 'number' ? Number(el.value) : el.value.trim() }))
    // One way to pay: a switch, a line saying what it is, and its own boxes when it is on.
    const method = (key, title, desc, fields = [], { locked = null } = {}) => {
      const on = h('input', { type: 'checkbox', class: 'ed-switch', checked: s[key] ? true : null, disabled: locked ? true : null, 'aria-label': title })
      const more = h('div', { class: 'ed-method__more', hidden: !s[key] || !fields.length }, fields)
      on.addEventListener('change', () => { more.hidden = !on.checked || !fields.length; saveNow({ [key]: on.checked }) })
      return h('div', { class: `ed-method${locked ? ' is-locked' : ''}` }, h('label', { class: 'ed-method__head' }, h('span', {}, h('b', { text: title }), h('small', { text: desc })), on), locked ? h('p', { class: 'ed-note', text: locked }) : null, more)
    }
    const details = area(s.transferDetails)
    later('transferDetails', details)
    const promptId = input(s.promptPayId, { inputmode: 'numeric', maxlength: '40' })
    const promptName = input(s.promptPayName, { maxlength: '80' })
    later('promptPayId', promptId)
    later('promptPayName', promptName)
    const currency = h('select', { class: 'ed-input' }, h('option', { value: '', text: '—' }), CURRENCIES.map((code) => h('option', { value: code, text: code.toUpperCase() })))
    currency.value = s.currency || ''
    const fee = input(s.shippingFee, { type: 'number', min: '0' })
    const free = input(s.freeShippingOver, { type: 'number', min: '0' })
    later('shippingFee', fee)
    later('freeShippingOver', free)
    const methods = h('div', { class: 'ed-methods' })
    const drawMethods = () => methods.replaceChildren(...[
      method('payCard', W.card, W.cardDesc, [], { locked: panel?.cardReady ? null : W.cardLater }),
      method('payTransfer', W.payTransfer, W.transferDesc, [field(W.transferDetails, details)]),
      method('payCod', W.payCod, W.codDesc),
      currency.value === 'thb' ? method('payPromptPay', W.payPromptPay, W.promptDesc, [field(W.promptPayId, promptId), field(W.promptPayName, promptName)]) : null].filter(Boolean))
    currency.addEventListener('change', () => { saveNow({ currency: currency.value || null }); drawMethods() })
    drawMethods()
    const warning = h('p', { class: 'ed-warn', text: W.noPay })
    const warn = () => { const st = panel?.settings || {}; warning.hidden = !st.cart || Boolean((st.payCard && panel?.cardReady) || st.payTransfer || st.payCod || (st.payPromptPay && st.currency === 'thb')) }
    warn()
    const cart = h('input', { type: 'checkbox', class: 'ed-switch', checked: s.cart ? true : null, 'aria-label': W.cart })
    cart.addEventListener('change', () => saveNow({ cart: cart.checked }))
    return h('div', { class: 'ed-panel' }, h('h2', { text: W.shop }),
      h('label', { class: 'ed-method__head ed-method__head--plain' }, h('b', { text: W.cart }), cart), field(W.currency, currency),
      h('h3', { text: W.payTitle }), h('p', { class: 'ed-note', text: W.payHelp }), warning, methods,
      h('h3', { text: W.delivery }), field(W.shipping, fee), field(W.freeOver, free), status)
  }
  const when = (at) => { try { return new Date(at).toLocaleString(TH ? 'th-TH' : undefined, { dateStyle: 'medium', timeStyle: 'short' }) } catch { return at } }
  function ordersPanel() {
    const orders = panel?.orders || []
    return h('div', { class: 'ed-panel' }, h('h2', { text: W.tabOrders }), orders.length ? h('ul', { class: 'ed-list' }, orders.map((order) => {
      const pick = h('select', { class: 'ed-input ed-input--small', 'aria-label': `#${order.id}` }, (panel.orderStatuses || []).map((code) => h('option', { value: code, text: W.status[code] || code })))
      pick.value = order.status
      pick.addEventListener('change', async () => {
        try { await post('order', { id: order.id, status: pick.value }); order.status = pick.value; toast(W.savedTick) } catch (error) { pick.value = order.status; toast(String(error.message || error)) }
      })
      return h('li', { class: 'ed-order' }, h('div', { class: 'ed-order__top' }, h('b', { text: `#${order.id} · ${order.name}` }), h('span', { text: order.total })),
        h('small', { text: [when(order.at), { cod: W.payCod, transfer: W.payTransfer, promptpay: W.payPromptPay, card: W.card }[order.payment] || order.payment, order.phone].filter(Boolean).join(' · ') }), order.address ? h('small', { class: 'ed-pre', text: order.address }) : null, order.note ? h('small', { class: 'ed-pre', text: order.note }) : null, pick)
    })) : h('p', { class: 'ed-note', text: W.noOrders }))
  }
  function membersPanel() {
    const members = panel?.members || []
    const on = h('input', { type: 'checkbox', class: 'ed-switch', checked: panel?.settings?.accounts ? true : null, 'aria-label': W.accounts })
    on.addEventListener('change', async () => { try { await post('settings', { accounts: on.checked }); panel.settings.accounts = on.checked; toast(W.savedTick) } catch (error) { toast(String(error.message || error)) } })
    return h('div', { class: 'ed-panel' }, h('h2', { text: W.members }), h('label', { class: 'ed-method__head ed-method__head--plain' }, h('span', { text: W.accounts }), on),
      h('p', { class: 'ed-big', text: W.membersCount(panel?.has?.customers || 0) }),
      members.length ? h('ul', { class: 'ed-list' }, members.map((member) => h('li', { class: 'ed-order' }, h('b', { text: member.name || member.email }), h('small', { text: `${member.email} · ${when(member.at)}` })))) : h('p', { class: 'ed-note', text: W.noMembers }))
  }
  function messagesPanel() {
    const messages = panel?.messages || []
    return h('div', { class: 'ed-panel' }, h('h2', { text: W.forms }), messages.length ? h('ul', { class: 'ed-list' }, messages.map((entry) => h('li', { class: 'ed-order' },
      h('div', { class: 'ed-order__top' }, h('b', { text: entry.form }), entry.status === 'new' ? h('span', { class: 'ed-tag', text: W.newTag }) : null), h('small', { text: `${when(entry.at)} · /${entry.page === 'home' ? '' : entry.page}` }),
      h('dl', { class: 'ed-fields' }, entry.fields.map(([key, value]) => h('div', {}, h('dt', { text: key }), h('dd', { text: value }))))))) : h('p', { class: 'ed-note', text: W.noMessages }))
  }
  // Members, messages and data: what there is, one switch where it fits, and the way to the full list.
  function infoPanel(title, lines, key, label, [href, linkText]) {
    const rows = [...lines.map((line) => h('p', { class: 'ed-big', text: line })), h('a', { class: 'ed-btn ed-wide', href, target: '_blank', rel: 'noopener', text: `${linkText} ↗` })]
    if (!key) return h('div', { class: 'ed-panel' }, h('h2', { text: title }), h('div', { class: 'ed-form' }, rows))
    const k = { [key]: box(panel?.settings?.[key]) }
    return settingsPanel(title, [check(label, k[key]), ...rows], k)
  }
  // The page area before anything is built.
  function showEmpty() {
    if (document.querySelector('.ed-start')) return
    const framed = window.top !== window
    els.stage.prepend(h('div', { class: 'ed-start' }, h('h2', { text: W.emptyT }), h('p', { text: framed ? W.emptyAi : W.emptyOwn }),
      h('div', { class: 'ed-row' }, h('button', { type: 'button', class: 'ed-btn ed-btn--primary', text: W.addSection, onclick: () => openAdd(0) }), h('a', { class: 'ed-btn', href: `${data.base}/starters`, text: W.templates }))))
  }
  function sitePanel() {
    const s = panel?.settings || {}
    const pick = (value, options, empty) => { const el = h('select', { class: 'ed-input' }, empty ? h('option', { value: '', text: empty }) : null, options.map((option) => h('option', { value: option, text: option }))); el.value = value || ''; return el }
    const colour = (value) => input(value || '#000000', { type: 'color' })
    const k = { name: input(s.name, { maxlength: '80' }), tagline: input(s.tagline, { maxlength: '160' }), style: pick(s.style, panel?.styles || []), headingFont: pick(s.headingFont, panel?.fonts || [], W.fromStyle), bodyFont: pick(s.bodyFont, panel?.fonts || [], W.fromStyle),
      accent: colour(s.accent), background: colour(s.background || '#ffffff'), text: colour(s.text || '#111111'), phone: input(s.phone, { maxlength: '40' }), email: input(s.email, { type: 'email' }), address: area(s.address), footerText: area(s.footerText) }
    // The page here shows the site's look, so it is drawn again with the new one.
    return settingsPanel(W.site, [field(W.sName, k.name), field(W.sTagline, k.tagline), field(W.sStyle, k.style), field(W.sHeading, k.headingFont), field(W.sBody, k.bodyFont),
      h('div', { class: 'ed-colours' }, field(W.sAccent, k.accent), field(W.sBg, k.background), field(W.sText, k.text)), field(W.sPhone, k.phone), field(W.sEmail, k.email), field(W.sAddress, k.address), field(W.sFooter, k.footerText)], k, () => { if (!dirty) location.reload() })
  }

  // ---- list item tools, added after each render ---------------------------------------------------------
  const baseRender = render
  render = function () {
    baseRender()
    for (const item of els.page.querySelectorAll('[data-item]')) {
      const wrap = item.closest('.ed-blk')
      const type = blocks[Number(wrap.dataset.i)]?.type
      const linkKey = LISTS[type]?.[2]
      item.prepend(h('span', { class: 'ed-item-tools', contenteditable: 'false' },
        linkKey ? h('button', { type: 'button', 'data-act': 'item-link', title: W.link, 'aria-label': W.link }, icon('link')) : null,
        h('button', { type: 'button', 'data-act': 'remove-item', title: W.removeItem, 'aria-label': W.removeItem }, icon('x'))))
    }
    for (const button of els.page.querySelectorAll('.ed-blk > section .button[data-f]:not([data-item] *)')) {
      const wrap = button.closest('.ed-blk')
      if (!('buttonHref' in (data.catalog[wrap.dataset.type]?.fields.reduce((all, field) => ({ ...all, [field.key]: 1 }), {}) || {}))) continue
      button.after(h('button', { type: 'button', class: 'ed-link-chip', contenteditable: 'false', title: W.link, onclick: (event) => { event.stopPropagation(); openLink(Number(wrap.dataset.i), 'buttonHref') } }, icon('link'), String(blocks[Number(wrap.dataset.i)].buttonHref || W.link)))
    }
  }

  frame()
  render()
  drawTabs()
  loadPanel()
  root.addEventListener('click', onClick)
  root.addEventListener('keydown', onKey)
  root.addEventListener('focusin', onFocusIn)
  root.addEventListener('focusout', onFocusOut)
  root.addEventListener('input', onInput)
  root.addEventListener('paste', onPaste)
  root.addEventListener('pointerdown', onPointerDown)
  addEventListener('pointermove', onPointerMove)
  addEventListener('pointerup', onPointerUp)
  addEventListener('pointercancel', onPointerUp)
})()
