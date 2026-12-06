// Turns a code project (React with Vite, or Next.js) into pages, inside the visitor's own browser and inside a cage
// (files-page.ts buildRoom). The project's code never runs on a server. Packages come from esm.sh, as they are.
;(() => {
  const ESBUILD = 'https://cdn.jsdelivr.net/npm/esbuild-wasm@0.25.0'
  const endings = ['', '.tsx', '.ts', '.jsx', '.js', '.mjs', '.json', '/index.tsx', '/index.ts', '/index.jsx', '/index.js']
  const isPicture = (path) => /\.(png|jpe?g|gif|webp|svg|avif|ico|woff2?|ttf|otf|mp4|webm|mp3|pdf)$/i.test(path)
  let starting
  const esbuild = () =>
    (starting ??= import(`${ESBUILD}/esm/browser.min.js`).then(async (module) => {
      await module.initialize({ wasmURL: `${ESBUILD}/esbuild.wasm`, worker: false })
      return module
    }))

  const clean = (path) => {
    const out = []
    for (const part of path.split('/')) {
      if (part === '..') out.pop()
      else if (part && part !== '.') out.push(part)
    }
    return out.join('/')
  }

  // Next.js parts that only make sense with its server: simple stand-ins.
  const nextParts = {
    'next/link': `import React from 'react'; export default React.forwardRef(function Link({ href, prefetch, replace, scroll, shallow, legacyBehavior, passHref, ...rest }, ref) { return React.createElement('a', { href: typeof href === 'string' ? href : href?.pathname ?? '#', ref, ...rest }) })`,
    'next/image': `import React from 'react'; export default function Image({ src, fill, priority, quality, placeholder, blurDataURL, loader, unoptimized, ...rest }) { const url = typeof src === 'string' ? src : src?.src; return React.createElement('img', { src: url, ...rest, style: { ...(fill ? { position: 'absolute', inset: 0, width: '100%', height: '100%' } : {}), ...rest.style } }) }`,
    'next/navigation': `const nothing = () => {}; export const useRouter = () => ({ push: nothing, replace: nothing, back: nothing, refresh: nothing, prefetch: nothing }); export const usePathname = () => location.pathname; export const useSearchParams = () => new URLSearchParams(); export const useParams = () => ({}); export const redirect = nothing; export const notFound = nothing; export const useSelectedLayoutSegment = () => null`,
    'next/head': `export default () => null`,
    'next/script': `export default () => null`,
    'next/dynamic': `import React from 'react'; export default (load) => { const Part = React.lazy(() => Promise.resolve(load()).then((m) => (m.default ? m : { default: m }))); return (props) => React.createElement(React.Suspense, { fallback: null }, React.createElement(Part, props)) }`,
    'next/headers': `export const cookies = () => ({ get: () => undefined, getAll: () => [] }); export const headers = () => new Headers()`,
    'next/font/google': `export default new Proxy({}, {})`,
    'next/font/local': `export default () => ({ className: '', variable: '', style: {} })`,
  }

  const escape = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
  // Next.js names a page in code: export const metadata = { title, description }, or <title> inside next/head.
  const metadataOf = (text) => {
    const out = {}
    if (!text) return out
    // The quoted text after "name:", read character by character.
    const quoted = (name, from) => {
      const at = from.search(new RegExp(`(^|[^\\w$])${name}\\s*:\\s*["'\`]`))
      if (at < 0) return undefined
      let i = from.indexOf(':', at) + 1
      while (/\s/.test(from[i])) i++
      const mark = from[i]
      let said = ''
      for (i++; i < from.length && said.length <= 300; i++) {
        if (from[i] === '\\') said += from[++i] ?? ''
        else if (from[i] === mark) return said
        else said += from[i]
      }
      return undefined
    }
    const block = /export\s+const\s+metadata\b[^=]*=\s*\{([\s\S]{0,4000})/.exec(text)?.[1]
    if (block) {
      const title = /\btitle\s*:\s*\{([\s\S]{0,600}?)\}/.exec(block)
      out.title = title ? quoted('default', title[1]) : quoted('title', block)
      out.description = quoted('description', block)
    }
    out.title ??= /<title>([^<{}]{1,300})<\/title>/.exec(text)?.[1]
    for (const key of ['title', 'description']) if (out[key]?.includes('${')) delete out[key]
    return out
  }

  async function build({ files, names }) {
    const has = (path) => Object.prototype.hasOwnProperty.call(files, path)
    const anyFile = (path) => has(path) || names.includes(path)
    const pack = JSON.parse(files['package.json'])
    const packages = { ...pack.peerDependencies, ...pack.devDependencies, ...pack.dependencies }
    const next = Boolean(packages.next)
    if (!packages.react) return { error: 'kind' }
    const version = (name) => {
      const wanted = String(packages[name] ?? '').replace(/^[\^~>=\s]+/, '')
      return /^\d[\w.-]*$/.test(wanted) ? `@${wanted}` : ''
    }
    const react = version('react') || '@18.3.1'
    const reactDom = version('react-dom') || react
    const imports = {
      react: `https://esm.sh/react${react}`,
      'react/jsx-runtime': `https://esm.sh/react${react}/jsx-runtime`,
      'react/jsx-dev-runtime': `https://esm.sh/react${react}/jsx-dev-runtime`,
      'react-dom': `https://esm.sh/react-dom${reactDom}?external=react`,
      'react-dom/client': `https://esm.sh/react-dom${reactDom}/client?external=react`,
    }
    const find = (path) => endings.map((end) => `${path}${end}`).find((one) => anyFile(one))
    const aliases = []
    for (const name of ['tsconfig.json', 'tsconfig.app.json', 'jsconfig.json']) {
      if (!has(name)) continue
      for (const [, from, to] of files[name].matchAll(/"([^"*]+)\*"\s*:\s*\[\s*"\.?\/?([^"*]*)\*"/g)) aliases.push([from, to])
    }
    aliases.push(['@/', 'src/'], ['@/', ''], ['~/', 'src/'], ['~/', ''])
    const styles = []
    let missing = 0

    const project = {
      name: 'project',
      setup(made) {
        made.onResolve({ filter: /.*/ }, (args) => {
          if (args.kind === 'entry-point') return { namespace: 'mine', path: args.path }
          if (/^(https?:|data:|\/\/)/.test(args.path)) return { external: true, path: args.path }
          if (nextParts[args.path]) return { namespace: 'next', path: args.path }
          if (/^react-router(-dom)?$/.test(args.path) && args.namespace !== 'router') return { namespace: 'router', path: args.path }
          const asked = args.path.replace(/\?.*$/, '')
          const from = args.importer.split('/').slice(0, -1).join('/')
          let path
          if (asked.startsWith('.')) path = find(clean(`${from}/${asked}`))
          else if (asked.startsWith('/')) path = find(clean(asked)) ?? find(clean(`public${asked}`))
          else {
            for (const [start, to] of aliases) {
              if (!asked.startsWith(start)) continue
              path = find(clean(`${to}${asked.slice(start.length)}`))
              if (path) break
            }
          }
          if (path) return { namespace: 'mine', path }
          if (/^[./]/.test(asked) || asked.startsWith('@/') || asked.startsWith('~/')) {
            missing++
            return { namespace: 'nothing', path: asked }
          }
          if (/\.css$/.test(asked)) {
            styles.push(`@import url("https://esm.sh/${asked.replace(/^((?:@[^/]+\/)?[^/]+)/, (name) => `${name}${version(name)}`)}");`)
            return { namespace: 'nothing', path: asked }
          }
          if (/^(node:|fs$|path$|crypto$|stream$|util$|os$|server-only$|client-only$)/.test(asked)) return { namespace: 'nothing', path: asked }
          const name = /^(?:@[^/]+\/)?[^/]+/.exec(asked)[0]
          imports[asked] ??= `https://esm.sh/${name}${version(name)}${asked.slice(name.length)}?external=react,react-dom`
          return { external: true, path: asked }
        })
        made.onLoad({ filter: /.*/, namespace: 'next' }, (args) => {
          // Every font of next/font/google is a function with the font's name.
          if (args.path !== 'next/font/google') return { contents: nextParts[args.path], loader: 'js' }
          const fonts = new Set()
          for (const text of Object.values(files)) for (const [, list] of text.matchAll(/import\s*\{([^}]*)\}\s*from\s*["']next\/font\/google["']/g)) for (const one of list.split(',')) fonts.add(one.trim().split(/\s+as\s+/)[0])
          for (const font of fonts) if (font) styles.push(`@import url("https://fonts.googleapis.com/css2?family=${font.replaceAll('_', '+')}:wght@300..800&display=swap");`)
          return { contents: [...fonts].filter((font) => /^\w+$/.test(font)).map((font) => `export const ${font} = () => ({ className: '', variable: '', style: { fontFamily: ${JSON.stringify(font.replaceAll('_', ' '))} } })`).join('\n') || 'export {}', loader: 'js' }
        })
        // A page is drawn in a frame whose own address is not the page's, so the router starts at the page's route instead.
        made.onLoad({ filter: /.*/, namespace: 'router' }, (args) => {
          const url = JSON.stringify(`https://esm.sh/${args.path}${version(args.path)}?external=react,react-dom`)
          return {
            contents: `import React from 'react'; import * as real from ${url}; export * from ${url}
const start = () => [window.__weRoute || location.pathname]
export function BrowserRouter({ basename, children, future }) { return real.MemoryRouter ? React.createElement(real.MemoryRouter, { basename, future, initialEntries: start() }, children) : React.createElement(real.BrowserRouter, { basename, future }, children) }
export function createBrowserRouter(routes, opts) { return real.createMemoryRouter ? real.createMemoryRouter(routes, { ...opts, initialEntries: start() }) : real.createBrowserRouter(routes, opts) }`,
            loader: 'js',
          }
        })
        made.onLoad({ filter: /.*/, namespace: 'nothing' },() => ({ contents: 'module.exports = new Proxy(function () {}, { get: (t, k) => (k === "__esModule" ? false : () => null) })', loader: 'js' }))
        made.onLoad({ filter: /.*/, namespace: 'mine' }, (args) => {
          if (isPicture(args.path)) {
            const url = JSON.stringify(`/${args.path}`)
            return { contents: next ? `export default { src: ${url}, width: 800, height: 600 }` : `export default ${url}`, loader: 'js' }
          }
          let text = files[args.path] ?? ''
          if (/\.module\.css$/.test(args.path)) return { contents: text, loader: 'local-css' }
          if (/\.s[ac]ss$|\.less$/.test(args.path)) return { contents: '', loader: 'js' }
          if (/\.css$/.test(args.path)) {
            styles.push(text)
            return { contents: '', loader: 'js' }
          }
          // A layout of Next.js writes <html> and <body>; here they are plain boxes inside the page.
          if (next && /(^|\/)app\/layout\.[jt]sx?$/.test(args.path)) text = text.replace(/<(\/?)(html|body)\b/g, '<$1div')
          return { contents: text, loader: { tsx: 'tsx', ts: 'ts', jsx: 'jsx', mjs: 'js', json: 'json' }[args.path.split('.').pop()] ?? 'jsx' }
        })
      },
    }

    // What to start from, and which pages there are.
    const entries = []
    let shell = ''
    if (next) {
      const pages = Object.keys(files).filter((path) => /^(src\/)?(app\/(.*\/)?page|pages\/(?!_|api\/).*)\.[jt]sx$/.test(path) && !path.includes('['))
      for (const path of pages) {
        const route = path.startsWith('src/pages/') || path.startsWith('pages/') ? path.replace(/^(src\/)?pages\//, '').replace(/\.[jt]sx$/, '').replace(/(^|\/)index$/, '') : path.replace(/^(src\/)?app\//, '').replace(/(^|\/)page\.[jt]sx$/, '').split('/').filter((part) => !/^\(.*\)$/.test(part)).join('/')
        const layout = find(`${path.startsWith('src/') ? 'src/' : ''}app/layout`)
        files[`__we_${entries.length}.tsx`] = `import React from 'react'; import { createRoot } from 'react-dom/client'; import Page from './${path}'; ${layout ? `import Layout from './${layout}';` : 'const Layout = ({ children }) => children;'}
const inner = Page.constructor.name === 'AsyncFunction' ? await Page({ params: {}, searchParams: {} }) : React.createElement(Page, {})
const outer = Layout.constructor.name === 'AsyncFunction' ? await Layout({ children: inner }) : React.createElement(Layout, null, inner)
createRoot(document.getElementById('root')).render(outer)`
        // The page's own title and description win over the layout's, as in Next.js.
        const said = [files[path], layout && files[layout]].map(metadataOf)
        entries.push({ entry: `__we_${entries.length}.tsx`, route: `/${route}`, title: said[0].title ?? said[1].title, description: said[0].description ?? said[1].description })
      }
      shell = '<!doctype html><html><head><meta charset="utf-8"><title>Website</title></head><body><div id="root"></div></body></html>'
    } else {
      shell = files['index.html'] ?? '<!doctype html><html><head><meta charset="utf-8"></head><body><div id="root"></div></body></html>'
      const main = /<script\b[^>]*\bsrc="\/?([^"]+\.[jt]sx?)"[^>]*>\s*<\/script>/.exec(shell)
      const entry = (main && find(clean(main[1]))) ?? ['src/main', 'src/index', 'main', 'index', 'src/App'].map(find).find(Boolean)
      if (!entry) return { error: 'kind' }
      shell = shell.replace(/<script\b[^>]*\bsrc="\/?[^"]+\.[jt]sx?"[^>]*>\s*<\/script>/g, '')
      const routes = new Set(['/'])
      for (const [path, text] of Object.entries(files)) {
        if (!/\.[jt]sx?$/.test(path)) continue
        for (const [, route] of text.matchAll(/<Route\b[^>]*?\bpath=\{?["']([^"':*]*)["']/g)) routes.add(`/${route.replace(/^\/|\/$/g, '')}`)
        if (/createBrowserRouter|useRoutes/.test(text)) for (const [, route] of text.matchAll(/\bpath:\s*["'](\/[^"':*]*)["']/g)) routes.add(route)
      }
      for (const route of [...routes].slice(0, 15)) entries.push({ entry, route })
    }
    if (!entries.length) return { error: 'kind' }

    const compiler = await esbuild()
    const options = { bundle: true, format: 'esm', jsx: 'automatic', logLevel: 'silent', plugins: [project], target: 'esnext', write: false }
    const env = 'var __weEnv=new Proxy({MODE:"production",PROD:true,DEV:false,SSR:false,BASE_URL:"/",NODE_ENV:"production"},{get:function(t,k){return k in t?t[k]:typeof k==="symbol"?undefined:/URL|HOST|DOMAIN/i.test(k)?"https://example.com":"x"}});'
    const bundles = new Map()
    for (const { entry } of entries) {
      if (bundles.has(entry)) continue
      const made = await compiler.build({ ...options, banner: { js: env }, define: { 'import.meta.env': '__weEnv', 'process.env': '__weEnv' }, entryPoints: [entry], outdir: 'out' })
      bundles.set(entry, { css: made.outputFiles.filter((file) => file.path.endsWith('.css')).map((file) => file.text).join('\n'), js: made.outputFiles.find((file) => file.path.endsWith('.js'))?.text ?? '' })
    }

    // Tailwind writes its rules while the page is drawn.
    const css = styles.join('\n')
    const four = /@import\s+["']tailwindcss["']|@theme\b/.test(css)
    const three = !four && /@tailwind\b/.test(css)
    let head = ''
    if (four) head = '<script src="https://cdn.jsdelivr.net/npm/@tailwindcss/browser@4.1.13"></script>'
    if (three) {
      let config = ''
      const path = ['tailwind.config.ts', 'tailwind.config.js', 'tailwind.config.mjs', 'tailwind.config.cjs'].find(has)
      if (path) {
        const bare = { name: 'bare', setup(made) { made.onResolve({ filter: /.*/ }, (args) => (args.kind === 'entry-point' ? { namespace: 'mine', path: args.path } : { namespace: 'nothing', path: args.path })); made.onLoad({ filter: /.*/, namespace: 'nothing' }, () => ({ contents: 'module.exports = new Proxy(function () {}, { get: () => ({}) })', loader: 'js' })); made.onLoad({ filter: /.*/, namespace: 'mine' }, (args) => ({ contents: files[args.path], loader: 'ts' })) } }
        try {
          const made = await compiler.build({ bundle: true, entryPoints: [path], format: 'iife', globalName: '__weTw', logLevel: 'silent', outdir: 'out', plugins: [bare], write: false })
          config = `${made.outputFiles[0].text};try{var __c=__weTw.default||__weTw;tailwind.config={theme:__c.theme||{},darkMode:__c.darkMode||'media',prefix:__c.prefix||''}}catch(e){}`
        } catch {}
      }
      head = `<script src="https://cdn.tailwindcss.com/3.4.17"></script><script>${config.replace(/<\/script/gi, '<\\/script')}</script>`
    }
    const order = (text) => [...(text.match(/@import\s+(?:url\([^)]*\)|["'][^"']*["'])[^;]*;/g) ?? []), text.replace(/@import\s+(?:url\([^)]*\)|["'][^"']*["'])[^;]*;/g, '')].join('\n')
    const sheets = order(css.replace(/@import\s+["']tw-animate-css["'];?/g, '').replace(/@plugin\s+[^;]+;/g, ''))
    const outside = sheets.match(/@import\s+url\("https:\/\/(?:fonts\.googleapis\.com|esm\.sh)[^;]*;/g) ?? []
    const links = outside.map((one) => /"([^"]+)"/.exec(one)?.[1]).filter(Boolean).map((href) => `<link rel="stylesheet" href="${href.replaceAll('&', '&amp;')}">`).join('')
    const inside = outside.reduce((text, one) => text.replace(one, ''), sheets)
    return {
      missing,
      pages: entries.map(({ entry, route }) => {
        const { css: own, js } = bundles.get(entry)
        const top = `<script type="importmap">${JSON.stringify({ imports })}</script>${links}${head}<style${four || three ? ' type="text/tailwindcss"' : ''}>${inside.replaceAll('</', '<\\/')}</style>${own ? `<style>${own.replaceAll('</', '<\\/')}</style>` : ''}`
        const own2 = entries.find((one) => one.entry === entry && one.route === route) ?? {}
        let page = shell
        if (own2.title) page = page.replace(/<title>[\s\S]*?<\/title>/i, () => `<title>${escape(own2.title)}</title>`)
        if (own2.description && !/<meta\s+name=["']description["']/i.test(page)) page = page.replace(/<\/title>/i, () => `</title><meta name="description" content="${escape(own2.description)}">`)
        const html = page.replace(/<\/head>/i, () => `${top}</head>`).replace(/<\/body>/i, () => `<script type="module">${js.replace(/<\/script/gi, '<\\/script')}</script></body>`)
        return { html, route }
      }),
    }
  }

  addEventListener('message', async (event) => {
    if (event.source !== parent || event.data?.type !== 'we-build') return
    let answer
    try {
      answer = await build(event.data)
    } catch (error) {
      answer = { error: 'build', text: String(error?.errors?.[0]?.text ?? error?.message ?? error).slice(0, 300) }
    }
    parent.postMessage({ type: 'we-built', ...answer }, '*')
  })
  parent.postMessage({ type: 'we-build-ready' }, '*')
})()
