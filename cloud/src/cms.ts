import { z } from 'zod'

import { approvalWords, handleApprovalsOffice } from './approvals-office'
import { createResetLink, getCustomer, newToken } from './auth'
import { reschedule } from './automations'
import { handleAutomationsOffice } from './automations-office'
import { itemInLanguage, itemLanguageLinks, languageTabs, pageInLanguage, settingsInLanguage } from './cms-languages'
import { handlePlatform } from './cms-platform'
import { zoneOf } from './clock'
import { canSendEmail } from './email'
import { checklist, claudeLinkField, connectGuide, firstSteps, handleStarters, isStarter, ownerAccountForm } from './first-steps'
import type { FirstSteps } from './first-steps'
import { secretsHelp } from './secret-help'
import { claudeChangesToday, handleChanges } from './changes'
import { handleAccessCheck } from './access-check'
import { clearTestData, endTestMode, startTestMode, testCounts } from './test-mode'
import { escapeHtml, html, notFound, privateHeaders, see } from './http'
import { saveImage } from './items'
import { deleteMedia } from './video'
import { extraLanguages, languageName, localizePage, mainLanguage, siteMissing } from './languages'
import { editorPage, handleEditor } from './editor'
import { handleNewsOffice } from './news-office'
import { blockSchema, itemSchema, maxBlocksBytes, maxPagesPerSite, pageSlugSchema, settingsShape } from './mcp'
import { officeText, officeWords } from './office-words'
import type { OfficeWords } from './office-words'
import { entryFields, shell } from './owner'
import { pageRevisions, rememberPage, restorePageRevision } from './page-history'
import { validPromptPayId } from './promptpay'
import { orderDetails, orderHistory, orderLines, orderNumber, orderStatuses, paymentName, setOrderStatus } from './shop'
import { setStaff, staffAreas, staffPermissions } from './staff'
import { filesPage } from './files-page'
import { shopifyCode, shopifyPages, staticZip } from './static-export'
import { statsPage } from './stats-office'
import type { StaffArea, StaffMember } from './staff'
import { words } from './text'
import { isNewer, latestRelease, repoPattern, updatesBody } from './updates'
import { version } from './version'
import { readCodeProject } from './project-tools'
import { liveSite, unpublishedChanges } from './versions'
import { siteFontNames, siteStyles } from './theme'
import type { Block, Env, FormField, Item, Order, Settings, SiteRow, Variant } from './types'

const maxOfficeBytes = 3_000_000
const statuses = ['new', 'confirmed', 'done']

type Kind = 'bool' | 'image' | 'lines' | 'list' | 'long' | 'number' | 'select' | 'text'
export type Spec = { fields?: Spec[]; key: string; kind: Kind; label: string; optional?: boolean; options?: string[] }

export type Notice = { error?: string; saved?: string }

/** Who is in the back office and where it lives: an owner, through a private link or an account, or a staff member. */
export type Desk = { accountOwner: boolean; base: string; code: null | string; draft?: boolean; staff: null | StaffMember }
export const ownerDesk = (code: string): Desk => ({ accountOwner: true, base: `/owner/${code}`, code, staff: null })
export const adminDesk = (): Desk => ({ accountOwner: true, base: '/admin', code: null, staff: null })
export const staffDesk = (staff: StaffMember): Desk => ({ accountOwner: false, base: '/staff', code: null, staff })

/** The owner can do everything. Staff only what they were given. */
export const allows = (desk: Desk, area: StaffArea) => !desk.staff || desk.staff.permissions.includes(area)

// The menu entries staff can see, with the area each one needs. Anything else in the menu is for the owner alone.
const staffMenu: Record<string, StaffArea> = { '/messages': 'messages', '/customers': 'customers', '/data': 'data', '/items': 'products', '/media': 'products', '/news': 'news', '/orders': 'orders', '/pages': 'pages', '/publish': 'publish', '/stats': 'stats' }

// Staff addresses hold no secret, and their changes are checked by where they come from, which needs the browser to say so.
const staffHeaders = { ...privateHeaders, 'Referrer-Policy': 'same-origin' }

export const spec = (key: string, label: string, kind: Kind = 'text', extra: Partial<Spec> = {}): Spec => ({ key, kind, label, ...extra })
const tone = spec('tone', 'Background', 'select', { options: ['', 'plain', 'tint', 'dark'] })
const heading = spec('heading', 'Heading')
const intro = spec('intro', 'Intro', 'long')
const buttons = [spec('buttonLabel', 'Button text'), spec('buttonHref', 'Button link')]
const list = (key: string, label: string, fields: Spec[]) => spec(key, label, 'list', { fields })
const titled = list('items', 'Items', [spec('title', 'Title'), spec('text', 'Text', 'long')])

export const catalog: Record<string, { label: string; fields: Spec[]; start: Block }> = {
  hero: { label: 'Top banner', start: { heading: 'New heading', type: 'hero' }, fields: [spec('eyebrow', 'Small line above'), spec('heading', 'Heading'), spec('text', 'Text', 'long'), ...buttons, spec('secondLabel', 'Second button text'), spec('secondHref', 'Second button link'), { ...list('figures', 'Small figures', [spec('value', 'Number'), spec('label', 'Label')]), optional: true }, spec('imageUrl', 'Photo', 'image'), spec('imageAlt', 'Photo description'), spec('layout', 'Layout', 'select', { options: ['', 'split', 'centered', 'cover', 'display'] }), tone] },
  statement: { label: 'Large sentence', start: { text: 'One sentence about what you do.', type: 'statement' }, fields: [spec('label', 'Small label'), spec('text', 'Sentence', 'long'), ...buttons, tone] },
  index: { label: 'Project list', start: { items: [{ title: 'Project name' }], type: 'index' }, fields: [heading, intro, list('items', 'Projects', [spec('title', 'Name'), spec('kind', 'Kind, such as Residential'), spec('year', 'Year'), spec('href', 'Link, such as /project'), spec('imageUrl', 'Photo', 'image'), spec('imageAlt', 'Photo description')]), tone] },
  text: { label: 'Text', start: { body: 'New text', type: 'text' }, fields: [heading, spec('body', 'Text', 'long'), tone] },
  split: { label: 'Text beside photo', start: { body: 'New text', imageAlt: 'Photo', imageUrl: 'https://', type: 'split' }, fields: [heading, spec('body', 'Text', 'long'), spec('imageUrl', 'Photo', 'image'), spec('imageAlt', 'Photo description'), spec('imageSide', 'Photo side', 'select', { options: ['', 'left', 'right'] }), ...buttons, tone] },
  features: { label: 'Features', start: { items: [{ title: 'New item' }], type: 'features' }, fields: [heading, intro, titled, tone] },
  steps: { label: 'Steps', start: { items: [{ title: 'New step' }], type: 'steps' }, fields: [heading, intro, titled, tone] },
  stats: { label: 'Numbers', start: { items: [{ label: 'Label', value: '1' }], type: 'stats' }, fields: [heading, list('items', 'Numbers', [spec('value', 'Number'), spec('label', 'Label')]), tone] },
  pricing: { label: 'Prices', start: { plans: [{ name: 'New plan', price: '0' }], type: 'pricing' }, fields: [heading, intro, list('plans', 'Plans', [spec('name', 'Name'), spec('price', 'Price'), spec('note', 'Note'), spec('features', 'Features, one per line', 'long'), ...buttons, spec('highlighted', 'Highlight', 'bool')]), tone] },
  testimonials: { label: 'Customer quotes', start: { items: [{ name: 'Name', quote: 'Real quote' }], type: 'testimonials' }, fields: [heading, list('items', 'Quotes', [spec('quote', 'Quote', 'long'), spec('name', 'Name'), spec('role', 'Role')]), tone] },
  team: { label: 'Team', start: { members: [{ name: 'Name' }], type: 'team' }, fields: [heading, intro, list('members', 'People', [spec('name', 'Name'), spec('role', 'Role'), spec('text', 'Text', 'long'), spec('imageUrl', 'Photo', 'image')]), tone] },
  gallery: { label: 'Photo gallery', start: { images: [{ imageAlt: 'Photo', imageUrl: 'https://' }], type: 'gallery' }, fields: [heading, spec('layout', 'Layout', 'select', { options: ['', 'grid', 'bleed'] }), list('images', 'Photos', [spec('imageUrl', 'Photo', 'image'), spec('imageAlt', 'Description'), spec('caption', 'Caption'), spec('href', 'Link, for edge-to-edge photos'), spec('buttonLabel', 'Button on the photo')]), tone] },
  info: { label: 'Information rows', start: { items: [{ label: 'Label', value: 'Value' }], type: 'info' }, fields: [spec('id', 'Link name, such as hours'), heading, list('items', 'Rows', [spec('label', 'Label'), spec('value', 'Value', 'long')]), ...buttons, tone] },
  faq: { label: 'Questions', start: { items: [{ answer: 'Answer', question: 'Question' }], type: 'faq' }, fields: [heading, list('items', 'Questions', [spec('question', 'Question'), spec('answer', 'Answer', 'long')]), tone] },
  links: { label: 'Links', start: { items: [{ href: '/', label: 'Home' }], type: 'links' }, fields: [heading, intro, list('items', 'Links', [spec('label', 'Text'), spec('href', 'Link, such as /about'), spec('text', 'Short description, shows the links as cards', 'long')]), tone] },
  cta: { label: 'Call to action', start: { heading: 'New heading', type: 'cta' }, fields: [heading, spec('text', 'Text', 'long'), ...buttons, tone] },
  form: { label: 'Form', start: { fields: [{ label: 'Name', name: 'name', type: 'text' }, { label: 'Email', name: 'email', type: 'email' }], name: 'contact', type: 'form' }, fields: [spec('name', 'Form name, English letters'), heading, spec('intro', 'Intro', 'long'), spec('buttonLabel', 'Button text'), spec('sentMessage', 'Message after sending'), spec('errorMessage', 'Message on error'), spec('membersOnly', 'Members only', 'bool'), list('fields', 'Fields', [spec('name', 'Field name, English letters'), spec('label', 'Label'), spec('type', 'Type', 'select', { options: ['text', 'textarea', 'email', 'phone', 'number', 'date', 'time', 'select', 'checkbox'] }), spec('required', 'Required', 'bool'), spec('options', 'Choices, one per line', 'lines'), spec('optionsFrom', 'Choices from collection')]), tone] },
  collection: { label: 'Products or list', start: { collection: 'products', type: 'collection' }, fields: [spec('id', 'Link name, such as products'), spec('collection', 'Collection name'), heading, intro, ...buttons, spec('orderField', 'Form field to fill in'), spec('limit', 'How many to show', 'number'), spec('filters', 'Show category filters', 'bool'), spec('layout', 'Layout', 'select', { options: ['', 'grid', 'row'] }), tone] },
  records: { label: 'Records from a table', start: { table: 'bookings', type: 'records' }, fields: [spec('id', 'Link name, such as bookings'), spec('table', 'Table name'), heading, intro, spec('fields', 'Fields to show, one per line. Leave empty for all', 'lines'), spec('limit', 'How many to show', 'number'), spec('newestFirst', 'Newest first', 'bool'), spec('allowDelete', 'People can delete what they may change', 'bool'), tone] },
  table: { label: 'Table of records', start: { search: true, table: 'bookings', type: 'table' }, fields: [spec('id', 'Link name, such as bookings'), spec('table', 'Table name'), heading, intro, spec('columns', 'Fields to show as columns, one per line. Leave empty for the first few', 'lines'), spec('sort', 'Sort by this field at first'), spec('dir', 'Sort direction', 'select', { options: ['', 'asc', 'desc'] }), spec('search', 'Show a search box', 'bool'), spec('filters', 'Drop-down filters, field names one per line', 'lines'), spec('pageSize', 'Rows per page', 'number'), spec('detailPage', 'Page name that opens a row, such as class-details'), spec('detail', 'This block shows one row opened from a table', 'bool'), tone] },
  'record-form': { label: 'Add record form', start: { table: 'bookings', type: 'record-form' }, fields: [spec('table', 'Table name'), heading, spec('intro', 'Intro', 'long'), spec('fields', 'Fields to ask for, one per line. Leave empty for all', 'lines'), spec('buttonLabel', 'Button text'), spec('sentMessage', 'Message after sending'), spec('errorMessage', 'Message on error'), tone] },
  record: { label: 'Edit own records', start: { table: 'bookings', type: 'record' }, fields: [spec('table', 'Table name'), heading, spec('intro', 'Intro', 'long'), spec('fields', 'Fields to show, one per line. Leave empty for all', 'lines'), spec('buttonLabel', 'Button text'), spec('sentMessage', 'Message after saving'), spec('errorMessage', 'Message on error'), spec('allowDelete', 'People can cancel (delete) their record', 'bool'), spec('limit', 'How many to show', 'number'), tone] },
  html: { label: 'Custom code', start: { code: '<p>New section</p>', type: 'html' }, fields: [spec('code', 'HTML, CSS and JavaScript', 'long'), spec('height', 'Height in pixels', 'number'), spec('title', 'Title'), tone] },
}

/** Marks something made in test mode. */
export const testBadge = (t: OfficeWords) => `<span class="test-badge">${t.test.badge}</span>`

