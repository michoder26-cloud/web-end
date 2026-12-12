// The page where the owner drops the files of a website made elsewhere. public/upload.js does the work in the browser:
// it opens the ZIP, sends photos and fonts one by one, and each HTML file as a page (upload.ts).
import type { Desk } from './cms'
import { cageStart } from './copying'
import { escapeHtml, html, privateHeaders } from './http'
import { officeText } from './office-words'
import type { Env, SiteRow } from './types'
import { videoLimit } from './video'

const words = {
  th: { back: '← กลับไปแก้เว็บ', title: 'เอาเว็บของคุณมาวาง', intro: 'ลากไฟล์ HTML หรือ ZIP ที่ AI สร้างให้มาวางตรงนี้ แล้วแก้ต่อได้ด้วยการลาก', drop: 'ลากไฟล์หรือ ZIP มาวาง', pick: 'เลือกไฟล์', folder: 'เลือกโฟลเดอร์', or: 'หรือวางโค้ด HTML', paste: 'วางโค้ดทั้งหมดที่ AI ให้มาตรงนี้', go: 'เปิดในตัวแก้', limits: 'หน้าละไม่เกิน 1.5 MB รูปและฟอนต์ไฟล์ละไม่เกิน 1 MB' },
  de: { back: '← Zurück zum Editor', title: 'Ihre Website hierher', intro: 'Legen Sie die HTML-Dateien oder das ZIP von Ihrer KI hier ab und bearbeiten Sie alles per Ziehen weiter.', drop: 'Dateien oder ZIP hier ablegen', pick: 'Dateien wählen', folder: 'Ordner wählen', or: 'oder HTML-Code einfügen', paste: 'Den ganzen Code der KI hier einfügen', go: 'Im Editor öffnen', limits: 'Höchstens 1,5 MB je Seite und 1 MB je Bild oder Schrift' },
  en: { back: '← Back to the editor', title: 'Bring your website', intro: 'Drop the HTML files or ZIP an AI made for you, then change everything by dragging.', drop: 'Drop files or a ZIP here', pick: 'Choose files', folder: 'Choose a folder', or: 'or paste HTML code', paste: 'Paste all the code the AI gave you', go: 'Open in the editor', limits: 'Up to 1.5 MB per page and 1 MB per photo or font' },
}

// "Mix websites" (public/mix.js) holds this page inside the editor: what is dropped becomes hidden pages to take parts from.
const mixWords = {
  th: { title: 'เอาเว็บอีกอันมาผสม', intro: 'ลากไฟล์ HTML หรือ ZIP ที่ AI อีกตัวสร้างให้มาวางตรงนี้ เว็บนั้นจะไม่ขึ้นออนไลน์ คุณแค่หยิบชิ้นส่วนจากมันได้' },
  de: { title: 'Eine weitere Website zum Mixen', intro: 'Legen Sie die HTML-Dateien oder das ZIP einer anderen KI hier ab. Diese Website geht nicht online, Sie nehmen nur Teile aus ihr.' },
  en: { title: 'Bring another website to mix', intro: 'Drop the HTML files or ZIP another AI made. That website does not go online; you only take parts from it.' },
}

export function filesPage(env: Env, site: SiteRow, desk: Desk, project = '', mix = false) {
  const lang = officeText(site).lang as keyof typeof words
  const say = { ...(words[lang] ?? words.en), ...(mix ? (mixWords[lang] ?? mixWords.en) : {}) }
  const base = escapeHtml(desk.base)
  return html(
    `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>${say.title}</title><link rel="stylesheet" href="/fonts/fonts.css"><link rel="stylesheet" href="/upload.css"></head><body${mix ? ' class="up-mix"' : ''}><main id="we-files"${mix ? ' data-mix="1"' : ''} data-base="${base}" data-lang="${lang}" data-video="${videoLimit(env)}"${/^[0-9a-f]{64}$/.test(project) ? ` data-project="${project}"` : ''}><a class="up-back" href="${base}">${say.back}</a><h1>${say.title}</h1><p class="up-intro">${say.intro}</p><div id="up-drop"><strong>${say.drop}</strong><span class="up-row"><label class="up-btn up-btn--main">${say.pick}<input id="up-file" type="file" multiple></label><label class="up-btn">${say.folder}<input id="up-folder" type="file" webkitdirectory></label></span><small>${say.limits}</small></div><h2>${say.or}</h2><textarea id="up-code" rows="7" spellcheck="false" placeholder="${say.paste}" aria-label="${say.paste}"></textarea><button id="up-go" class="up-btn up-btn--main" type="button">${say.go}</button><p id="up-status" role="status"></p><div id="up-ask" hidden></div><ul id="up-notes"></ul><a id="up-open" class="up-btn up-btn--main" href="${base}" hidden>${say.go}</a></main><script src="/video-upload.js"></script><script src="/upload.js"></script></body></html>`,
    200,
    { ...privateHeaders, 'Content-Security-Policy': `default-src 'self'; img-src 'self' https: data: blob:; media-src 'self' blob:; style-src 'self' 'unsafe-inline'; font-src 'self'; script-src 'self'; connect-src 'self'; frame-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors ${mix ? "'self'" : "'none'"}` },
  )
}

