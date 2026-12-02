import { sessionDatabase } from './data-client'
import { siteStub, type DataSession } from './site-data'

type Stub = ReturnType<typeof siteStub>
const databaseOf = (stub: Stub) => sessionDatabase(() => stub.open() as unknown as Promise<Rpc.Stub<DataSession>>)

/**
 * Puts a draft's pages, photos and name into a new hosted site. One row travels at a time, so a big site fits in memory.
 * A site that has pages is left as it is: the hosting may ask again after a failed start.
 */
export async function copyDraft(draft: Stub, site: Stub): Promise<{ copied?: { media: number; pages: number }; kept?: boolean; problem?: string }> {
  const [from, to] = [databaseOf(draft), databaseOf(site)]
  const source = await from.prepare('SELECT id, settings FROM sites LIMIT 1').first<{ id: number; settings: string }>()
  const target = await to.prepare('SELECT id FROM sites LIMIT 1').first<{ id: number }>()
  if (!source) return { problem: 'no such draft' }
  if (!target) return { problem: 'no such site' }
  if (await to.prepare('SELECT 1 FROM pages LIMIT 1').first()) return { kept: true }
  const { results: media } = await from.prepare('SELECT id FROM media WHERE site_id = ?').bind(source.id).all<{ id: number }>()
  for (const { id } of media) {
    const row = await from.prepare('SELECT name, type, size, bytes, source FROM media WHERE id = ?').bind(id).first<{ bytes: ArrayBuffer; name: string; size: number; source: string | null; type: string }>()
    // The pages name their photos by number, so the numbers stay.
    if (row) await to.prepare('INSERT INTO media (id, site_id, name, type, size, bytes, source) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT (id) DO NOTHING').bind(id, target.id, row.name, row.type, row.size, row.bytes, row.source).run()
  }
  const { results: pages } = await from.prepare('SELECT slug FROM pages WHERE site_id = ? ORDER BY slug').bind(source.id).all<{ slug: string }>()
  const inserts: D1PreparedStatement[] = []
  for (const { slug } of pages) {
    const row = await from.prepare('SELECT title, description, published, blocks FROM pages WHERE site_id = ? AND slug = ?').bind(source.id, slug).first<{ blocks: string; description: string; published: number; title: string }>()
    if (row) inserts.push(to.prepare('INSERT INTO pages (site_id, slug, title, description, published, blocks) VALUES (?, ?, ?, ?, ?, ?)').bind(target.id, slug, row.title, row.description, row.published, row.blocks))
  }
  const { name } = JSON.parse(source.settings) as { name?: string }
  if (name) inserts.push(to.prepare("UPDATE sites SET settings = json_set(settings, '$.name', ?) WHERE id = ?").bind(name, target.id))
  // All pages or none, last of all: a copy that stopped half way is simply made again.
  if (inserts.length) await to.batch(inserts)
  return { copied: { media: media.length, pages: pages.length } }
}
