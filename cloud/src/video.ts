// Videos. A row of the database holds about 1 MB, so a video is kept in parts: the first in its own media row, the rest
// in rows of the type "video/part" whose source names the video and the part. Backups and copies take them along as rows.
import type { Env, SiteRow } from './types'

const partBytes = 1_000_000
const waiting = 'video/waiting'
// A draft nobody pays for gets less room.
const limits = (env: Env) => (env.draft ? { site: 60_000_000, video: 25_000_000 } : { site: 200_000_000, video: 50_000_000 })
const partSource = (id: number, part: number) => `part:${id}:${part}`
export const videoLimit = (env: Env) => limits(env).video

/** MP4 or WebM, by the file's first bytes. */
function typeOf(bytes: Uint8Array) {
  if (bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70) return 'video/mp4'
  if (bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3) return 'video/webm'
  return null
}

/**
 * Takes one part of a video: ?part=0&name=… starts one and answers its id; ?id=…&part=1 and on add to it, in order.
 * &last=1 finishes it and answers its address.
 */
export async function takeVideoPart(request: Request, env: Env, site: SiteRow): Promise<{ error: string } | { id: number } | { url: string }> {
  const query = new URL(request.url).searchParams
  const part = Number(query.get('part'))
  const last = query.get('last') === '1'
  if (!Number.isInteger(part) || part < 0 || part > 60 || Number(request.headers.get('content-length') ?? 0) > partBytes) return { error: 'bad part' }
  const bytes = new Uint8Array(await request.arrayBuffer())
  // Every part but the last is full, so that any place in the video can be found.
  if (!bytes.length || bytes.length > partBytes || (!last && bytes.length !== partBytes)) return { error: 'bad part' }
  const { site: room, video: most } = limits(env)
  const used = await env.DB.prepare('SELECT COALESCE(SUM(size), 0) AS total FROM media WHERE site_id = ?').bind(site.id).first<{ total: number }>()
  if ((used?.total ?? 0) + bytes.length > room) return { error: 'full' }
  if (part * partBytes + bytes.length > most) return { error: 'large' }
  let id = Number(query.get('id'))
  let type: string | null
  if (part === 0) {
    type = typeOf(bytes)
    if (!type) return { error: 'kind' }
    // What was left of uploads that stopped half way.
    const { results: left } = await env.DB.prepare(`SELECT id FROM media WHERE site_id = ? AND type LIKE '${waiting}%' AND created_at < strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-2 hours')`).bind(site.id).all<{ id: number }>()
    for (const one of left) await deleteMedia(env, site.id, one.id)
    const row = await env.DB.prepare('INSERT INTO media (site_id, name, type, size, bytes, source) VALUES (?, ?, ?, ?, ?, NULL) RETURNING id')
      .bind(site.id, (query.get('name') ?? '').slice(0, 120) || 'video', `${waiting}:${type}`, bytes.length, bytes.buffer)
      .first<{ id: number }>()
    id = row!.id
  } else {
    if (!Number.isInteger(id) || id < 1) return { error: 'bad part' }
    const [head, before] = await Promise.all([
      env.DB.prepare('SELECT type FROM media WHERE site_id = ? AND id = ?').bind(site.id, id).first<{ type: string }>(),
      part === 1 ? { id } : env.DB.prepare('SELECT id FROM media WHERE site_id = ? AND source = ?').bind(site.id, partSource(id, part - 1)).first<{ id: number }>(),
    ])
    type = head?.type.startsWith(`${waiting}:`) ? head.type.slice(waiting.length + 1) : null
    if (!type || !before) return { error: 'bad part' }
    if (await env.DB.prepare('SELECT 1 FROM media WHERE site_id = ? AND source = ?').bind(site.id, partSource(id, part)).first()) return { error: 'bad part' }
    await env.DB.prepare("INSERT INTO media (site_id, name, type, size, bytes, source) VALUES (?, ?, 'video/part', ?, ?, ?)").bind(site.id, `part ${part}`, bytes.length, bytes.buffer, partSource(id, part)).run()
  }
  if (!last) return { id }
  await env.DB.prepare('UPDATE media SET type = ? WHERE site_id = ? AND id = ?').bind(type, site.id, id).run()
  return { url: `/media/${id}` }
}

const readPart = async (env: Env, siteId: number, id: number, part: number) => {
  const row = part
    ? await env.DB.prepare('SELECT bytes FROM media WHERE site_id = ? AND source = ?').bind(siteId, partSource(id, part)).first<{ bytes: number[] }>()
    : await env.DB.prepare('SELECT bytes FROM media WHERE site_id = ? AND id = ?').bind(siteId, id).first<{ bytes: number[] }>()
  return row ? new Uint8Array(row.bytes) : null
}
const sizeOf = async (env: Env, siteId: number, id: number) =>
  (await env.DB.prepare('SELECT COALESCE(SUM(size), 0) AS total, COUNT(*) AS parts FROM media WHERE site_id = ? AND (id = ? OR source LIKE ?)').bind(siteId, id, `part:${id}:%`).first<{ parts: number; total: number }>())!

/** A video for a browser, which asks for a piece at a time. */
export async function showVideo(env: Env, siteId: number, id: number, type: string, range: string | null) {
  const { parts, total } = await sizeOf(env, siteId, id)
  const headers: Record<string, string> = {
    'Accept-Ranges': 'bytes',
    'Access-Control-Allow-Origin': '*',
    'Cache-Control': 'public, max-age=86400',
    'Content-Security-Policy': "default-src 'none'; media-src 'self'; sandbox",
    'Content-Type': type,
    'X-Content-Type-Options': 'nosniff',
  }
  const asked = /^bytes=(\d*)-(\d*)$/.exec(range ?? '')
  if (asked && (asked[1] || asked[2])) {
    const start = asked[1] ? Number(asked[1]) : Math.max(0, total - Number(asked[2]))
    const part = Math.floor(start / partBytes)
    // One part at most: the browser asks again for what comes after.
    const end = Math.min(total - 1, (part + 1) * partBytes - 1, asked[1] && asked[2] ? Number(asked[2]) : total - 1)
    const bytes = start > end ? null : await readPart(env, siteId, id, part)
    if (!bytes) return new Response(null, { headers: { ...headers, 'Content-Range': `bytes */${total}` }, status: 416 })
    return new Response(bytes.slice(start - part * partBytes, end - part * partBytes + 1), { headers: { ...headers, 'Content-Range': `bytes ${start}-${end}/${total}` }, status: 206 })
  }
  let part = 0
  const body = new ReadableStream<Uint8Array>({
    async pull(controller) {
      const bytes = part < parts ? await readPart(env, siteId, id, part++) : null
      if (bytes) controller.enqueue(bytes)
      else controller.close()
    },
  }, { highWaterMark: 0 })
  return new Response(body, { headers: { ...headers, 'Content-Length': String(total) } })
}

/** All bytes of a photo or a video, for a download. */
export async function mediaBytes(env: Env, siteId: number, id: number) {
  const { parts, total } = await sizeOf(env, siteId, id)
  const all = new Uint8Array(total)
  let at = 0
  for (let part = 0; part < parts; part++) {
    const bytes = await readPart(env, siteId, id, part)
    if (!bytes) return null
    all.set(bytes, at)
    at += bytes.length
  }
  return parts ? all : null
}

export const deleteMedia = (env: Env, siteId: number, id: number) => env.DB.prepare('DELETE FROM media WHERE site_id = ? AND (id = ? OR source LIKE ?)').bind(siteId, id, `part:${id}:%`).run()
