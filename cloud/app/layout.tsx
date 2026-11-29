import type { CSSProperties, ReactNode } from 'react'
import { toReact } from './lib/elements'
import { currentPage } from './lib/page-store'
import { SiteFooter, SiteHeader, TabBar } from './sections/frame'

// Every page depends on the request: the published version, the visitor's cart and login.
export const dynamic = 'force-dynamic'

/** The frame of every public page: the site's look on <body>, the header before the page and the footer after it. */
export default function RootLayout({ children }: { children: ReactNode }) {
  const page = currentPage()
  if (!page) {
    return (
      <html lang="en">
        <body>{children}</body>
      </html>
    )
  }
  return (
    <html lang={page.lang}>
      <head>{toReact(page.head)}</head>
      <body className={page.body.className} data-style={page.body.style} style={page.body.look as CSSProperties}>
        {page.frame ? <SiteHeader frame={page.frame} /> : toReact(page.before)}
        <main>{children}</main>
        {page.frame ? (
          <>
            <SiteFooter frame={page.frame} />
            <TabBar frame={page.frame} />
          </>
        ) : (
          toReact(page.after)
        )}
      </body>
    </html>
  )
}
