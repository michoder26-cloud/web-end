import site from './src/index'
import type { Env } from './src/types'
import { pageStore, type PageStore } from './app/lib/page-store'
// @ts-expect-error Made by `opennextjs-cloudflare build`.
import next from './.open-next/worker.js'
// @ts-expect-error A text file Next.js writes on every build. Kept pages are thrown away when it changes.
import build from './.next/BUILD_ID'

/**
 * The Worker that Cloudflare runs. Everything the site does stays where it was (src/index.ts): the back office,
 * Claude's tools, the shop, the API. Public pages are loaded there too, then handed to the Next.js app, which
 * draws them with React. If React can't answer, the site answers with its own HTML as before.
 */
export default {
  fetch(request: Request, env: Env, context: ExecutionContext) {
    const reactPage = (pageRequest: Request, html: string, page?: { frame?: unknown; sections: unknown[]; tools: unknown }): Promise<Response> =>
      pageStore.run({ frame: page?.frame as PageStore['frame'], html, sections: page?.sections as PageStore['sections'], tools: page?.tools as PageStore['tools'] }, () => next.fetch(pageRequest, env, context))
    return site.fetch(request, { ...env, reactBuild: String(build).trim(), reactPage }, context)
  },
  scheduled: site.scheduled,
} satisfies ExportedHandler<Env>
