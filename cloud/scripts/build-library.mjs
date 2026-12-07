// Packs the books in ../library into src/library-data.ts, so the MCP can lend them to any AI.
// Run after adding or changing a book: node scripts/build-library.mjs
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const shelf = join(root, 'library')

const catalogue = [
  {
    id: 'ui-ux-pro-max',
    title: 'UI/UX Pro Max',
    author: 'Next Level Builder',
    licence: 'MIT',
    about: 'A big reference of styles, colour palettes, font pairings, product types, UX guidelines, landing page patterns, motion and charts, with data tables you can search. The book mentions Python scripts; they are not in this library, so use search_library on its data tables instead.',
  },
  { id: 'brand', title: 'Brand', author: 'ClaudeKit (part of UI/UX Pro Max)', licence: 'MIT', about: 'Brand voice, visual identity, messaging, colour and typography specifications, logo use and consistency checks.' },
  { id: 'design-system', title: 'Design System', author: 'ClaudeKit (part of UI/UX Pro Max)', licence: 'MIT', about: 'Design tokens in three layers (primitive, semantic, component), component specs, states and variants, and Tailwind integration.' },
  { id: 'ui-styling', title: 'UI Styling', author: 'ClaudeKit (part of UI/UX Pro Max)', licence: 'Apache-2.0', about: 'Tailwind CSS and shadcn/ui: utilities, responsive layout, theming, accessible components and canvas designs.' },
  { id: 'frontend-design', title: 'Frontend Design', author: 'Anthropic', licence: 'Apache-2.0', about: 'How to give a page an intentional aesthetic direction instead of templated defaults: typography, colour, layout and motion choices.' },
  { id: 'frontend-design-th', title: 'Frontend Design, Thai notes', author: 'tktf.at', licence: 'tktf.at', about: 'A short Thai-language book on UI that does not look generic: questions before designing, colour, type, spacing, components and motion examples.' },
  { id: 'seo', title: 'SEO', author: 'AgriciDaniel', licence: 'MIT', about: 'Being found: technical SEO and speed, structured data, images, local business search and AI search answers. Scripts and outside services the book mentions are not part of this library.' },
  { id: 'motion-gsap', title: 'Motion with GSAP', author: 'GreenSock', licence: 'MIT', about: 'Animation that runs smoothly: core tweens, timelines, scroll-linked effects, reduced motion and performance.' },
  { id: 'writing', title: 'Humanizer', author: 'Siqi Chen', licence: 'MIT', about: 'Making page text sound written by a person: cutting inflated claims, stock AI words and repetitive structure while keeping the facts.' },
  { id: 'security', title: 'Security Audit', author: 'terminal-skills', licence: 'Apache-2.0', about: 'Checking a website and its server code for weak points before it goes live: injection, access control, secrets and dependencies.' },
  { id: 'design-review', title: 'Design Review, Accessibility and UX Writing', author: 'Anthropic', licence: 'Apache-2.0', about: 'Checking your own work: accessibility (WCAG), a structured design critique, and the words on buttons, errors and empty states.' },
  { id: 'web-performance', title: 'Web Performance', author: 'Cloudflare', licence: 'Apache-2.0', about: 'Finding why a page loads or reacts slowly: Core Web Vitals and Lighthouse scores. The browser tools the book mentions are not part of this library.' },
  { id: 'design-engineering', title: 'Design Engineering', author: 'Emil Kowalski', licence: 'MIT', about: 'The small details that make an interface feel good: when to animate, easing, timing and component polish.' },
  { id: 'taste', title: 'Taste', author: 'Leonxlnx', licence: 'MIT', about: 'Company websites that do not look machine made: direction, layout, sections, copy and motion. The ready-made files and scripts it mentions are not part of this library.' },
  { id: 'engineering', title: 'Engineering', author: 'Anthropic', licence: 'Apache-2.0', about: 'Building it properly: system design, architecture decisions, code review, debugging, testing strategy, going live and documentation.' },
  { id: 'marketing', title: 'Marketing', author: 'Anthropic', licence: 'Apache-2.0', about: 'Words that sell honestly: page and blog content, email sequences, campaigns, brand voice checks and a search audit.' },
  { id: 'web-workshop', title: 'Web Workshop', author: 'GitHub (awesome-copilot)', licence: 'MIT', about: 'Practical sheets: rich front-end effects, reviewing a design in the browser, testing a web app, security review and faster SQL. Scripts it mentions are not part of this library.' },
  { id: 'cloudflare-hosting', title: 'Cloudflare Hosting', author: 'Cloudflare', licence: 'Apache-2.0', about: 'For code that runs on Cloudflare: Workers good practice, wrangler, Durable Objects and bot protection. Websites on tktf.at are already hosted and do not need this.' },
  { id: 'impeccable', title: 'Impeccable', author: 'Paul Bakaus', licence: 'Apache-2.0', about: 'The look of a page: shaping a direction, typography, colour, layout, motion, critique and polish. The commands, scripts and phone-app chapters it mentions are not part of this library.' },
]

const walk = (dir) => readdirSync(dir).flatMap((name) => {
  const path = join(dir, name)
  return statSync(path).isDirectory() ? walk(path) : [path]
})

const order = (path) => (path === 'SKILL.md' ? 0 : path === 'LICENSE' ? 2 : 1)
const books = catalogue.map((book) => {
  const dir = join(shelf, book.id)
  const chapters = walk(dir)
    .map((file) => ({ path: relative(dir, file).split('\\').join('/'), text: readFileSync(file, 'utf8').replace(/\r\n/g, '\n') }))
    .sort((a, b) => order(a.path) - order(b.path) || a.path.localeCompare(b.path))
  return { ...book, chapters }
})

const out = `// Generated by scripts/build-library.mjs from the library folder. Do not edit by hand.
export type Book = { id: string; title: string; author: string; licence: string; about: string; chapters: { path: string; text: string }[] }
export const books: Book[] = ${JSON.stringify(books)}
`
writeFileSync(join(root, 'src', 'library-data.ts'), out)
console.log(`${books.length} books, ${books.reduce((n, b) => n + b.chapters.length, 0)} chapters, ${Math.round(out.length / 1024)} KB`)