// A small line icon for each place in the back office's side menu.
const navIcons: Record<string, string> = {
  '/dashboard': '<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/>',
  '/edit': '<path d="M4 20l4-1L19 8l-3-3L5 16z"/>',
  '/messages': '<path d="M4 5h16v11H9l-5 4z"/>',
  '/pages': '<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5"/>',
  '/items': '<path d="M4 7l8-4 8 4-8 4z"/><path d="M4 7v10l8 4 8-4V7"/>',
  '/data': '<ellipse cx="12" cy="6" rx="8" ry="3"/><path d="M4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6"/><path d="M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>',
  '/media': '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="M21 16l-5-5-9 9"/>',
  '/news': '<path d="M4 5h13v14H6a2 2 0 0 1-2-2z"/><path d="M17 9h3v8a2 2 0 0 1-2 2"/><path d="M8 9h5M8 13h5"/>',
  '/changes': '<path d="M3 12a9 9 0 1 0 2.6-6.4"/><path d="M3 4v5h5"/><path d="M12 7v5l3 2"/>',
  '/stats': '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  '/orders': '<path d="M6 7h12l-1 13H7z"/><path d="M9 7a3 3 0 0 1 6 0"/>',
  '/customers': '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M21.5 20a6.5 6.5 0 0 0-4-6"/>',
  '/approvals': '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  '/automations': '<path d="M13 3L5 14h6l-1 7 8-11h-6z"/>',
  '/publish': '<path d="M12 16V4M7 9l5-5 5 5"/><path d="M5 20h14"/>',
  '/access': '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  '/settings': '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  '/connect': '<path d="M9 7V3M15 7V3"/><path d="M6 7h12v4a6 6 0 0 1-12 0z"/><path d="M12 17v4"/>',
  '/move': '<path d="M12 4v10"/><path d="M8 10l4 4 4-4"/><path d="M4 19h16"/>',
  '/wordpress': '<circle cx="12" cy="12" r="9"/><path d="M3.5 9h17M3.5 15h17M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
  '/nextjs': '<path d="m8 8-4 4 4 4M16 8l4 4-4 4M13.5 5l-3 14"/>',
  '/system': '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
  '/updates': '<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/>',
}
export const navIcon = (path: string) => (navIcons[path] ? `<svg class="cms-i" viewBox="0 0 24 24" aria-hidden="true">${navIcons[path]}</svg>` : '')

/** One back office page. Owner-only pages may pass the owner's code instead of a desk. */
export const office = (site: SiteRow, at: Desk | string, title: string, body: string, notice?: Notice, status = 200, script = '') => {
  const desk = typeof at === 'string' ? ownerDesk(at) : at
  const nonce = script ? newToken() : ''
  const settings = JSON.parse(site.settings) as Settings
  const t = officeText(site)
  const base = `${escapeHtml(desk.base)}`
  const links: [string, string][] = [['/dashboard', t.nav.overview], ['/changes', t.nav.changes], ['/access', t.nav.access], ['/stats', t.nav.stats], ['/orders', t.nav.orders], ['/pages', t.nav.pages], ['/items', t.nav.products], ['/data', t.nav.data], ['/approvals', approvalWords(site).title], ['/automations', t.automations.title], ['/media', t.nav.images], ['/customers', t.nav.customers], ['/messages', t.messagesHeading], ['/news', t.news.title], ['/publish', t.nav.publish], ['/connect', t.nav.connect], ['/move', t.nav.move], ['/wordpress', t.nav.wordpress], ['/nextjs', t.nav.nextjs], ['/settings', t.nav.settings], ['/system', t.nav.system], ['/updates', t.nav.updates]]
  // Any staff member may be an approver, so Approvals is always in their menu. The page shows only what they may see.
  const shown = desk.staff ? links.filter(([path]) => path === '/dashboard' || path === '/approvals' || (staffMenu[path] && allows(desk, staffMenu[path]))) : links
  const copy = t.lang === 'th'
    ? { home: 'หน้าแรก', messages: 'ข้อความ', light: 'สว่าง', dark: 'มืด', auto: 'อัตโนมัติ', theme: 'สีหน้าจอ', website: 'เว็บไซต์', business: 'ธุรกิจ', setup: 'ตั้งค่า', more: 'อื่นๆ', build: 'สร้างและจัดการ', run: 'ดูแลระบบ', preview: 'ดูเว็บ', dashboard: 'หลังบ้าน', edit: 'แก้ไขเว็บ', live: 'เปิดหน้าเว็บ', workspace: 'พื้นที่ของเจ้าของ' }
    : t.lang === 'de'
      ? { home: 'Start', messages: 'Nachrichten', light: 'Hell', dark: 'Dunkel', auto: 'Automatisch', theme: 'Farben', website: 'Website', business: 'Geschäft', setup: 'Einrichtung', more: 'Mehr', build: 'Aufbauen', run: 'Betreiben', preview: 'Vorschau', dashboard: 'Verwaltung', edit: 'Website bearbeiten', live: 'Website öffnen', workspace: 'Ihr Arbeitsbereich' }
      : { home: 'Home', messages: 'Messages', light: 'Light', dark: 'Dark', auto: 'Auto', theme: 'Colours', website: 'Website', business: 'Business', setup: 'Setup', more: 'More', build: 'Build and manage', run: 'Run the business', preview: 'Preview', dashboard: 'Dashboard', edit: 'Edit site', live: 'Open site', workspace: 'Owner workspace' }
  const item = new Map(shown)
  const isAvailable = (path: string) => item.has(path)
  const activePath = links.find(([, label]) => label === title)?.[0] ?? '/dashboard'
  const navLink = (path: string, label?: string) => {
    const text = label ?? item.get(path)
    if (!text || !isAvailable(path)) return ''
    return `<a${path === activePath ? ' aria-current="page"' : ''} href="${base}${path}">${navIcon(path)}<span>${escapeHtml(text)}</span></a>`
  }
  const group = (label: string, paths: string[]) => {
    const items = paths.map((path) => navLink(path)).join('')
    return items ? `<section class="cms-nav-group"><h2>${escapeHtml(label)}</h2>${items}</section>` : ''
  }
  // Pages most owners rarely need sit folded under More, and open by themselves while one of them is in use.
  const more = (label: string, paths: string[]) => {
    const items = paths.map((path) => navLink(path)).join('')
    return items ? `<details class="cms-nav-group cms-nav-more"${paths.includes(activePath) ? ' open' : ''}><summary>${escapeHtml(label)}</summary><div class="cms-nav-more__links">${items}</div></details>` : ''
  }
  // The overview asks for a sign-in in its own list; other pages keep the reminder at the top.
  const keepKey = desk.code && !site.owner_customer_id && title !== t.nav.overview ? `<p class="cms-notice cms-keep-key" role="note"><b>${t.admin.bannerTitle}.</b> ${t.admin.banner} ${t.admin.bannerLink(`${base}/dashboard#owner-account`)}</p>` : ''
  const previewHref = desk.staff && !allows(desk, 'pages') ? '/' : `${base}/preview`
  // Edit site is the back office's front door: the visual editor on the home page. The form editor stays under Pages.
  const editHref = isAvailable('/pages') ? base : `${base}/dashboard`
  const canPublish = isAvailable('/publish')
  const identity = desk.staff ? escapeHtml(desk.staff.name) : escapeHtml(settings.name)
  const who = desk.staff
    ? `<div class="cms-user"><span>${t.staffLoggedIn(identity)}</span><form action="/logout" method="post"><button class="button button--small button--ghost" type="submit">${t.logOut}</button></form></div>`
    : `<div class="cms-user"><span>${copy.workspace}</span><strong>${identity}</strong>${desk.base === '/admin' ? `<form action="/admin/logout" method="post"><button class="button button--small button--ghost" type="submit">${t.logOut}</button></form>` : ''}</div>`
  return html(
    shell(
      `${settings.name}: ${title}`,
      `<div class="cms-workspace">
<header class="cms-topbar">
  <a class="cms-mark" href="${base}" aria-label="${escapeHtml(copy.dashboard)}">WE</a>
  <nav class="cms-mode-tabs" aria-label="${escapeHtml(t.navLabel)}">
    <a href="${escapeHtml(previewHref)}">${escapeHtml(copy.preview)}</a>
    <a${activePath !== '/pages' ? ' aria-current="page"' : ''} href="${base}/dashboard">${escapeHtml(copy.dashboard)}</a>
    <a${activePath === '/pages' ? ' aria-current="page"' : ''} href="${escapeHtml(editHref)}">${escapeHtml(copy.edit)}</a>
  </nav>
  <p class="cms-site-name">${escapeHtml(settings.name)}</p>
  <div class="cms-top-actions"><a class="cms-open-site" href="/" target="_blank" rel="noopener">${escapeHtml(copy.live)} ↗</a>${canPublish ? `<a class="cms-publish" href="${base}/publish">${escapeHtml(t.nav.publish)}</a>` : ''}</div>
</header>
${keepKey}<div class="cms-console">
  <aside class="cms-sidebar">
    <p class="cms-sidebar-label">${escapeHtml(copy.dashboard)}</p>
    <nav aria-label="${escapeHtml(t.navLabel)}" class="cms-nav">
      <div class="cms-nav-group cms-nav-main">${navLink('/dashboard', copy.home)}${isAvailable('/pages') ? `<a href="${base}">${navIcon('/edit')}<span>${escapeHtml(copy.edit)}</span></a>` : ''}${navLink('/items')}${navLink('/orders')}${navLink('/customers')}${isAvailable('/messages') ? navLink('/messages', copy.messages) : ''}${navLink('/settings')}</div>
      ${more(copy.more, ['/pages', '/media', '/publish', '/stats', '/news', '/data', '/changes', '/approvals', '/automations', '/access', '/connect', '/move', '/wordpress', '/nextjs', '/system', '/updates'])}
    </nav>
    <div class="cms-theme" role="group" aria-label="${escapeHtml(copy.theme)}">${(['light', 'dark', 'auto'] as const).map((mode) => `<a data-mode="${mode}" href="${base}/theme/${mode}?back=${encodeURIComponent(`${desk.base}${activePath}`)}">${escapeHtml(copy[mode])}</a>`).join('')}</div>
    ${who}
  </aside>
  <section class="cms-content">
    <div class="cms-page-heading"><h1>${escapeHtml(title)}</h1></div>
    ${notice?.error ? `<p class="cms-notice cms-notice--error" role="alert">${escapeHtml(t.problem(notice.error))}</p>` : ''}${notice?.saved ? `<p class="cms-notice" role="status">${escapeHtml(notice.saved)}</p>` : ''}${body}
  </section>
</div>
</div>`,
      true,
      t.lang,
      script ? `<script nonce="${nonce}">${script}</script>` : '',
    ),
    status,
    // A page with its own script lets only that script run, by a nonce made for this one response.
    script ? { ...privateHeaders, 'Content-Security-Policy': privateHeaders['Content-Security-Policy'].replace("script-src 'none'", `script-src 'nonce-${nonce}'`) } : desk.staff ? staffHeaders : privateHeaders,
  )
}

/** One field of a form. `translate` is false for names the owner chose, such as the fields of their tables. */
export const input = (name: string, field: Spec, value: unknown, t: OfficeWords = officeWords(), translate = true): string => {
  const label = escapeHtml(translate ? t.label(field.label) : field.label)
  const key = escapeHtml(name)
  if (field.kind === 'bool') return `<label class="check"><input name="${key}" type="checkbox"${value ? ' checked' : ''}> ${label}</label>`
  if (field.kind === 'long') return `<label>${label}<textarea name="${key}" rows="4">${escapeHtml(value)}</textarea></label>`
  if (field.kind === 'lines') return `<label>${label}<textarea name="${key}" rows="3">${escapeHtml(Array.isArray(value) ? value.join('\n') : '')}</textarea></label>`
  if (field.kind === 'number') return `<label>${label}<input name="${key}" type="number" value="${escapeHtml(value)}"></label>`
  if (field.kind === 'image') return `<label>${label}<input list="media-list" name="${key}" placeholder="${escapeHtml(t.imagePlaceholder)}" value="${escapeHtml(value)}"></label>`
  if (field.kind === 'select') return `<label>${label}<select name="${key}">${(field.options ?? []).map((option) => `<option value="${escapeHtml(option)}"${option === (value ?? '') ? ' selected' : ''}>${escapeHtml(translate || !option ? t.option(option) : option)}</option>`).join('')}</select></label>`
  if (field.kind === 'list') {
    const rows = Array.isArray(value) ? (value as Record<string, unknown>[]) : []
    // One empty row at the end adds an item. Clearing a row removes it.
    const shown = [...rows, {}]
    return `<fieldset class="cms-list"><legend>${label}</legend><input name="${key}.count" type="hidden" value="${shown.length}">${shown
      .map((row, index) => `<div class="cms-row">${(field.fields ?? []).map((sub) => input(`${name}.${index}.${sub.key}`, sub, row[sub.key], t, translate)).join('')}</div>`)
      .join('')}</fieldset>`
  }
  return `<label>${label}<input name="${key}" value="${escapeHtml(value)}"></label>`
}

export const readField = (form: FormData, name: string, field: Spec): unknown => {
  const raw = form.get(name)
  const value = typeof raw === 'string' ? raw.trim() : ''
  if (field.kind === 'bool') return raw === 'on' ? true : undefined
  if (field.kind === 'number') return value ? Number(value) : undefined
  if (field.kind === 'lines') {
    const lines = value.split('\n').map((line) => line.trim()).filter(Boolean)
    return lines.length ? lines : undefined
  }
  if (field.kind === 'list') {
    const rows: Record<string, unknown>[] = []
    for (let index = 0; index < Math.min(Number(form.get(`${name}.count`)) || 0, 60); index++) {
      const row: Record<string, unknown> = {}
      for (const sub of field.fields ?? []) {
        const read = readField(form, `${name}.${index}.${sub.key}`, sub)
        if (read !== undefined) row[sub.key] = read
      }
      // A select always sends a value, so it alone doesn't make a row count.
      if (Object.keys(row).some((key) => field.fields?.find((sub) => sub.key === key)?.kind !== 'select')) rows.push(row)
    }
    return rows.length || !field.optional ? rows : undefined
  }
  return value || undefined
}

export const firstProblem = (error: z.ZodError) => {
  const issue = error.issues[0]
  return `${issue.path.join(' › ')}: ${issue.message}`
}

