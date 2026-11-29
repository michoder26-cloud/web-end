import { notFound } from 'next/navigation'
import { Fragment } from 'react'
import { readHtml } from '../../src/html-tree'
import { toReact } from '../lib/elements'
import { currentPage } from '../lib/page-store'
import { sections } from '../sections/content'

export const dynamic = 'force-dynamic'

/** One public page of the site, drawn by React from what the Worker loaded for this request. */
export default function Page() {
  const page = currentPage()
  if (!page) notFound()
  if (!page.sections) return <>{toReact(page.main)}</>
  return (
    <>
      {page.sections.map((section, index) => {
        const Component = section.block ? sections[section.block.type] : undefined
        // A kind of section without a component yet is drawn from the HTML the site wrote for it.
        if (!section.block || !Component) return <Fragment key={index}>{toReact(readHtml(section.html))}</Fragment>
        const id = section.block.id
        return <Component anchor={typeof id === 'string' && /^[a-z0-9-]{1,40}$/.test(id) ? id : undefined} block={section.block} isMainHeading={section.isMainHeading} key={index} />
      })}
    </>
  )
}