// Gives every element of the body a key, its path of counted child places ("0", "0.3", "0.3.1"); we-live.js gives the
// running app's elements the same keys, to know which drawn part is which (the contract's weKeys, in old-style code).
const weKeys = `function weKeys(){var skip=/^(script|style|link|meta|noscript|template|base|title)$/i;function walk(parent,prefix){var i=0,list=parent.children;for(var j=0;j<list.length;j++){var child=list[j];if(skip.test(child.tagName)||child.hasAttribute('data-we-skip'))continue;var key=prefix===''?String(i):prefix+'.'+i;child.setAttribute('data-we-k',key);walk(child,key);i++}}try{walk(document.body,'')}catch(x){}}`

// Runs in the empty room below, after the dropped page: waits for the page's code to draw, then reports its look.
const report = `(function(){var started=Date.now(),last='',same=0;${weKeys}function seen(){var t=(document.body.innerText||'').trim().length;return t+':'+document.body.getElementsByTagName('*').length}function look(){var now=seen(),age=Date.now()-started;same=now===last?same+1:0;last=now;var empty=/^0:/.test(now)&&!document.body.querySelector('img,svg,canvas');if(age<2500||(same<3&&age<14000)||(empty&&age<14000))return setTimeout(look,400);done()}function done(){var css='';document.querySelectorAll('style:not([data-we-had])').forEach(function(s){try{css+=[].map.call(s.sheet.cssRules,function(r){return r.cssText}).join('\\n')+'\\n'}catch(x){css+=s.textContent}});var skip=/^(script|style|link|meta|title|noscript|template|base)$/i;document.body.querySelectorAll('*').forEach(function(n){if(skip.test(n.tagName)||n.hasAttribute('data-we-o')||n.parentElement.closest('[data-by-code]'))return;n.setAttribute('data-by-code','')});weKeys();var c=document.documentElement.cloneNode(true);c.querySelectorAll('script').forEach(function(n){n.remove()});parent.postMessage({type:'we-drawn',css:css,html:c.outerHTML,text:(document.body.innerText||'').trim().length},'*')}look()})()`
// Parts that only appear when someone scrolls to them would stay invisible in the editor, so here everything counts as seen.
const inView = `window.requestAnimationFrame=function(f){return setTimeout(function(){f(performance.now())},16)};window.cancelAnimationFrame=clearTimeout;window.IntersectionObserver=function(f){var me=this;this.observe=function(n){try{n.setAttribute('data-we-seen','')}catch(e){}setTimeout(function(){try{var b=n.getBoundingClientRect();f([{target:n,isIntersecting:true,intersectionRatio:1,boundingClientRect:b,intersectionRect:b,rootBounds:null,time:performance.now()}],me)}catch(e){}},30)};this.unobserve=this.disconnect=function(){};this.takeRecords=function(){return[]};this.root=null;this.rootMargin='0px';this.thresholds=[0]};`
const listen = `addEventListener('message',function(e){if(e.source!==parent||!e.data||e.data.type!=='we-draw')return;try{if(e.data.url)history.replaceState(null,'',e.data.url)}catch(x){}var route=typeof e.data.url==='string'&&/^\\/[\\w.\\/-]*$/.test(e.data.url)?'window.__weRoute='+JSON.stringify(e.data.url)+';':'';document.open();document.write('<!doctype html><script>'+route+${JSON.stringify(`${inView}${cageStart}`).replace(/</g, '\\u003c')}+'<\\/script>'+e.data.html+'<script>'+${JSON.stringify(report).replace(/</g, '\\u003c')}+'<\\/script>');document.close()})`

/** An empty, caged room where the drop page lets a dropped page draw itself once, to read the look its code makes. */
export const drawRoom = () =>
  html(`<!doctype html><script>${listen}</script>`, 200, {
    'Content-Security-Policy': "sandbox allow-scripts; default-src https: data: blob: 'unsafe-inline' 'unsafe-eval'; connect-src https:; form-action 'none'; base-uri 'none'; frame-ancestors 'self' https://tktf.at",
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff',
    'X-Robots-Tag': 'noindex',
  })

/** An empty, caged room where a code project (React, Next.js) is turned into pages, by the visitor's own browser. */
export const buildRoom = () =>
  html('<!doctype html><script src="/build-room.js"></script>', 200, {
    'Content-Security-Policy': "sandbox allow-scripts; default-src 'self' https: data: blob: 'unsafe-inline' 'unsafe-eval' 'wasm-unsafe-eval'; form-action 'none'; base-uri 'none'; frame-ancestors 'self' https://tktf.at",
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff',
    'X-Robots-Tag': 'noindex',
  })
