import type { ReactNode } from 'react'
import { isSafeHref } from '../../src/theme'
import type { Context, Tools } from './types'

/** A section of a page as its component gets it: what the owner wrote, and where on the page it sits. */
export type Block = Record<string, any> & { type: string }
export type SectionProps = {
  /** The section's anchor for menu links such as /#services, when the owner gave it one. */
  anchor?: string
  block: Block
  /** What the section knows about this request, and the site's rules. Only the sections that show data use them. */
  context?: Context
  /** True for the first top banner, whose heading is the page's main heading. */
  isMainHeading: boolean
  tools?: Tools
}

/** Words as the page shows them: nothing for a missing value, never "undefined". */
export const words = (value: unknown) => String(value ?? '')

/** An address a visitor may be sent to, or null. Only the site's own pages, https, email and phone links pass. */
export const safeLink = (href: unknown) => (isSafeHref(href) ? href : null)

/** A section's outer frame. Every section has the same one, so the stylesheet can space and colour them alike. */
export function Section({ anchor, children, className, id, name, tone }: { anchor?: string; children: ReactNode; className?: string; id?: unknown; name: string; tone: unknown }) {
  const colour = ['tint', 'dark'].includes(tone as string) ? (tone as string) : 'plain'
  return (
    <section className={`block ${className ?? `block--${name}`} tone-${colour}`} id={id ? words(id) : anchor}>
      {children}
    </section>
  )
}

/** A section's heading with the line under it. */
export function Head({ heading, intro }: { heading?: unknown; intro?: unknown }) {
  if (!heading && !intro) return null
  return (
    <div className="section-head">
      {heading ? <h2>{words(heading)}</h2> : null}
      {intro ? <p className="intro">{words(intro)}</p> : null}
    </div>
  )
}

/** Text the owner wrote, with a blank line starting a new paragraph. */
export function Paragraphs({ text }: { text?: unknown }) {
  if (typeof text !== 'string' || !text) return null
  return (
    <>
      {text
        .split(/\n\s*\n/)
        .filter(Boolean)
        .map((part, index) => (
          <p key={index}>{part}</p>
        ))}
    </>
  )
}

export function Button({ className = 'button', href, label }: { className?: string; href: unknown; label: unknown }) {
  const target = safeLink(href)
  if (!label || !target) return null
  return (
    <a className={className} href={target}>
      {words(label)}
    </a>
  )
}

/** Which photos a page may show: the site's own, the starter photos that ship with it, and https addresses. */
export const hasPhoto = (url: unknown): url is string => typeof url === 'string' && ((url.startsWith('https://') && url.length > 8) || /^\/media\/\d+$/.test(url) || /^\/templates\/[a-z0-9-]+\.jpg$/.test(url))

/** A photo. The first one on a page loads at once; the rest load as the visitor reaches them. */
export function Picture({ alt, eager = false, url }: { alt: unknown; eager?: boolean; url: unknown }) {
  if (!hasPhoto(url)) return null
  return <img alt={words(alt)} decoding="async" loading={eager ? 'eager' : 'lazy'} fetchPriority={eager ? 'high' : undefined} referrerPolicy="no-referrer" src={url} />
}
