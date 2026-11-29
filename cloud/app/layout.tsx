import type { CSSProperties, ReactNode } from 'react'
import { toReact } from './lib/elements'
import { currentPage } from './lib/page-store'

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
        {toReact(page.before)}
        <main>{children}</main>
        {toReact(page.after)}
      </body>
    </html>
  )
}