const readBlocks = (form: FormData) => {
  const blocks: Block[] = []
  for (let index = 0; index < Math.min(Number(form.get('count')) || 0, 40); index++) {
    const type = String(form.get(`b${index}.type`) ?? '')
    const entry = catalog[type]
    if (!entry) continue
    const block: Block = { type }
    for (const field of entry.fields) {
      const read = readField(form, `b${index}.${field.key}`, field)
      if (read !== undefined) block[field.key] = read
    }
    blocks.push(block)
  }
  return blocks
}

const mediaList = async (env: Env, site: SiteRow) => {
  const { results } = await env.DB.prepare("SELECT id, name FROM media WHERE site_id = ? AND type NOT LIKE 'video/%' ORDER BY id DESC LIMIT 200").bind(site.id).all<{ id: number; name: string }>()
  return `<datalist id="media-list">${results.map((image) => `<option value="/media/${image.id}">${escapeHtml(image.name)}</option>`).join('')}</datalist>`
}

async function pageEditor(env: Env, site: SiteRow, desk: Desk, slug: string, page: { blocks: Block[]; description: string; published: boolean; title: string; translations?: string }, notice?: { error?: string; saved?: string }) {
  const t = officeText(site)
  const tabs = languageTabs(site, (code) => `${desk.base}/page/${slug}${code ? `?lang=${code}` : ''}`, null, (code) => localizePage({ ...page, translations: page.translations ?? '{}' }, code).missing.length)
  const blocks = page.blocks
    .map((block, index) => {
      const entry = catalog[block.type]
      if (!entry) return ''
      return `<fieldset class="cms-block"><legend>${escapeHtml(t.label(entry.label))}</legend><input name="b${index}.type" type="hidden" value="${escapeHtml(block.type)}">
${entry.fields.map((field) => input(`b${index}.${field.key}`, field, block[field.key], t)).join('')}
<div class="cms-actions"><button class="button button--small" name="op" type="submit" value="up:${index}">${t.moveUp}</button><button class="button button--small" name="op" type="submit" value="down:${index}">${t.moveDown}</button><button class="button button--small" name="op" type="submit" value="delete:${index}">${t.deleteSection}</button></div></fieldset>`
    })
    .join('')
  const adders = Object.entries(catalog).map(([type, entry]) => `<button class="button button--small" name="op" type="submit" value="add:${type}">${escapeHtml(t.label(entry.label))}</button>`).join('')
  const revisions = await pageRevisions(env, site.id, slug)
  const history = revisions.length
    ? `<details class="cms-history"><summary>${t.pageHistory}</summary><p>${t.pageHistoryHelp}</p>${revisions.map((revision) => `<form action="${escapeHtml(desk.base)}/page/${escapeHtml(slug)}/restore/${revision.id}" method="post"><span>${escapeHtml(revision.title)} · ${escapeHtml(revision.created_at.slice(0, 16).replace('T', ' '))} UTC${revision.published ? '' : ` ${t.hiddenPage}`}</span><label class="check"><input name="confirm" required type="checkbox"> ${t.confirmRestorePageVersion}</label> <button class="button button--small" type="submit">${t.restorePageVersion}</button></form>`).join('')}</details>`
    : ''
  return office(
    site,
    desk,
    t.editPage(page.title),
    `${tabs}${await mediaList(env, site)}<form action="${escapeHtml(desk.base)}/page/${escapeHtml(slug)}" class="contact-form cms-form" method="post"><input name="count" type="hidden" value="${page.blocks.length}">
<label>${t.pageTitle}<input maxlength="120" name="title" required value="${escapeHtml(page.title)}"></label>
<label>${t.pageDescription}<textarea maxlength="300" name="description" required rows="2">${escapeHtml(page.description)}</textarea></label>
<label class="check"><input name="published" type="checkbox"${page.published ? ' checked' : ''}> ${t.showPage}</label>
${blocks}
<fieldset class="cms-block"><legend>${t.addSection}</legend><div class="cms-actions">${adders}</div></fieldset>
<button class="button cms-save" name="op" type="submit" value="save">${t.savePage}</button></form>
${history}
${slug === 'home' ? '' : `<form action="${escapeHtml(desk.base)}/page/${escapeHtml(slug)}/delete" class="cms-danger contact-form" method="post"><label class="check"><input name="confirm" required type="checkbox"> ${t.confirmDeletePage}</label><button class="button button--small" type="submit">${t.deletePage}</button></form>`}`,
    notice,
  )
}

async function savePageFromForm(request: Request, env: Env, url: URL, site: SiteRow, desk: Desk, slug: string) {
  const form = await request.formData()
  const blocks = readBlocks(form)
  const op = String(form.get('op') ?? 'save')
  const [action, target] = op.split(':')
  const index = Number(target)
  if (action === 'up' && index > 0) blocks.splice(index - 1, 0, ...blocks.splice(index, 1))
  if (action === 'down' && index < blocks.length - 1) blocks.splice(index + 1, 0, ...blocks.splice(index, 1))
  if (action === 'delete') blocks.splice(index, 1)
  if (action === 'add' && catalog[target]) blocks.push(structuredClone(catalog[target].start))

  const page = { blocks, description: String(form.get('description') ?? '').trim(), published: form.get('published') === 'on', title: String(form.get('title') ?? '').trim() }
  const invalid = z.object({ blocks: z.array(blockSchema).min(1).max(40), description: z.string().min(1).max(300), title: z.string().min(1).max(120) }).safeParse(page)
  const t = officeText(site)
  if (!invalid.success) return pageEditor(env, site, desk, slug, page, { error: t.notSaved(firstProblem(invalid.error)) })
  const stored = JSON.stringify(invalid.data.blocks)
  if (stored.length > maxBlocksBytes) return pageEditor(env, site, desk, slug, page, { error: t.notSaved(t.pageTooLarge) })
  await rememberPage(env, site.id, slug)
  await env.DB.prepare(`INSERT INTO pages (site_id, slug, title, description, published, blocks) VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT (site_id, slug) DO UPDATE SET title = excluded.title, description = excluded.description, published = excluded.published, blocks = excluded.blocks, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`)
    .bind(site.id, slug, page.title, page.description, page.published ? 1 : 0, stored)
    .run()
  return see(url, `${desk.base}/page/${slug}?saved=1`)
}

/** Messages and bookings sent through forms, with buttons to move them along. */
async function messageList(env: Env, site: SiteRow, desk: Desk) {
  const [{ results: pages }, { results: entries }] = await Promise.all([
    env.DB.prepare(`SELECT slug, blocks FROM pages WHERE site_id = ? AND blocks LIKE '%"type":"form"%'`).bind(site.id).all<{ blocks: string; slug: string }>(),
    env.DB.prepare('SELECT entries.id, form, page, data, status, entries.test, entries.created_at, customers.email AS customer FROM entries LEFT JOIN customers ON customers.id = entries.customer_id WHERE entries.site_id = ? ORDER BY entries.id DESC LIMIT 200').bind(site.id).all<{ created_at: string; customer: null | string; data: string; form: string; id: number; page: string; status: string; test: number }>(),
  ])
  const t = officeText(site)
  const labels = entryFields(pages)
  return entries.length
    ? entries
        .map((entry) => {
          const data = JSON.parse(entry.data) as Record<string, unknown>
          const fields = labels.get(`${entry.page}/${entry.form}`) ?? Object.keys(data).map((name) => ({ label: name, name }) as FormField)
          const list = fields
            .filter((field) => data[field.name] !== undefined)
            .map((field) => `<div><dt>${escapeHtml(field.label)}</dt><dd class="pre-line">${escapeHtml(data[field.name] === true ? t.yes : data[field.name] === false ? t.no : data[field.name])}</dd></div>`)
            .join('')
          const buttons = statuses.filter((status) => status !== entry.status)
            .map((status) => `<button class="button button--small" name="status" type="submit" value="${status}">${escapeHtml(t.entryAction(status))}</button> `)
            .join('')
          const remove = `<label class="check"><input name="confirm" type="checkbox"> ${escapeHtml(t.confirmDeleteEntry)}</label><button class="button button--small" name="status" type="submit" value="delete">${escapeHtml(t.entryAction('delete'))}</button>`
          return `<article class="card account__record"><h3>${escapeHtml(entry.form)} · ${escapeHtml(t.entryState(entry.status))}${entry.test ? testBadge(t) : ''}</h3><p class="post-date">${escapeHtml(entry.created_at.slice(0, 16).replace('T', ' '))} UTC${entry.customer ? ` · ${escapeHtml(entry.customer)}` : ''}</p><dl>${list}</dl><form action="${escapeHtml(desk.base)}/entry/${entry.id}" method="post">${buttons}${remove}</form></article>`
        })
        .join('')
    : `<p>${t.noEntries}</p>`
}

/** On the account dashboard the private link is never shown, but the owner can make a fresh one for Claude here. */
const adminClaude = (steps: FirstSteps | null, t: OfficeWords) => {
  const a = t.admin
  if (steps && !steps.claude) return `<p>${a.claudeNotYet}</p><form action="/admin/claude-link" method="post"><button class="button" type="submit">${a.makeLink}</button></form>`
  return `<p role="status"><b>${t.start.claudeConnected}</b></p><details><summary>${a.makeNewLink}</summary><form action="/admin/claude-link" class="contact-form" method="post"><p>${a.claudeConnected}</p><label class="check"><input name="confirm" required type="checkbox"> ${a.confirmNewLink}</label><button class="button" type="submit">${a.makeNewLink}</button></form></details>`
}

const isAvailableOwner = (desk: Desk) => !desk.staff || allows(desk, 'pages')

