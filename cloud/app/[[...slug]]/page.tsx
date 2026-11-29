import { notFound } from 'next/navigation'
import { toReact } from '../lib/elements'
import { currentPage } from '../lib/page-store'

export const dynamic = 'force-dynamic'

/** One public page of the site, drawn by React from what the Worker loaded for this request. */
export default function Page() {
  const page = currentPage()
  if (!page) notFound()
  return <>{toReact(page.main)}</>
}
