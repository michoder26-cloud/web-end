import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'

import { newToken } from './auth'
import { getSite } from './owner'
import type { Env } from './types'

const reply = (data: unknown) => ({ content: [{ type: 'text' as const, text: typeof data === 'string' ? data : JSON.stringify(data, null, 2) }] })
const refuse = (message: string) => ({ content: [{ type: 'text' as const, text: message }], isError: true })

// D1 keeps a value up to 2 MB; the project is kept as one JSON text.
export const maxProjectChars = 1_800_000
const keptPerSite = 3

const filePath = z
  .string()
  .trim()
  .min(1)
  .max(300)
  .refine((path) => !path.startsWith('/') && !path.split('/').includes('..') && !/^[a-z]:/i.test(path) && !path.includes('\\'), 'Use a path inside the project, such as src/App.tsx.')

// Never needed to build the pages, and some may hold secrets.
const left = (path: string) => /(^|\/)(node_modules|\.git|\.next|dist|build|out)\//.test(path) || /(^|\/)\.env(\.|$)/.test(path) || /(^|\/)(package-lock\.json|pnpm-lock\.yaml|yarn\.lock|bun\.lockb?)$/.test(path)

export type CodeProject = { files: Record<string, string>; photos: Record<string, string> }

/** The project waiting for the owner's link, or null. Only for this site. */
export async function readCodeProject(env: Env, siteId: number, token: string) {
  if (!/^[0-9a-f]{64}$/.test(token)) return null
  const row = await env.DB.prepare('SELECT name, files FROM code_projects WHERE site_id = ? AND token = ?').bind(siteId, token).first<{ files: string; name: string }>()
  return row ? { name: row.name, ...(JSON.parse(row.files) as CodeProject) } : null
}

/** Lets an AI that writes React or Next.js send its project. The owner's browser builds it, as on the drop page. */
export function registerProjectTools(server: McpServer, env: Env, origin: string, code: string) {
  server.registerTool(
    'send_code_project',
    {
      title: 'Send a React or Next.js project',
      description:
        "Sends a website you wrote as a React project (with Vite, React Router or none) or a Next.js project (app or pages folder) to this site. Send the source files as they are, with package.json; leave out node_modules, build folders, lock files and .env files. Photos and fonts go in photos as base64. You get a link for the owner: when they open it, their own browser builds the project (packages come from esm.sh) and turns each route into a page they can change in the free drag editor, with your code still running on the public page. Parts of Next.js that need its server (server actions, API routes, getServerSideProps, reading a database) do not work here; use this site's /api/v1 with fetch instead. If you can, keep pages that show their words without waiting for data. For a plain HTML site, use save_page_code instead.",
      inputSchema: {
        name: z.string().trim().min(1).max(80).describe('A short name for the project, such as "Mango shop"'),
        files: z.record(filePath, z.string().max(1_500_000)).describe('Source files by path, such as {"package.json": "…", "src/App.tsx": "…", "index.html": "…"}'),
        photos: z.record(filePath, z.string().max(1_400_000).regex(/^[A-Za-z0-9+/=\s]*$/, 'Send photos as base64.')).optional().describe('Photos and fonts by path, as base64, such as {"public/hero.jpg": "…"}'),
      },
    },
    async ({ files, name, photos }) => {
      try {
        const site = await getSite(env)
        if (!site) return refuse('The site has not been set up.')
        const kept: CodeProject = { files: {}, photos: {} }
        for (const [path, text] of Object.entries(files)) if (!left(path)) kept.files[path] = text
        for (const [path, data] of Object.entries(photos ?? {})) if (!left(path)) kept.photos[path] = data.replace(/\s+/g, '')
        const json = Object.keys(kept.files).find((path) => /(^|\/)package\.json$/.test(path))
        if (!json) return refuse('Nothing was sent: a React or Next.js project needs its package.json. For a plain HTML site, use save_page_code.')
        try {
          const pack = JSON.parse(kept.files[json]) as { dependencies?: Record<string, string>; devDependencies?: Record<string, string>; peerDependencies?: Record<string, string> }
          if (!{ ...pack.peerDependencies, ...pack.devDependencies, ...pack.dependencies }.react) return refuse('Nothing was sent: package.json does not list react. This way is for React and Next.js projects; use save_page_code for other code.')
        } catch {
          return refuse('Nothing was sent: package.json is not valid JSON.')
        }
        const text = JSON.stringify(kept)
        if (text.length > maxProjectChars) return refuse('Nothing was sent: the project is larger than 1.8 MB. Leave out what the pages do not need, and give large photos by https address instead of in photos.')
        const token = newToken()
        await env.DB.prepare('INSERT INTO code_projects (site_id, token, name, files) VALUES (?, ?, ?, ?)').bind(site.id, token, name, text).run()
        // Only the newest few wait; older links stop working.
        await env.DB.prepare('DELETE FROM code_projects WHERE site_id = ? AND id NOT IN (SELECT id FROM code_projects WHERE site_id = ? ORDER BY id DESC LIMIT ?)').bind(site.id, site.id, keptPerSite).run()
        return reply({
          sent: true,
          files: Object.keys(kept.files).length,
          photos: Object.keys(kept.photos).length,
          leftOut: [...Object.keys(files), ...Object.keys(photos ?? {})].filter(left),
          link: `${origin}/owner/${code}/files?project=${token}`,
          next: 'Give the owner this link and ask them to open it on a computer. Their browser builds the project and makes the pages, which takes up to a minute. Then check the pages with check_site, and use publish_site when the owner wants them live. To change something, send the whole project again; the newest link is the one to open.',
        })
      } catch (error) {
        console.error(error)
        return refuse('That did not work because of a problem on the server. Please try again.')
      }
    },
  )
}