async function overview(env: Env, url: URL, site: SiteRow, desk: Desk) {
  const t = officeText(site)
  const settings = JSON.parse(site.settings) as Settings
  if (desk.staff) {
    const intro = desk.staff.permissions.length ? `<p>${t.staffIntro}</p>` : `<p role="status">${t.staffNoAreas}</p>`
    return office(site, desk, t.nav.overview, `${intro}${allows(desk, 'messages') ? `<h2>${t.messagesHeading}</h2>${await messageList(env, site, desk)}` : ''}`)
  }
  const [latest, steps, changedToday, tests] = await Promise.all([latestRelease(), firstSteps(env, site), claudeChangesToday(env), testCounts(env)])
  const newer = latest && isNewer(latest.version, version) ? `<p role="status">${t.versionAvailable(escapeHtml(latest.version), `${escapeHtml(desk.base)}/updates`)}</p>` : ''
  const w = t.test
  const testTotal = tests.orders + tests.records + tests.entries + tests.customers
  const testCard = `<section class="owner-account-card" id="test-mode"><h2>${w.heading}</h2><p>${w.help}</p>${tests.active ? `<p role="status"><b>${w.active}</b></p><p><a class="button button--small" href="/" rel="noopener" target="_blank">${w.open}</a></p><form action="${escapeHtml(desk.base)}/test-mode/end" method="post"><button class="button button--small button--ghost" type="submit">${w.end}</button></form>` : `<form action="${escapeHtml(desk.base)}/test-mode" method="post"><button class="button button--small" type="submit">${w.start}</button></form>`}${testTotal ? `<p>${w.data(tests.orders, tests.records, tests.entries, tests.customers)}</p><form action="${escapeHtml(desk.base)}/test-mode/clear" class="contact-form" method="post"><label class="check"><input name="confirm" required type="checkbox"> ${w.confirm}</label><button class="button button--small" type="submit">${w.clear}</button></form>` : ''}${url.searchParams.has('testcleared') ? `<p role="status">${w.cleared}</p>` : ''}</section>`
  const changed = changedToday ? `<p role="status">${t.changes.overviewNote(changedToday, `${escapeHtml(desk.base)}/changes`)}</p>` : ''
  const started = isStarter(url.searchParams.get('started')) ? `<p role="status">${site.live_version ? t.start.startedLive(`${escapeHtml(desk.base)}/publish`) : t.start.started(`${escapeHtml(desk.base)}/preview`, `${escapeHtml(desk.base)}/publish`)}</p>` : ''
  const incomplete = steps && !Object.values(steps).every(Boolean)
  // The checklist remains available for reassurance, but a new owner starts with a concrete build choice instead.
  const firstTime = incomplete ? `<details class="cms-project-checklist"><summary>${t.start.checklistHeading}</summary>${checklist(steps, escapeHtml(desk.base), t)}</details>` : ''
  const mcpUrl = desk.code ? `${url.origin}/mcp/${desk.code}` : ''
  const isThai = t.lang === 'th'
  const dashboard = isThai
    ? { content: 'จัดการหน้าเว็บและเนื้อหา', people: 'ลูกค้าและคำสั่งซื้อ', operate: 'เวิร์กโฟลว์และการอนุมัติ', connect: 'เชื่อมต่อ Claude และบริการอื่น', publish: site.live_version ? 'เวอร์ชันออนไลน์กำลังใช้งาน' : 'ยังไม่มีเวอร์ชันออนไลน์', draft: 'แก้ไขหน้าเว็บ', data: 'ข้อมูล', customers: 'ลูกค้า', automation: 'ระบบอัตโนมัติ', integrations: 'การเชื่อมต่อ', release: 'เผยแพร่', ready: 'เริ่มสร้างพื้นที่ของคุณ', readyHelp: 'เลือกตัวอย่างที่แก้ไขต่อได้ทันที หรือบอก Claude ว่าต้องการระบบอะไร', example: 'เลือกตัวอย่าง', claude: 'สร้างกับ Claude', claudeHelp: 'เชื่อม Claude ครั้งเดียว แล้วคุยให้มันสร้างเว็บไซต์และหลังบ้านให้คุณ', connectClaude: 'เชื่อม Claude' }
    : { content: 'Manage pages and content', people: 'Customers and orders', operate: 'Workflows and approvals', connect: 'Connect Claude and other services', publish: site.live_version ? 'A live version is active' : 'No live version yet', draft: 'Edit site', data: 'Data', customers: 'Customers', automation: 'Automations', integrations: 'Integrations', release: 'Publish', ready: 'Start building your workspace', readyHelp: 'Choose an example you can change right away, or tell Claude what system you need.', example: 'Choose an example', claude: 'Build with Claude', claudeHelp: 'Connect Claude once, then ask it to build your website and back office.', connectClaude: 'Connect Claude' }
  const claudeSetup = desk.code
    ? `<details><summary>${escapeHtml(dashboard.connectClaude)}</summary><div>${claudeLinkField(mcpUrl, t)}${connectGuide(t)}</div></details>`
    : adminClaude(steps, t)
  const buildChoice = !steps?.build
    ? `<section class="cms-build-choice"><div><p>${escapeHtml(dashboard.ready)}</p><h2>${escapeHtml(settings.name)}</h2><span>${escapeHtml(dashboard.readyHelp)}</span></div><div class="cms-build-choice__actions"><a class="button" href="${escapeHtml(desk.base)}/starters">${escapeHtml(dashboard.example)}</a><details><summary>${escapeHtml(dashboard.claude)}</summary><div class="contact-form cms-build-choice__details"><p>${escapeHtml(dashboard.claudeHelp)}</p>${claudeSetup}</div></details></div></section>`
    : ''
  const b = escapeHtml(desk.base)
  const waiting = site.live_version ? await unpublishedChanges(env, site) : null
  const waitingCount = waiting ? waiting.pages.length + (waiting.settings ? 1 : 0) : 0
  const att = isThai
    ? { heading: 'ต้องดูแล', allGood: 'ทุกอย่างเรียบร้อย ไม่มีอะไรต้องทำตอนนี้', openSite: 'เปิดเว็บ', live: 'ออนไลน์อยู่', notLive: 'ยังไม่ออนไลน์', publishT: 'เผยแพร่เว็บของคุณ', publishD: 'คนทั่วไปจะยังไม่เห็นเว็บ จนกว่าจะกดเผยแพร่ครั้งแรก', publishB: 'เผยแพร่', waitingT: `มีการแก้ ${waitingCount} อย่างรอขึ้นเว็บ`, waitingD: 'สิ่งที่แก้ไว้จะขึ้นเว็บจริงเมื่อกดเผยแพร่', waitingB: 'ดูและเผยแพร่', keyT: 'สร้างการเข้าสู่ระบบ', keyD: 'ตอนนี้ลิงก์นี้เป็นทางเดียวที่เข้าหลังบ้านได้ ตั้งอีเมลและรหัสผ่านไว้กันหลุด', keyB: 'สร้างเลย', testT: 'โหมดทดสอบเปิดอยู่', testD: 'คำสั่งซื้อและข้อมูลตอนนี้เป็นของทดสอบ ปิดเมื่อพร้อมรับของจริง', testB: 'ดูโหมดทดสอบ', claudeT: 'เชื่อมต่อ Claude', claudeD: 'ให้ Claude ช่วยสร้างและดูแลเว็บผ่านภาษาปกติ', claudeB: 'เชื่อมต่อ', doctorT: 'ตรวจเว็บก่อนเผยแพร่', doctorD: 'หมอเว็บดูรูปที่ไม่มีคำอธิบาย ลิงก์เสีย และหน้าที่ล้นจอมือถือ แล้วแก้ให้', doctorB: 'เปิดหมอเว็บ', shortcuts: 'ทางลัด' }
    : { heading: 'Needs your attention', allGood: 'All good. Nothing needs you right now.', openSite: 'Open site', live: 'Live', notLive: 'Not live yet', publishT: 'Publish your site', publishD: 'Visitors see nothing until you publish for the first time.', publishB: 'Publish', waitingT: `${waitingCount} ${waitingCount === 1 ? 'change waits' : 'changes wait'} to go live`, waitingD: 'What you changed shows on the live site when you publish.', waitingB: 'Review and publish', keyT: 'Create a sign-in', keyD: 'Right now this link is the only way into your back office. Add an email and password so you never get locked out.', keyB: 'Create it', testT: 'Test mode is on', testD: 'Orders and data are test ones for now. Turn it off when you are ready for real ones.', testB: 'See test mode', claudeT: 'Connect Claude', claudeD: 'Let Claude build and look after the site in ordinary words.', claudeB: 'Connect', doctorT: 'Check the site before publishing', doctorD: 'The site doctor finds photos without a description, broken links and pages too wide for phones, and fixes them.', doctorB: 'Open the site doctor', shortcuts: 'Shortcuts' }
  const attention: [string, string, string, string, boolean][] = [
    ...(!site.live_version && allows(desk, 'publish') ? [[att.publishT, att.publishD, `${b}/publish`, att.publishB, true] as [string, string, string, string, boolean]] : []),
    ...(waitingCount && allows(desk, 'publish') ? [[att.waitingT, att.waitingD, `${b}/publish`, att.waitingB, true] as [string, string, string, string, boolean]] : []),
    ...(desk.code && !site.owner_customer_id ? [[att.keyT, att.keyD, `${b}/dashboard?signin=1#owner-account`, att.keyB, false] as [string, string, string, string, boolean]] : []),
    ...(tests.active ? [[att.testT, att.testD, '#test-mode', att.testB, false] as [string, string, string, string, boolean]] : []),
    ...(steps && !steps.claude && desk.code ? [[att.claudeT, att.claudeD, `${b}/connect`, att.claudeB, false] as [string, string, string, string, boolean]] : []),
    [att.doctorT, att.doctorD, b, att.doctorB, false],
  ]
  const host = new URL(url.origin).host
  const [counts, visitors] = await Promise.all([
    env.DB.prepare(`SELECT
      (SELECT COUNT(*) FROM orders WHERE site_id = ?1 AND status IN ('pending', 'paid') AND test = 0) AS orders,
      (SELECT COUNT(*) FROM entries WHERE site_id = ?1 AND status = 'new' AND test = 0) AS messages,
      (SELECT COUNT(*) FROM items WHERE site_id = ?1 AND collection = 'products' AND published = 1) AS products`).bind(site.id).first<{ messages: number; orders: number; products: number }>(),
    env.DB.prepare("SELECT COALESCE(SUM(visitors), 0) AS total FROM stats_daily WHERE site_id = ? AND day >= date('now', '-6 days')").bind(site.id).first<{ total: number }>(),
  ])
  const o = t.lang === 'th'
    ? { visitors: 'ผู้เข้าชม 7 วันล่าสุด', orders: 'คำสั่งซื้อที่รอจัดการ', messages: 'ข้อความใหม่', products: 'สินค้าที่ขายอยู่', domain: '+ ใช้โดเมนของคุณเอง', edit: 'แก้ไขเว็บ', seeT: 'ใครเห็นเว็บของคุณ', seeD: 'สิ่งที่แก้จะเป็นส่วนตัวจนกว่าคุณจะเผยแพร่', liveAll: 'ทุกคนเห็นเว็บแล้ว', notYet: 'ยังไม่มีใครเห็นเว็บ', waiting: (n: number) => `มี ${n} อย่างที่ยังไม่ได้เผยแพร่`, upToDate: 'ทุกอย่างเผยแพร่แล้ว', publish: 'เผยแพร่', teamT: 'ทำงานร่วมกัน', teamD: 'ให้ทีมมีที่เข้าระบบของตัวเอง หรือให้ Claude ช่วย', team: 'เพิ่มคนในทีม', claude: 'เชื่อมต่อ Claude', ordersT: (n: number) => `มีคำสั่งซื้อ ${n} รายการรอจัดการ`, ordersD: 'ตรวจการชำระเงินและส่งของให้ลูกค้า', ordersB: 'ดูคำสั่งซื้อ', messagesT: (n: number) => `มีข้อความใหม่ ${n} ข้อความ`, messagesD: 'ข้อความและการจองจากแบบฟอร์มในเว็บ', messagesB: 'อ่านข้อความ', more: 'ตัวเลือกเพิ่มเติม' }
    : t.lang === 'de'
      ? { visitors: 'Besucher, letzte 7 Tage', orders: 'Offene Bestellungen', messages: 'Neue Nachrichten', products: 'Produkte im Verkauf', domain: '+ Eigene Domain verbinden', edit: 'Website bearbeiten', seeT: 'Wer Ihre Website sieht', seeD: 'Änderungen bleiben privat, bis Sie veröffentlichen.', liveAll: 'Für alle online', notYet: 'Noch nicht online', waiting: (n: number) => `${n} ${n === 1 ? 'Änderung ist' : 'Änderungen sind'} noch nicht veröffentlicht`, upToDate: 'Alles ist veröffentlicht', publish: 'Veröffentlichen', teamT: 'Gemeinsam arbeiten', teamD: 'Geben Sie Ihrem Team eigene Zugänge, oder lassen Sie Claude helfen.', team: 'Teammitglied einladen', claude: 'Claude verbinden', ordersT: (n: number) => `${n} ${n === 1 ? 'offene Bestellung' : 'offene Bestellungen'}`, ordersD: 'Zahlung prüfen und an Ihre Kundschaft versenden.', ordersB: 'Bestellungen ansehen', messagesT: (n: number) => `${n} ${n === 1 ? 'neue Nachricht' : 'neue Nachrichten'}`, messagesD: 'Nachrichten und Buchungen aus den Formularen Ihrer Website.', messagesB: 'Nachrichten lesen', more: 'Weitere Optionen' }
      : { visitors: 'Visitors, last 7 days', orders: 'Orders to handle', messages: 'New messages', products: 'Products for sale', domain: '+ Connect your own domain', edit: 'Edit site', seeT: 'Who can see your site', seeD: 'Your changes stay private until you publish them.', liveAll: 'Online for everyone', notYet: 'Not online yet', waiting: (n: number) => `${n} ${n === 1 ? 'change' : 'changes'} not published yet`, upToDate: 'Everything is published', publish: 'Publish', teamT: 'Work on it together', teamD: 'Give your team their own sign-in, or let Claude help.', team: 'Invite a team member', claude: 'Connect Claude', ordersT: (n: number) => `${n} ${n === 1 ? 'order' : 'orders'} to handle`, ordersD: 'Check the payment and send them to your customers.', ordersB: 'See orders', messagesT: (n: number) => `${n} new ${n === 1 ? 'message' : 'messages'}`, messagesD: 'Messages and bookings from the forms on your site.', messagesB: 'Read them', more: 'More options' }
  const ordersWaiting = counts?.orders ?? 0
  const newMessages = counts?.messages ?? 0
  attention.unshift(
    ...(ordersWaiting && allows(desk, 'orders') ? [[o.ordersT(ordersWaiting), o.ordersD, `${b}/orders`, o.ordersB, true] as [string, string, string, string, boolean]] : []),
    ...(newMessages && allows(desk, 'messages') ? [[o.messagesT(newMessages), o.messagesD, '#messages', o.messagesB, false] as [string, string, string, string, boolean]] : []),
  )
  const [week] = await Promise.all([
    env.DB.prepare(`SELECT
      (SELECT COUNT(*) FROM orders WHERE site_id = ?1 AND test = 0 AND created_at >= datetime('now', '-7 days')) AS orders,
      (SELECT COUNT(*) FROM entries WHERE site_id = ?1 AND test = 0 AND created_at >= datetime('now', '-7 days')) AS messages`).bind(site.id).first<{ messages: number; orders: number }>(),
  ])
  const h = t.lang === 'th'
    ? { hello: 'สวัสดีครับ', ask: 'วันนี้อยากทำอะไรกับเว็บ?', view: 'ดูเว็บ', doNow: 'ต้องทำตอนนี้', moreToDo: (n: number) => `และอีก ${n} อย่าง`, allGood: 'ไม่มีอะไรต้องทำตอนนี้ เยี่ยมเลย', what: 'ทำอะไรดี', edit: 'แก้ไขเว็บ', editD: 'เปลี่ยนข้อความ รูป', product: 'เพิ่มสินค้า', productD: 'รูป ราคา ชื่อ', orders: 'คำสั่งซื้อ', ordersD: (n: number) => (n ? `${n} รอจัดการ` : 'ไม่มีค้าง'), publish: 'เผยแพร่', publishD: (n: number, live: boolean) => (!live ? 'ยังไม่ออนไลน์' : n ? `${n} อย่างรออยู่` : 'เผยแพร่ครบแล้ว'), week: '7 วันที่ผ่านมา', visitors: 'คนเข้าเว็บ', weekOrders: 'คำสั่งซื้อ', weekMessages: 'ข้อความ' }
    : t.lang === 'de'
      ? { hello: 'Hallo', ask: 'Was möchten Sie heute an Ihrer Website machen?', view: 'Website ansehen', doNow: 'Jetzt zu tun', moreToDo: (n: number) => `und ${n} weitere`, allGood: 'Gerade ist nichts zu tun. Sehr gut.', what: 'Was möchten Sie tun?', edit: 'Website bearbeiten', editD: 'Texte und Bilder ändern', product: 'Produkt hinzufügen', productD: 'Bild, Preis, Name', orders: 'Bestellungen', ordersD: (n: number) => (n ? `${n} offen` : 'Nichts offen'), publish: 'Veröffentlichen', publishD: (n: number, live: boolean) => (!live ? 'Noch nicht online' : n ? `${n} ${n === 1 ? 'Änderung wartet' : 'Änderungen warten'}` : 'Alles veröffentlicht'), week: 'Letzte 7 Tage', visitors: 'Besucher', weekOrders: 'Bestellungen', weekMessages: 'Nachrichten' }
      : { hello: 'Hello', ask: 'What would you like to do with your site today?', view: 'View site', doNow: 'To do now', moreToDo: (n: number) => `and ${n} more`, allGood: 'Nothing to do right now. Nice.', what: 'What would you like to do?', edit: 'Edit site', editD: 'Change words and photos', product: 'Add a product', productD: 'Photo, price, name', orders: 'Orders', ordersD: (n: number) => (n ? `${n} to handle` : 'Nothing waiting'), publish: 'Publish', publishD: (n: number, live: boolean) => (!live ? 'Not online yet' : n ? `${n} ${n === 1 ? 'change waits' : 'changes wait'}` : 'All published'), week: 'Last 7 days', visitors: 'Visitors', weekOrders: 'Orders', weekMessages: 'Messages' }
  // The home page: the site itself first (its name, whether it is live, a small likeness in its own colours), then the
  // few things to do, a row of everyday actions and the last seven days. Plain type and hairlines, no decoration.
  const yourSite = t.lang === 'th' ? 'เว็บไซต์ของคุณ' : t.lang === 'de' ? 'Ihre Website' : 'Your website'
  const actionIcon = (path: string) => navIcon(path)
  const quick = [
    ...(isAvailableOwner(desk) ? [[b, '/edit', h.edit]] : []),
    ...(allows(desk, 'products') ? [[`${b}/items#new-item`, '/items', h.product]] : []),
    ...(allows(desk, 'orders') ? [[`${b}/orders`, '/orders', `${h.orders}${counts?.orders ? ` · ${counts.orders}` : ''}`]] : []),
    ...(allows(desk, 'publish') ? [[`${b}/publish`, '/publish', `${h.publish}${waitingCount ? ` · ${waitingCount}` : ''}`]] : []),
  ]
  const tiles = quick.length ? `<section class="cms-section"><h2 class="cms-section__title">${escapeHtml(h.what)}</h2><nav class="cms-quick">${quick.map(([href, icon, label]) => `<a href="${escapeHtml(href)}">${actionIcon(icon)}<span>${escapeHtml(label)}</span></a>`).join('')}</nav></section>` : ''
  const weekNums = `<section class="cms-section"><h2 class="cms-section__title">${escapeHtml(h.week)}</h2><div class="cms-week">${[[h.visitors, visitors?.total ?? 0, `${b}/stats`], [h.weekOrders, week?.orders ?? 0, `${b}/orders`], [h.weekMessages, week?.messages ?? 0, `${b}/messages`]].map(([label, value, href]) => `<a class="cms-num" href="${escapeHtml(String(href))}"><b>${Number(value).toLocaleString(t.lang === 'de' ? 'de-AT' : 'en')}</b><small>${escapeHtml(String(label))}</small></a>`).join('')}</div></section>`
  const shown = attention.slice(0, 3)
  const rest = attention.slice(3)
  const todoRow = ([title, text, href, action]: [string, string, string, string, boolean], index: number) => `<li><span class="cms-todo-list__n">${index + 1}</span><div><strong>${escapeHtml(title)}</strong><p>${escapeHtml(text)}</p></div><a class="button button--small${index === 0 ? '' : ' button--ghost'}" href="${escapeHtml(href)}">${escapeHtml(action)}</a></li>`
  const doNow = `<section class="cms-section"><h2 class="cms-section__title">${escapeHtml(h.doNow)}</h2>${shown.length ? `<ol class="cms-todo-list">${shown.map(todoRow).join('')}</ol>${rest.length ? `<details class="cms-todo-more"><summary>${escapeHtml(h.moreToDo(rest.length))}</summary><ol class="cms-todo-list" start="4">${rest.map((item, index) => todoRow(item, index + 3)).join('')}</ol></details>` : ''}` : `<p class="cms-quiet">${escapeHtml(h.allGood)}</p>`}</section>`
  const hello = ''
  const siteCard = `<section class="cms-hero"><div class="cms-hero__text"><p class="cms-eyebrow">${escapeHtml(yourSite)}</p><h2 class="cms-hero__name">${escapeHtml(settings.name)}</h2><p class="cms-hero__meta"><span class="cms-status${site.live_version ? ' is-live' : ''}">${escapeHtml(site.live_version ? att.live : att.notLive)}</span><a href="/" target="_blank" rel="noopener">${escapeHtml(host)} ↗</a></p><div class="cms-hero__acts">${isAvailableOwner(desk) ? `<a class="button" href="${b}">${escapeHtml(h.edit)}</a>` : ''}<a class="button button--ghost" href="/" target="_blank" rel="noopener">${escapeHtml(h.view)}</a></div></div><a class="cms-likeness" href="/" target="_blank" rel="noopener" tabindex="-1" aria-hidden="true" style="--site-accent:${escapeHtml(settings.accent || '#1f4d3a')};--site-bg:${escapeHtml(settings.background || '#fbfaf6')};--site-ink:${escapeHtml(settings.text || '#16201b')}"><span class="cms-likeness__bar"><i></i><i></i><i></i><span>${escapeHtml(host)}</span></span><span class="cms-likeness__page"><span class="cms-likeness__nav"><b>${escapeHtml(settings.name)}</b><i></i><i></i><i></i></span><strong>${escapeHtml(settings.tagline || settings.name)}</strong><span class="cms-likeness__lines"><i></i><i></i></span><em></em></span></a></section>`
  const stat = (label: string, value: number, href: string) => `<a class="cms-stat" href="${escapeHtml(href)}"><small>${escapeHtml(label)}</small><b>${value.toLocaleString(t.lang === 'de' ? 'de-AT' : 'en')}</b></a>`
  const numbers = `<section class="cms-stats">${stat(o.visitors, visitors?.total ?? 0, `${b}/stats`)}${stat(o.orders, ordersWaiting, `${b}/orders`)}${stat(o.messages, newMessages, '#messages')}${stat(o.products, counts?.products ?? 0, `${b}/items`)}</section>`
  const cards = `<section class="cms-cards"><article class="cms-card"><h2>${escapeHtml(o.seeT)}</h2><p>${escapeHtml(o.seeD)}</p><div class="cms-state"><span class="cms-live-dot${site.live_version ? ' is-live' : ''}"></span><div><b>${escapeHtml(site.live_version ? o.liveAll : o.notYet)}</b><small>${escapeHtml(waitingCount ? o.waiting(waitingCount) : site.live_version ? o.upToDate : att.publishD)}</small></div>${allows(desk, 'publish') ? `<a class="button button--small${waitingCount || !site.live_version ? '' : ' button--ghost'}" href="${b}/publish">${escapeHtml(o.publish)}</a>` : ''}</div></article>
<article class="cms-card"><h2>${escapeHtml(o.teamT)}</h2><p>${escapeHtml(o.teamD)}</p><div class="cms-card__two"><a class="button button--small button--ghost" href="${b}/customers">${escapeHtml(o.team)}</a><a class="button button--small button--ghost" href="${b}/connect">${escapeHtml(o.claude)}</a></div></article></section>`
  const siteHead = `<section class="cms-site-head"><span class="cms-site-icon" aria-hidden="true">${escapeHtml(settings.name.trim().charAt(0).toUpperCase() || 'W')}</span><div class="cms-site-head__text"><h2>${escapeHtml(settings.name)}</h2>${settings.tagline ? `<p class="cms-site-head__tagline">${escapeHtml(settings.tagline)}</p>` : ''}<p class="cms-chips"><span class="cms-chip"><span class="cms-live-dot${site.live_version ? ' is-live' : ''}"></span>${escapeHtml(site.live_version ? att.live : att.notLive)}</span><a class="cms-chip" href="/" target="_blank" rel="noopener">${escapeHtml(host)}</a><a class="cms-chip cms-chip--add" href="${b}/connect">${escapeHtml(o.domain)}</a></p></div><div class="cms-site-head__acts"><a class="button button--small button--ghost" href="/" target="_blank" rel="noopener">${escapeHtml(att.openSite)} ↗</a>${isAvailableOwner(desk) ? `<a class="button button--small" href="${b}">${escapeHtml(o.edit)}</a>` : ''}</div></section>${numbers}${cards}
<h2 class="cms-attention-title">${escapeHtml(att.heading)}</h2>
<ul class="cms-attention">${attention.map(([title, text, href, action, main]) => `<li><div><strong>${escapeHtml(title)}</strong><p>${escapeHtml(text)}</p></div><a class="button button--small${main ? '' : ' button--ghost'}" href="${escapeHtml(href)}">${escapeHtml(action)}</a></li>`).join('')}</ul>`
  const commandCenter = `<section class="cms-command-center" aria-label="${escapeHtml(t.nav.overview)}"><div class="cms-command-intro"><h2>${escapeHtml(att.shortcuts)}</h2></div><div class="cms-command-grid">
<a class="cms-command-card" href="${escapeHtml(desk.base)}/pages">${navIcon('/pages')}<small>${escapeHtml(dashboard.content)}</small><strong>${escapeHtml(dashboard.draft)} →</strong></a>
<a class="cms-command-card" href="${escapeHtml(desk.base)}/data">${navIcon('/data')}<small>${escapeHtml(dashboard.content)}</small><strong>${escapeHtml(dashboard.data)} →</strong></a>
<a class="cms-command-card" href="${escapeHtml(desk.base)}/customers">${navIcon('/customers')}<small>${escapeHtml(dashboard.people)}</small><strong>${escapeHtml(dashboard.customers)} →</strong></a>
<a class="cms-command-card" href="${escapeHtml(desk.base)}/automations">${navIcon('/automations')}<small>${escapeHtml(dashboard.operate)}</small><strong>${escapeHtml(dashboard.automation)} →</strong></a>
<a class="cms-command-card" href="${escapeHtml(desk.base)}/connect">${navIcon('/connect')}<small>${escapeHtml(dashboard.connect)}</small><strong>${escapeHtml(dashboard.integrations)} →</strong></a>
<a class="cms-command-card" href="${escapeHtml(desk.base)}/publish">${navIcon('/publish')}<small>${escapeHtml(dashboard.publish)}</small><strong>${escapeHtml(dashboard.release)} →</strong></a>
</div></section>`
  // Until the owner has an email sign-in, the private link is their only way back in, so the overview offers one.
  const account = desk.code && !site.owner_customer_id ? `<section class="owner-account-card" id="owner-account"><h2>${t.admin.accountHeading}</h2><p>${t.admin.accountHelp}</p>${ownerAccountForm(desk.code, t)}</section>` : ''
  return office(
    site,
    desk,
    t.nav.overview,
    `<div class="cms-home">${started}${changed}${newer}${hello}${siteCard}${buildChoice}${doNow}${tiles}${url.searchParams.has('signin') ? account : ''}${weekNums}<details class="cms-overview-more"${tests.active ? ' open' : ''}><summary>${escapeHtml(o.more)}</summary>${url.searchParams.has('signin') ? '' : account}${siteHead}${firstTime}${commandCenter}${testCard}<h2 id="messages">${t.messagesHeading}</h2>${await messageList(env, site, desk)}</details></div>
${site.live_version ? `<p>${t.seeWaiting(`${escapeHtml(desk.base)}/publish`)}</p>` : ''}
${steps?.build ? `<details class="cms-claude-help"><summary>${escapeHtml(t.claudeHeading)}</summary><div class="contact-form"><p>${escapeHtml(dashboard.claudeHelp)}</p>${claudeSetup}</div></details>` : ''}`,
  )
}

async function ordersPage(env: Env, site: SiteRow, desk: Desk, error?: string) {
  const settings = JSON.parse(site.settings) as Settings
  const o = officeText(site)
  const t = words(o.lang)
  const { results: orders } = await env.DB.prepare('SELECT * FROM orders WHERE site_id = ? ORDER BY id DESC LIMIT 200').bind(site.id).all<Order>()
  const [lines, history] = await Promise.all([orderLines(env, orders.map((order) => order.id)), orderHistory(env, orders.map((order) => order.id))])
  const rows = orders
    .map((order) => {
      const buttons = orderStatuses
        .filter((status) => status !== order.status)
        .map((status) => `<button class="button button--small" name="status" type="submit" value="${status}">${escapeHtml(o.orderAction(status))}</button> `)
        .join('')
      const changes = (history.get(order.id) ?? []).map((event) => `<li>${escapeHtml(event.created_at.slice(0, 16).replace('T', ' '))} UTC · ${escapeHtml(o.orderState(event.status))} · ${escapeHtml(event.actor_name || o.orderActor(event.actor))}</li>`).join('')
      return `<article class="card account__record"><h3>${orderNumber(order.id)} · ${escapeHtml(o.orderState(order.status))}${order.test ? testBadge(o) : ''}</h3><p class="post-date">${escapeHtml(order.created_at.slice(0, 16).replace('T', ' '))} UTC · ${paymentName(t, order.payment)}</p>${orderDetails(order, lines.get(order.id) ?? [], t)}<p class="pre-line"><strong>${escapeHtml(order.name)}</strong>
${escapeHtml(order.phone)}${order.email ? `\n${escapeHtml(order.email)}` : ''}
${escapeHtml(order.address)}${order.note ? `\n\n${o.orderNote}: ${escapeHtml(order.note)}` : ''}</p>${changes ? `<details class="order-history"><summary>${o.orderHistory}</summary><ul>${changes}</ul></details>` : ''}<form action="${escapeHtml(desk.base)}/orders/${order.id}" method="post">${buttons}</form></article>`
    })
    .join('')
  return office(site, desk, o.nav.orders, `${settings.cart ? '' : `<p role="alert">${o.cartOff}</p>`}<p>${o.ordersHelp}</p>${rows || `<p>${o.noOrders}</p>`}`, error ? { error } : undefined)
}

async function pagesList(env: Env, site: SiteRow, desk: Desk, notice?: { error?: string }) {
  const t = officeText(site)
  const { results } = await env.DB.prepare('SELECT slug, title, published FROM pages WHERE site_id = ? ORDER BY slug').bind(site.id).all<{ published: number; slug: string; title: string }>()
  const rows = results
    .map(
      (page) => `<li><a href="${escapeHtml(desk.base)}/editor/${escapeHtml(page.slug)}">${escapeHtml(page.title)}</a> ${page.published ? '' : t.hiddenPage} <small>/${page.slug === 'home' ? '' : escapeHtml(page.slug)}</small> <a class="button button--small button--ghost" href="${escapeHtml(desk.base)}/page/${escapeHtml(page.slug)}">${t.lang === 'th' ? 'แก้ด้วยฟอร์ม' : 'Edit as form'}</a>
<form action="${escapeHtml(desk.base)}/pages/${escapeHtml(page.slug)}/duplicate" method="post"><label>${t.duplicatePageAddress}<input maxlength="60" name="slug" pattern="[a-z0-9]+(-[a-z0-9]+)*" required></label><button class="button button--small" type="submit">${t.duplicatePage}</button></form></li>`,
    )
    .join('')
  return office(
    site,
    desk,
    t.nav.pages,
    `<p>${t.duplicatePageHelp}</p><ul>${rows || `<li>${t.noPages}</li>`}</ul><h2>${t.addPage}</h2><form action="${escapeHtml(desk.base)}/pages" class="contact-form" method="post"><label>${t.pageTitle}<input maxlength="120" name="title" required></label><label>${t.pageAddress}<input maxlength="60" name="slug" pattern="[a-z0-9]+(-[a-z0-9]+)*" required></label><button class="button" type="submit">${t.createPage}</button></form>`,
    notice,
  )
}

/** Copies a page into an unpublished draft. Translation words deliberately stay behind: their page title can no longer be right. */
async function duplicatePage(request: Request, env: Env, url: URL, site: SiteRow, desk: Desk, sourceSlug: string) {
  const form = await request.formData()
  const slug = pageSlugSchema.safeParse(String(form.get('slug') ?? '').trim())
  const t = officeText(site)
  if (!slug.success || slug.data === sourceSlug) return pagesList(env, site, desk, { error: t.badPage })
  const [source, count] = await Promise.all([
    env.DB.prepare('SELECT title, description, blocks FROM pages WHERE site_id = ? AND slug = ?').bind(site.id, sourceSlug).first<{ blocks: string; description: string; title: string }>(),
    env.DB.prepare('SELECT COUNT(*) AS total FROM pages WHERE site_id = ?').bind(site.id).first<{ total: number }>(),
  ])
  if (!source) return notFound()
  if ((count?.total ?? 0) >= maxPagesPerSite) return pagesList(env, site, desk, { error: t.pagesLimit(maxPagesPerSite) })
  const title = `Copy of ${source.title}`.slice(0, 120)
  const saved = await env.DB.prepare('INSERT INTO pages (site_id, slug, title, description, published, blocks, translations) VALUES (?, ?, ?, ?, 0, ?, ?) ON CONFLICT (site_id, slug) DO NOTHING')
    .bind(site.id, slug.data, title, source.description, source.blocks, '{}')
    .run()
  if (!saved.meta.changes) return pagesList(env, site, desk, { error: t.pageAddressUsed })
  return see(url, `${desk.base}/page/${slug.data}`)
}

async function addPage(request: Request, env: Env, url: URL, site: SiteRow, desk: Desk) {
  const form = await request.formData()
  const title = String(form.get('title') ?? '').trim().slice(0, 120)
  const slug = pageSlugSchema.safeParse(String(form.get('slug') ?? '').trim())
  const t = officeText(site)
  if (!title || !slug.success) return pagesList(env, site, desk, { error: t.badPage })
  const count = await env.DB.prepare('SELECT COUNT(*) AS total FROM pages WHERE site_id = ?').bind(site.id).first<{ total: number }>()
  if ((count?.total ?? 0) >= maxPagesPerSite) return pagesList(env, site, desk, { error: t.pagesLimit(maxPagesPerSite) })
  await env.DB.prepare('INSERT INTO pages (site_id, slug, title, description, published, blocks) VALUES (?, ?, ?, ?, 0, ?) ON CONFLICT (site_id, slug) DO NOTHING')
    .bind(site.id, slug.data, title, title, JSON.stringify([{ heading: title, type: 'hero' }]))
    .run()
  return see(url, `${desk.base}/editor/${slug.data}`)
}

const variantLines = (variants: Variant[] = []) => variants.map((variant) => [variant.name, variant.price, variant.compare_price, variant.stock ?? ''].join(' | ')).join('\n')

const readVariants = (text: string) =>
  text
    .split('\n')
    .map((line) => line.split('|').map((part) => part.trim()))
    .filter(([name]) => name)
    .map(([name, price, comparePrice, stock]) => ({ comparePrice: comparePrice || undefined, name, price: price || undefined, stock: stock ? Number(stock) : null }))

const itemForm = (desk: Desk, item: Partial<Item>, collections: string[], t: OfficeWords) => `<form action="${escapeHtml(desk.base)}/items${item.id ? `/${item.id}` : ''}" class="contact-form cms-form" enctype="multipart/form-data" method="post">
<label>${t.itemName}<input maxlength="160" name="title" required value="${escapeHtml(item.title)}"></label>
<label>${t.itemCollection}<input list="collections" maxlength="40" name="collection" pattern="[a-z0-9-]+" required value="${escapeHtml(item.collection ?? 'products')}"></label>
<datalist id="collections">${collections.map((name) => `<option value="${escapeHtml(name)}"></option>`).join('')}</datalist>
<label>${t.itemCategory}<input maxlength="60" name="category" value="${escapeHtml(item.category)}"></label>
<label>${t.itemPrice}<input maxlength="40" name="price" value="${escapeHtml(item.price)}"></label>
<label>${t.itemComparePrice}<input maxlength="40" name="comparePrice" value="${escapeHtml(item.compare_price)}"></label>
<label>${t.itemStock}<input min="0" name="stock" type="number" value="${escapeHtml(item.stock)}"></label>
<label>${t.itemVariants}<textarea name="variants" rows="3">${escapeHtml(variantLines(item.variants))}</textarea></label>
<label>${t.itemDescription}<textarea maxlength="4000" name="body" rows="3">${escapeHtml(item.body)}</textarea></label>
<label>${t.itemUpload}<input accept="image/png,image/jpeg,image/webp,image/gif" name="file" type="file"></label>
<label>${t.itemImageUrl}<input list="media-list" maxlength="1000" name="imageUrl" value="${escapeHtml(item.image_url)}"></label>
<label>${t.itemImageAlt}<input maxlength="200" name="imageAlt" value="${escapeHtml(item.image_alt)}"></label>
<label>${t.itemLinkLabel}<input maxlength="60" name="linkLabel" value="${escapeHtml(item.link_label)}"></label>
<label>${t.itemLinkHref}<input maxlength="500" name="linkHref" value="${escapeHtml(item.link_href)}"></label>
<label>${t.itemSort}<input name="sort" type="number" value="${escapeHtml(item.sort ?? 0)}"></label>
<label class="check"><input name="published" type="checkbox"${item.published === 0 ? '' : ' checked'}> ${t.showToVisitors}</label>
<button class="button" type="submit">${t.save}</button></form>`

async function itemsPage(env: Env, site: SiteRow, desk: Desk, notice?: { error?: string; saved?: string }) {
  const t = officeText(site)
  const { results } = await env.DB.prepare('SELECT * FROM items WHERE site_id = ? ORDER BY collection, sort, id LIMIT 500').bind(site.id).all<Item>()
  const { results: variants } = await env.DB.prepare('SELECT item_variants.* FROM item_variants JOIN items ON items.id = item_variants.item_id WHERE items.site_id = ? ORDER BY item_variants.sort, item_variants.id').bind(site.id).all<Variant>()
  for (const item of results) item.variants = variants.filter((variant) => variant.item_id === item.id)
  const collections = [...new Set(results.map((item) => item.collection))]
  const rows = results
    .map(
      (item) => `<details class="cms-item"><summary>${escapeHtml(item.title)}${item.price ? ` · ${escapeHtml(item.price)}` : ''} <small>${escapeHtml(item.collection)}${item.published ? '' : t.hiddenItem}</small></summary>${itemLanguageLinks(site, desk, item)}${itemForm(desk, item, collections, t)}<form action="${escapeHtml(desk.base)}/items/${item.id}/delete" class="cms-danger contact-form" method="post"><label class="check"><input name="confirm" required type="checkbox"> ${t.confirmDeleteItem}</label><button class="button button--small" type="submit">${t.delete}</button></form></details>`,
    )
    .join('')
  return office(site, desk, t.nav.products, `${await mediaList(env, site)}${rows || `<p>${t.nothingYet}</p>`}<h2>${t.addNew}</h2>${itemForm(desk, {}, collections, t)}`, notice)
}

async function saveItemFromForm(request: Request, env: Env, url: URL, site: SiteRow, desk: Desk, id?: number) {
  const form = await request.formData()
  const file = form.get('file')
  let imageUrl = String(form.get('imageUrl') ?? '').trim()
  if (file instanceof File && file.size) {
    const saved = await saveImage(env, site.id, file)
    if (saved.error) return itemsPage(env, site, desk, { error: saved.error })
    imageUrl = saved.url!
  }
  const stock = String(form.get('stock') ?? '').trim()
  const item = itemSchema.safeParse({
    body: String(form.get('body') ?? ''),
    category: String(form.get('category') ?? '').trim(),
    collection: String(form.get('collection') ?? '').trim(),
    comparePrice: String(form.get('comparePrice') ?? '').trim(),
    stock: stock ? Number(stock) : null,
    variants: readVariants(String(form.get('variants') ?? '')),
    imageAlt: String(form.get('imageAlt') ?? '').trim(),
    imageUrl,
    linkHref: String(form.get('linkHref') ?? '').trim(),
    linkLabel: String(form.get('linkLabel') ?? '').trim(),
    price: String(form.get('price') ?? '').trim(),
    published: form.get('published') === 'on',
    sort: Number(form.get('sort')) || 0,
    title: String(form.get('title') ?? '').trim(),
  })
  if (!item.success) return itemsPage(env, site, desk, { error: officeText(site).notSaved(firstProblem(item.error)) })
  await writeItem(env, site.id, item.data, id)
  return see(url, `${desk.base}/items?saved=1`)
}

export async function writeItem(env: Env, siteId: number, item: z.infer<typeof itemSchema>, id?: number) {
  const values = [item.collection, item.title, item.price ?? '', item.comparePrice ?? '', item.category ?? '', item.stock ?? null, item.body ?? '', item.imageUrl ?? '', item.imageAlt ?? '', item.linkLabel ?? '', item.linkHref ?? '', item.sort ?? 0, item.published === false ? 0 : 1]
  let saved: null | number = null
  if (id) {
    const result = await env.DB.prepare("UPDATE items SET collection = ?, title = ?, price = ?, compare_price = ?, category = ?, stock = ?, body = ?, image_url = ?, image_alt = ?, link_label = ?, link_href = ?, sort = ?, published = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ? AND site_id = ?")
      .bind(...values, id, siteId)
      .run()
    saved = result.meta.changes ? id : null
  } else {
    const row = await env.DB.prepare('INSERT INTO items (collection, title, price, compare_price, category, stock, body, image_url, image_alt, link_label, link_href, sort, published, site_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id')
      .bind(...values, siteId)
      .first<{ id: number }>()
    saved = row?.id ?? null
  }
  // Options keep their ids when only their details change, so carts and old orders still match.
  if (saved && item.variants) {
    const names = item.variants.map((variant) => variant.name)
    await env.DB.batch([
      env.DB.prepare(`DELETE FROM item_variants WHERE item_id = ?${names.length ? ` AND name NOT IN (${names.map(() => '?').join(',')})` : ''}`).bind(saved, ...names),
      ...item.variants.map((variant, sort) =>
        env.DB.prepare('INSERT INTO item_variants (item_id, name, price, compare_price, stock, sort) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (item_id, name) DO UPDATE SET price = excluded.price, compare_price = excluded.compare_price, stock = excluded.stock, sort = excluded.sort').bind(saved, variant.name, variant.price ?? '', variant.comparePrice ?? '', variant.stock ?? null, sort),
      ),
    ])
  }
  return saved
}

async function mediaPage(env: Env, site: SiteRow, desk: Desk, notice?: { error?: string; saved?: string }) {
  const t = officeText(site)
  const { results } = await env.DB.prepare("SELECT id, name, size, type FROM media WHERE site_id = ? AND type != 'video/part' ORDER BY id DESC LIMIT 200").bind(site.id).all<{ id: number; name: string; size: number; type: string }>()
  const rows = results
    .map((image) => `<figure class="cms-media">${image.type.startsWith('video/') ? `<video controls preload="metadata" src="/media/${image.id}" style="max-width:100%"></video>` : `<img alt="${escapeHtml(image.name)}" loading="lazy" src="/media/${image.id}">`}<figcaption><code>/media/${image.id}</code><br>${escapeHtml(image.name)}</figcaption><form action="${escapeHtml(desk.base)}/media/${image.id}/delete" method="post"><button class="button button--small" type="submit">${t.delete}</button></form></figure>`)
    .join('')
  return office(
    site,
    desk,
    t.nav.images,
    `<form action="${escapeHtml(desk.base)}/media" class="contact-form" enctype="multipart/form-data" method="post"><label>${t.uploadImage}<input accept="image/png,image/jpeg,image/webp,image/gif" name="file" required type="file"></label><button class="button" type="submit">${t.upload}</button></form><div class="cms-gallery">${rows || `<p>${t.noImages}</p>`}</div>`,
    notice,
  )
}

async function customersPage(env: Env, url: URL, site: SiteRow, desk: Desk, notice?: { error?: string; saved?: string }, resetLink?: string) {
  const settings = JSON.parse(site.settings) as Settings
  const t = officeText(site)
  const { results } = await env.DB.prepare('SELECT id, email, name, role, permissions, test, created_at FROM customers WHERE site_id = ? ORDER BY id DESC LIMIT 500').bind(site.id).all<{ created_at: string; email: string; id: number; name: string; permissions: string; role: string; test: number }>()
  const base = escapeHtml(desk.base)
  // Staff only look. Making links, changing roles and deleting accounts stay with the owner.
  const actions = (customer: (typeof results)[number]) =>
    desk.staff
      ? ''
      : customer.id === site.owner_customer_id
        ? ''
      : `<form action="${base}/customers/${customer.id}/reset" method="post"><button class="button button--small" type="submit">${t.makeResetLink}</button></form><form action="${base}/customers/${customer.id}/role" method="post"><button class="button button--small" name="role" type="submit" value="${customer.role === 'staff' ? 'member' : 'staff'}">${customer.role === 'staff' ? t.removeStaff : t.makeStaff}</button></form>${
          customer.role === 'staff'
            ? `<form action="${base}/customers/${customer.id}/access" class="contact-form" method="post"><fieldset class="cms-block"><legend>${t.staffAccess}</legend>${staffAreas.map((area) => `<label class="check"><input name="area" type="checkbox" value="${area}"${customer.permissions.split(',').includes(area) ? ' checked' : ''}> ${t.staffArea[area]}</label>`).join('')}<button class="button button--small" type="submit">${t.saveAccess}</button></fieldset></form>`
            : ''
        }<form action="${base}/customers/${customer.id}/delete" class="cms-danger contact-form" method="post"><label class="check"><input name="confirm" required type="checkbox"> ${t.confirmDeleteAccount}</label><button class="button button--small" type="submit">${t.deleteAccount}</button></form>`
  const rows = results
    .map((customer) => `<article class="card account__record"><h3>${escapeHtml(customer.name)}${customer.role === 'staff' ? t.staffTag : ''}${customer.test ? testBadge(t) : ''}</h3><p>${escapeHtml(customer.email)}<br><small>${t.joined(escapeHtml(customer.created_at.slice(0, 10)))}</small></p>${actions(customer)}</article>`)
    .join('')
  const help = desk.staff ? '' : `${settings.accounts ? `<p>${t.staffHelp(escapeHtml(`${url.origin}/staff`))}</p>` : `<p role="alert">${t.accountsOff}</p>`}${settings.accounts && canSendEmail(env, settings) ? `<p>${t.resetEmailHelp}</p>` : ''}`
  return office(site, desk, t.nav.customers, `${help}${resetLink ? `<p role="status">${t.resetLinkHelp}<br><code style="overflow-wrap:anywhere">${escapeHtml(`${url.origin}${resetLink}`)}</code></p>` : ''}${rows || `<p>${t.noCustomers}</p>`}`, notice)
}

const settingsForm = (site: SiteRow, desk: Desk, host: string, notice?: { error?: string; saved?: string }, draft?: Partial<Settings>) => {
  const settings = { ...(JSON.parse(site.settings) as Settings), ...draft }
  const t = officeText(site)
  const text = (key: keyof Settings, label: string, kind = 'text') => `<label>${label}<input name="${key}" type="${kind}" value="${escapeHtml(settings[key])}"></label>`
  return office(
    site,
    desk,
    t.nav.settings,
    `<form action="${escapeHtml(desk.base)}/settings" class="contact-form cms-form" method="post">
${text('name', t.siteName)}${text('tagline', t.tagline)}${text('language', t.siteLanguage)}
<label>${t.siteLanguages}<input name="languages" pattern="[a-z, -]*" value="${escapeHtml((settings.languages ?? []).join(', '))}"></label>
${extraLanguages(settings).map((code) => `<p><a href="${escapeHtml(desk.base)}/settings?lang=${code}">${escapeHtml(t.translateSite(languageName(code, t.lang)))}</a> · ${escapeHtml(t.leftToTranslate(siteMissing(settings, code).length))}</p>`).join('')}
${text('timeZone', t.timeZone)}
<label>${t.officeLanguage}<select name="officeLanguage">${[['en', 'English'], ['de', 'Deutsch'], ['th', 'ภาษาไทย'], ['auto', t.officeLanguageSame]].map(([value, name]) => `<option value="${value}"${value === (settings.officeLanguage || 'en') ? ' selected' : ''}>${name}</option>`).join('')}</select></label>
<label>${t.style}<select name="style">${siteStyles.map((style) => `<option${style === settings.style ? ' selected' : ''}>${style}</option>`).join('')}</select></label>
${(['headingFont', 'bodyFont'] as const).map((key) => `<label>${key === 'headingFont' ? 'Heading font' : 'Body font'}<select name="${key}"><option value="">From the style</option>${siteFontNames.map((font) => `<option${font === settings[key] ? ' selected' : ''}>${font}</option>`).join('')}</select></label>`).join('\n')}
${text('accent', t.accent, 'color').replace('value=""', 'value="#1f4d3a"')}${text('background', t.background, 'color').replace('value=""', 'value="#fbfaf6"')}${text('text', t.textColour, 'color').replace('value=""', 'value="#16201b"')}
<label class="check"><input name="accounts" type="checkbox"${settings.accounts ? ' checked' : ''}> ${t.accounts}</label>
<label class="check"><input name="statistics" type="checkbox"${settings.statistics === false ? '' : ' checked'}> ${t.stats.setting}</label>
<fieldset class="cms-block"><legend>${t.shop}</legend>
<label class="check"><input name="cart" type="checkbox"${settings.cart ? ' checked' : ''}> ${t.cart}</label>
<label class="check"><input name="cartMembersOnly" type="checkbox"${settings.cartMembersOnly ? ' checked' : ''}> ${t.cartMembersOnly}</label>
<label class="check"><input name="payTransfer" type="checkbox"${settings.payTransfer ? ' checked' : ''}> ${t.payTransfer}</label>
<label>${t.transferDetails}<textarea maxlength="1000" name="transferDetails" rows="3">${escapeHtml(settings.transferDetails)}</textarea></label>
<label class="check"><input name="payCod" type="checkbox"${settings.payCod ? ' checked' : ''}> ${t.payCod}</label>
<label class="check"><input name="payPromptPay" type="checkbox"${settings.payPromptPay ? ' checked' : ''}> ${t.payPromptPay}</label>
<label>${t.promptPayId}<input autocomplete="off" inputmode="numeric" maxlength="40" name="promptPayId" value="${escapeHtml(settings.promptPayId)}"></label>
<label>${t.promptPayName}<input maxlength="80" name="promptPayName" value="${escapeHtml(settings.promptPayName)}"></label>
<p>${t.promptPayHelp}</p>
<label>${t.shippingFee}<input min="0" name="shippingFee" step="any" type="number" value="${escapeHtml(settings.shippingFee)}"></label>
<label>${t.freeShippingOver}<input min="0" name="freeShippingOver" step="any" type="number" value="${escapeHtml(settings.freeShippingOver)}"></label>
<label>${t.currency}<input maxlength="3" name="currency" value="${escapeHtml(settings.currency)}"></label>
<label class="check"><input name="payCard" type="checkbox"${settings.payCard ? ' checked' : ''}> ${t.payCard}</label>
<p>${t.stripeHelp}</p>
${secretsHelp(host, ['STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET'], t)}
</fieldset>
<label>${t.menu}<textarea name="nav" rows="5">${escapeHtml((settings.nav ?? []).map((item) => `${item.label} | ${item.href}`).join('\n'))}</textarea></label>
${text('headerButtonLabel', t.headerButtonLabel)}${text('headerButtonHref', t.headerButtonHref)}
<label>${t.footerText}<textarea name="footerText" rows="3">${escapeHtml(settings.footerText)}</textarea></label>
${text('email', t.email, 'email')}${text('phone', t.phone)}<label>${t.address}<textarea name="address" rows="2">${escapeHtml(settings.address)}</textarea></label>
<fieldset class="cms-block"><legend>${t.emailHeading}</legend>
<p>${t.emailHelp}</p>
<p role="note">${t.secrets.emailFirst.replace(t.nav.connect, `<a href="${escapeHtml(desk.base)}/connect">${t.nav.connect}</a>`)}</p>
${secretsHelp(host, ['RESEND_API_KEY'], t)}
${text('emailFrom', t.emailFrom, 'email')}${text('notifyEmail', t.notifyEmail, 'email')}
</fieldset>
<label>${t.customCss}<textarea name="customCss" rows="6">${escapeHtml(settings.customCss)}</textarea></label>
<button class="button" type="submit">${t.saveSettings}</button></form>`,
    notice,
  )
}

async function saveSettings(request: Request, env: Env, url: URL, site: SiteRow, desk: Desk) {
  const form = await request.formData()
  const draft: Record<string, unknown> = {
    allowedOrigins: (JSON.parse(site.settings) as Settings).allowedOrigins,
    githubRepo: (JSON.parse(site.settings) as Settings).githubRepo,
    // Set on the News page, so this form keeps them as they are.
    newsDailyLimit: (JSON.parse(site.settings) as Settings).newsDailyLimit,
    newsletter: (JSON.parse(site.settings) as Settings).newsletter,
    accounts: form.get('accounts') === 'on',
    cart: form.get('cart') === 'on',
    cartMembersOnly: form.get('cartMembersOnly') === 'on',
    payCard: form.get('payCard') === 'on',
    payCod: form.get('payCod') === 'on',
    payPromptPay: form.get('payPromptPay') === 'on',
    payTransfer: form.get('payTransfer') === 'on',
    statistics: form.get('statistics') === 'on',
  }
  const fee = String(form.get('shippingFee') ?? '').trim()
  if (fee) draft.shippingFee = Number(fee)
  const freeOver = String(form.get('freeShippingOver') ?? '').trim()
  if (freeOver) draft.freeShippingOver = Number(freeOver)
  for (const key of ['name', 'tagline', 'language', 'officeLanguage', 'timeZone', 'style', 'headingFont', 'bodyFont', 'accent', 'background', 'text', 'headerButtonLabel', 'headerButtonHref', 'footerText', 'email', 'emailFrom', 'notifyEmail', 'phone', 'address', 'customCss', 'transferDetails', 'currency', 'promptPayId', 'promptPayName']) {
    const value = String(form.get(key) ?? '').trim()
    if (value) draft[key] = value
  }
  const languages = [...new Set(String(form.get('languages') ?? '').split(/[\s,]+/).map((code) => code.trim().toLowerCase()).filter(Boolean))]
  if (languages.length) draft.languages = languages
  draft.nav = String(form.get('nav') ?? '')
    .split('\n')
    .map((line) => line.split('|').map((part) => part.trim()))
    .filter(([label, href]) => label && href)
    .map(([label, href]) => ({ href, label }))
  const t = officeText(site)
  // A wrong digit would send customers' money nowhere, so say exactly what is wrong, in the owner's language.
  if (draft.promptPayId && !validPromptPayId(draft.promptPayId)) return settingsForm(site, desk, url.host, { error: t.promptPayIdBad }, draft as Partial<Settings>)
  const parsed = z.object(settingsShape).safeParse(draft)
  if (!parsed.success || !draft.name) return settingsForm(site, desk, url.host, { error: parsed.success ? t.needName : t.notSaved(firstProblem(parsed.error)) }, draft as Partial<Settings>)
  // Translations of the menu and footer have their own page, so this form keeps them. The main language is the first of the languages.
  const next = { ...parsed.data, translations: (JSON.parse(site.settings) as Settings).translations } as Settings
  if (extraLanguages(next).length) next.language = mainLanguage(next)
  await env.DB.prepare("UPDATE sites SET settings = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?").bind(JSON.stringify(next), site.id).run()
  // Scheduled automations run on the site's clock, so a new time zone moves their next runs.
  if (zoneOf(parsed.data) !== zoneOf(JSON.parse(site.settings) as Settings)) await reschedule(env, site.id)
  return see(url, `${desk.base}/settings?saved=1`)
}

/** Staff are recognised by their login cookie, so a change must come from a page of this site. SameSite=Lax already stops most cross-site posts. This also stops the rest. */
const fromThisSite = (request: Request, url: URL) => {
  const origin = request.headers.get('origin')
  if (origin && origin !== 'null') return origin === url.origin
  return request.headers.get('sec-fetch-site') === 'same-origin'
}

/** Lets a logged-in staff member into /staff, or says why not. Visitors are sent to log in, and other customers find nothing here. */
export async function staffEntry(request: Request, env: Env, url: URL, working: SiteRow): Promise<Desk | Response> {
  const site = liveSite(working)
  if (!(JSON.parse(site.settings) as Settings).accounts) return notFound()
  const customer = await getCustomer(request, env, site.id)
  if (!customer) return request.method === 'POST' ? notFound() : see(url, '/login?next=/staff')
  if (customer.role !== 'staff') return notFound()
  const desk = staffDesk({ ...customer, permissions: await staffPermissions(env, customer.id) })
  const t = officeText(working)
  if (request.method === 'POST' && !fromThisSite(request, url)) return office(working, desk, t.staffRefusedTitle, `<p>${t.staffOtherSite}</p>`, undefined, 403)
  return desk
}

/** Whether a staff member may open this address of the back office. Anything not named here is for the owner alone. */
export function staffMay(staff: StaffMember, post: boolean, area?: string, id?: string, action?: string, extra?: string) {
  const has = (need: StaffArea) => staff.permissions.includes(need)
  if (!area || area === 'dashboard') return !post
  if (area === 'theme' || area === 'messages') return area === 'theme' ? !post : has('messages') && !post
  if (area === 'orders') return has('orders')
  if (area === 'items' || area === 'media') return has('products')
  if (area === 'pages' || area === 'page' || area === 'preview' || area === 'editor') return has('pages')
  if (area === 'publish') return has('publish')
  if (area === 'entry') return has('messages')
  if (area === 'customers') return has('customers') && !post
  if (area === 'stats') return has('stats') && !post
  // Approvers are named by the flow, not by an area. The page and every decision check the person themselves.
  if (area === 'approvals') return true
  // Drafts and their preview only. Testing, sending, the people and their addresses stay with the owner.
  if (area === 'news') return has('news') && (post ? id === 'campaign' && !extra && (!action || /^\d{1,12}$/.test(action)) : !id || (id === 'campaign' && /^\d{1,12}$/.test(action ?? '') && (!extra || extra === 'preview')))
  // Records only. Creating or deleting a table stays with the owner, and so does changing its fields, which the data area checks itself.
  if (area === 'data') return has('data') && !(post && (!id || (action === 'delete' && !extra)))
  return false
}

/** The site as plain files, to open or host anywhere. */
async function downloadSite(env: Env, url: URL, site: SiteRow, desk: Desk) {
  const made = await staticZip(env, site, url.origin, desk.draft)
  if ('error' in made) return Response.json({ error: made.error }, { headers: { 'Cache-Control': 'no-store' }, status: 400 })
  return new Response(made.bytes, { headers: { 'Cache-Control': 'no-store', 'Content-Disposition': `attachment; filename="${made.name}"`, 'Content-Type': 'application/zip', 'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff' } })
}

/** One page as code to paste into a Shopify page, or with ?all=1 every page (hidden ones marked hidden). */
async function shopifyPage(env: Env, url: URL, site: SiteRow) {
  const slug = url.searchParams.get('page') ?? 'home'
  const made = url.searchParams.get('all') === '1' ? await shopifyPages(env, site, url.origin) : /^[\w-]{1,120}$/.test(slug) ? await shopifyCode(env, site, url.origin, slug) : { error: 'empty' as const }
  if ('error' in made) return Response.json({ error: made.error }, { headers: { 'Cache-Control': 'no-store' }, status: 400 })
  return Response.json(made, { headers: { 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' } })
}

/** The back office, for the owner through their secret link, or for staff through /staff with the areas the owner gave them. */
export async function handleOffice(request: Request, env: Env, url: URL, site: SiteRow, desk: Desk, parts: string[]) {
  const post = request.method === 'POST'
  if (!post && request.method !== 'GET' && request.method !== 'HEAD') return new Response('Method not allowed', { status: 405 })
  const t = officeText(site)
  if (Number(request.headers.get('content-length') || 0) > maxOfficeBytes) return new Response(t.tooLarge, { status: 413 })
  const saved = url.searchParams.has('saved') ? { saved: t.saved } : undefined
  const [area, id, action, extra] = parts
  const owner = desk.base
  // Checked here, before any page or change, so hiding a menu entry is never the only thing in the way.
  if (desk.staff && !staffMay(desk.staff, post, area, id, action, extra)) return office(site, desk, t.staffRefusedTitle, `<p>${t.staffRefused}</p>`, undefined, 403)
  // Capability URLs are unguessable. A signed-in owner instead needs the same
  // browser origin for every write, so another site cannot submit their forms.
  if (desk.accountOwner && !desk.code && post && !fromThisSite(request, url)) return office(site, desk, t.staffRefusedTitle, `<p>${t.staffOtherSite}</p>`, undefined, 403)

  // The front door is the drag-and-drop editor, like the site builders owners know. Staff without pages see the dashboard.
  if (!area) return post ? notFound() : !desk.staff || allows(desk, 'pages') ? editorPage(env, site, desk, 'home') : overview(env, url, site, desk)
  if (area === 'dashboard' && !id) return post ? notFound() : overview(env, url, site, desk)
  if (area === 'theme' && !post && (id === 'light' || id === 'dark' || id === 'auto') && !action) {
    const back = url.searchParams.get('back') ?? ''
    const to = back.startsWith(`${owner}/`) && !back.includes('//') ? back : `${owner}/dashboard`
    return see(url, to, `we_theme=${id}; Path=/; Max-Age=31536000; SameSite=Lax; HttpOnly${url.protocol === 'https:' ? '; Secure' : ''}`)
  }
  if (area === 'download' && !id && desk.accountOwner) return post ? notFound() : downloadSite(env, url, site, desk)
  if (area === 'shopify' && !id && desk.accountOwner) return post ? notFound() : shopifyPage(env, url, site)
  if (area === 'files' && !id && desk.accountOwner) return post ? notFound() : filesPage(env, site, desk, url.searchParams.get('project') ?? '', url.searchParams.has('mix'))
  // A React or Next.js project an AI sent through the MCP (send_code_project), for the owner's browser to build.
  if (area === 'files' && id === 'project' && action && !extra && desk.accountOwner) {
    if (post) return notFound()
    const project = await readCodeProject(env, site.id, action)
    return project ? new Response(JSON.stringify(project), { headers: { ...privateHeaders, 'Cache-Control': 'no-store', 'Content-Type': 'application/json; charset=utf-8' } }) : notFound()
  }
  if (area === 'messages' && !id) return post ? notFound() : office(site, desk, t.messagesHeading, await messageList(env, site, desk))

  const platform = handlePlatform(request, env, url, site, desk, area, id, action, extra, saved)
  if (platform) return platform
  // Automations stay the owner's alone: staffMay refuses the area, and this checks again.
  if (area === 'news') return handleNewsOffice(request, env, url, site, desk, id, action, extra, saved)
  if (area === 'automations' && !extra && !desk.staff) return handleAutomationsOffice(request, env, url, site, desk, id, action, saved)
  if (area === 'approvals') return handleApprovalsOffice(request, env, url, site, desk, id, action, extra, saved)

  if (area === 'entry' && post && /^\d+$/.test(id ?? '') && !action) {
    const form = await request.formData().catch((): null => null)
    const status = form?.get('status')
    if (status === 'delete') {
      if (form?.get('confirm') !== 'on') return see(url, `${owner}/messages`)
      await env.DB.prepare('DELETE FROM entries WHERE id = ? AND site_id = ?').bind(Number(id), site.id).run()
    } else if (typeof status === 'string' && statuses.includes(status)) {
      await env.DB.prepare('UPDATE entries SET status = ? WHERE id = ? AND site_id = ?').bind(status, Number(id), site.id).run()
    }
    return see(url, `${owner}/messages`)
  }

  if (area === 'orders') {
    if (!id) return post ? notFound() : ordersPage(env, site, desk)
    if (!post || action || !/^\d+$/.test(id)) return notFound()
    const status = (await request.formData().catch((): null => null))?.get('status')
    if (typeof status === 'string' && orderStatuses.includes(status)) {
      const result = await setOrderStatus(env, site.id, Number(id), status, { actor: desk.staff ? 'staff' : 'owner', origin: url.origin, staff: desk.staff })
      if (result === 'no-stock') return ordersPage(env, site, desk, t.noStock)
    }
    return see(url, `${owner}/orders`)
  }

  if (area === 'stats') return post || id ? notFound() : statsPage(env, url, site, desk)

  if (area === 'editor') return handleEditor(request, env, site, desk, id, action, extra)
  if (area === 'pages' && !id) return post ? addPage(request, env, url, site, desk) : pagesList(env, site, desk)
  if (area === 'pages' && id && action === 'duplicate' && !extra && post) return duplicatePage(request, env, url, site, desk, id)

  if (area === 'page' && id) {
    // The same page in an extra language, from the tabs at the top of its editor.
    if (!action) {
      const other = await pageInLanguage(request, env, url, site, desk, id, saved)
      if (other) return other
    }
    const page = await env.DB.prepare('SELECT title, description, published, blocks, translations FROM pages WHERE site_id = ? AND slug = ?').bind(site.id, id).first<{ blocks: string; description: string; published: number; title: string; translations: string }>()
    if (!page) return notFound()
    if (action === 'restore' && post && /^\d+$/.test(extra ?? '')) {
      if ((await request.formData()).get('confirm') !== 'on') return pageEditor(env, site, desk, id, { ...page, blocks: JSON.parse(page.blocks) as Block[], published: Boolean(page.published) }, { error: t.restorePageNeedsConfirm })
      if (!(await restorePageRevision(env, site.id, id, Number(extra)))) return notFound()
      return see(url, `${owner}/page/${id}?saved=1`)
    }
    if (action === 'delete' && post && id !== 'home') {
      const form = await request.formData()
      if (form.get('confirm') === 'on') await env.DB.prepare('DELETE FROM pages WHERE site_id = ? AND slug = ?').bind(site.id, id).run()
      return see(url, `${owner}/pages`)
    }
    if (action) return notFound()
    if (post) return savePageFromForm(request, env, url, site, desk, id)
    return pageEditor(env, site, desk, id, { blocks: JSON.parse(page.blocks) as Block[], description: page.description, published: Boolean(page.published), title: page.title, translations: page.translations }, saved)
  }

  if (area === 'items') {
    if (!id) return post ? saveItemFromForm(request, env, url, site, desk) : itemsPage(env, site, desk, saved)
    if (/^\d+$/.test(id) && !action && url.searchParams.has('lang')) return itemInLanguage(request, env, url, site, desk, Number(id), saved)
    if (!/^\d+$/.test(id) || !post) return notFound()
    if (!action) return saveItemFromForm(request, env, url, site, desk, Number(id))
    if (action === 'delete') {
      const form = await request.formData()
      if (form.get('confirm') === 'on') await env.DB.prepare('DELETE FROM items WHERE id = ? AND site_id = ?').bind(Number(id), site.id).run()
      return see(url, `${owner}/items`)
    }
    return notFound()
  }

  if (area === 'media') {
    if (!id) {
      if (!post) return mediaPage(env, site, desk, saved)
      const file = (await request.formData()).get('file')
      if (!(file instanceof File) || !file.size) return mediaPage(env, site, desk, { error: t.chooseImage })
      const stored = await saveImage(env, site.id, file)
      return stored.error ? mediaPage(env, site, desk, { error: stored.error }) : see(url, `${owner}/media?saved=1`)
    }
    if (post && action === 'delete' && /^\d+$/.test(id)) {
      await deleteMedia(env, site.id, Number(id))
      return see(url, `${owner}/media`)
    }
    return notFound()
  }

  if (area === 'customers') {
    if (!id) return post ? notFound() : customersPage(env, url, site, desk, saved)
    // Changing accounts is for the owner alone.
    if (!post || !/^\d+$/.test(id) || !desk.accountOwner) return notFound()
    const customer = await env.DB.prepare('SELECT id, role FROM customers WHERE id = ? AND site_id = ?').bind(Number(id), site.id).first<{ id: number; role: string }>()
    if (!customer) return notFound()
    if (customer.id === site.owner_customer_id) return notFound()
    if (action === 'reset') {
      return customersPage(env, url, site, desk, undefined, await createResetLink(env, customer.id))
    }
    if (action === 'role') {
      const role = (await request.formData()).get('role')
      if (role === 'staff' || role === 'member') await setStaff(env, site.id, customer.id, role)
      return see(url, `${owner}/customers`)
    }
    if (action === 'access' && customer.role === 'staff') {
      await setStaff(env, site.id, customer.id, 'staff', (await request.formData()).getAll('area').map(String))
      return see(url, `${owner}/customers?saved=1`)
    }
    if (action === 'delete') {
      const form = await request.formData()
      // The owner's own sign-in account can't be deleted here, or /admin would have nobody to let in.
      if (form.get('confirm') === 'on') await env.DB.prepare('DELETE FROM customers WHERE id = ? AND id IS NOT (SELECT owner_customer_id FROM sites WHERE id = ?)').bind(customer.id, site.id).run()
      return see(url, `${owner}/customers`)
    }
    return notFound()
  }

  // Everything below is for the owner alone.
  if (!desk.accountOwner) return notFound()

  if (area === 'updates' && !id) {
    const settings = JSON.parse(site.settings) as Settings
    if (post) {
      const repo = String((await request.formData().catch((): null => null))?.get('repo') ?? '').trim()
      if (!repoPattern.test(repo)) return office(site, desk, t.nav.updates, updatesBody(desk.base, settings.githubRepo, await latestRelease(), t), { error: t.badRepo })
      await env.DB.prepare("UPDATE sites SET settings = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?").bind(JSON.stringify({ ...settings, githubRepo: repo }), site.id).run()
      return see(url, `${owner}/updates?saved=1`)
    }
    return office(site, desk, t.nav.updates, updatesBody(desk.base, settings.githubRepo, await latestRelease(), t), saved)
  }

  if (area === 'settings' && !id) {
    const other = await settingsInLanguage(request, env, url, site, desk, saved)
    if (other) return other
    return post ? saveSettings(request, env, url, site, desk) : settingsForm(site, desk, url.host, saved)
  }
  if (area === 'starters' && !id) return handleStarters(request, env, url, site, desk)
  if (area === 'changes') return handleChanges(request, env, url, site, desk, id, action)
  if (area === 'access' && !id) return handleAccessCheck(request, env, url, site, desk)
  // Test mode belongs to the owner. Staff never start it or remove its data.
  if (area === 'test-mode' && post && desk.accountOwner && !desk.staff && !action) {
    if (!id) return startTestMode(env, url)
    if (id === 'end') return endTestMode(env, url).then(() => see(url, `${desk.base}/dashboard#test-mode`))
    if (id === 'clear') {
      const form = await request.formData().catch((): null => null)
      if (form?.get('confirm') === 'on') await clearTestData(env)
      return see(url, `${desk.base}/dashboard?testcleared=1#test-mode`)
    }
  }
  return notFound()
}
