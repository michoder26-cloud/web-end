import { Button, hasPhoto, Head, Paragraphs, Picture, safeLink, Section, words, type SectionProps } from './parts'

/** The sections that only show what the owner wrote: words, photos and links. Nothing in them depends on the visitor. */

/** The top banner of a page. */
export function Hero({ block, isMainHeading }: SectionProps) {
  const Heading = isMainHeading ? 'h1' : 'h2'
  // display: the heading set very large across the page, with the photo full width under it. It works without a photo too.
  const layout: string = block.layout === 'display' ? 'display' : block.imageUrl ? block.layout || 'split' : block.layout === 'centered' ? 'centered' : 'plain'
  const secondHref = safeLink(block.secondHref)
  const first = <Button href={block.buttonHref} label={block.buttonLabel} />
  const figures = Array.isArray(block.figures) && block.figures.length ? (block.figures as { label?: unknown; value?: unknown }[]) : null
  const photo = hasPhoto(block.imageUrl) ? <Picture alt={block.imageAlt} eager={isMainHeading} url={block.imageUrl} /> : null
  // A long title beside a photo is set smaller, so its words are not broken apart.
  const long = layout === 'split' && words(block.heading).length > 28 ? ' hero--long' : ''
  return (
    <section className={`block block--hero hero--${layout}${long} tone-${block.tone || 'plain'}`}>
      {layout === 'cover' ? <div className="hero__media">{photo}</div> : null}
      <div className="wrap hero">
        <div className="hero__copy">
          {block.eyebrow ? <p className="eyebrow">{words(block.eyebrow)}</p> : null}
          <Heading>{words(block.heading)}</Heading>
          {block.text ? <p className="lead">{words(block.text)}</p> : null}
          {block.secondLabel && secondHref ? (
            <div className="hero__actions">
              {first}
              <a className="button button--ghost" href={secondHref}>
                {words(block.secondLabel)}
              </a>
            </div>
          ) : (
            first
          )}
          {figures ? (
            <dl className="hero__figures">
              {figures.map((item, index) => (
                <div key={index}>
                  <dt>{words(item.value)}</dt>
                  <dd>{words(item.label)}</dd>
                </div>
              ))}
            </dl>
          ) : null}
        </div>
        {layout !== 'cover' && layout !== 'display' && photo ? <div className="hero__image">{photo}</div> : null}
      </div>
      {layout === 'display' && photo ? <div className="hero__wide">{photo}</div> : null}
    </section>
  )
}

/** One sentence set large, with a small label beside it: what the studio is, in its own words. */
export function Statement({ anchor, block }: SectionProps) {
  return (
    <Section anchor={anchor} name="statement" tone={block.tone}>
      <div className="wrap statement">
        {block.label ? <p className="eyebrow">{words(block.label)}</p> : <span />}
        <div>
          <p className="statement__text">{words(block.text)}</p>
          <Button href={block.buttonHref} label={block.buttonLabel} />
        </div>
      </div>
    </Section>
  )
}

/** A list of projects as full-width rows: number, name, kind and year, with the photo beside the row under the pointer. */
export function Index({ anchor, block }: SectionProps) {
  const items = ((block.items ?? []) as { href?: string; imageAlt?: string; imageUrl?: string; kind?: string; title?: string; year?: string }[]).filter((item) => item.title)
  if (!items.length) return null
  return (
    <Section anchor={anchor} name="index" tone={block.tone}>
      <div className="wrap">
        <Head heading={block.heading} intro={block.intro} />
        <ol className="index">
          {items.map((item, position) => {
            const target = safeLink(item.href)
            const row = (
              <>
                <span className="index__no">{String(position + 1).padStart(2, '0')}</span>
                <span className="index__title">{words(item.title)}</span>
                <span className="index__kind">{words(item.kind)}</span>
                <span className="index__year">{words(item.year)}</span>
                {hasPhoto(item.imageUrl) ? (
                  <span className="index__photo">
                    <Picture alt={item.imageAlt || item.title} url={item.imageUrl} />
                  </span>
                ) : null}
              </>
            )
            return (
              <li key={position}>
                {target ? (
                  <a className="index__row" href={target}>
                    {row}
                  </a>
                ) : (
                  <div className="index__row">{row}</div>
                )}
              </li>
            )
          })}
        </ol>
      </div>
    </Section>
  )
}

export function Text({ anchor, block }: SectionProps) {
  return (
    <Section anchor={anchor} name="text" tone={block.tone}>
      <div className="wrap prose">
        {block.heading ? <h2>{words(block.heading)}</h2> : null}
        <Paragraphs text={block.body} />
      </div>
    </Section>
  )
}

/** Words on one side and a photo on the other. */
export function Split({ anchor, block }: SectionProps) {
  return (
    <Section anchor={anchor} name="split" tone={block.tone}>
      <div className={`wrap split split--image-${block.imageSide === 'left' ? 'left' : 'right'}`}>
        <div className="split__copy">
          {block.heading ? <h2>{words(block.heading)}</h2> : null}
          <Paragraphs text={block.body} />
          <Button href={block.buttonHref} label={block.buttonLabel} />
        </div>
        <div className="split__image">
          <Picture alt={block.imageAlt} url={block.imageUrl} />
        </div>
      </div>
    </Section>
  )
}

export function Features({ anchor, block }: SectionProps) {
  return (
    <Section anchor={anchor} name="features" tone={block.tone}>
      <div className="wrap">
        <Head heading={block.heading} intro={block.intro} />
        <div className="grid features">
          {((block.items ?? []) as { text?: string; title?: string }[]).map((item, index) => (
            <article className="card" key={index}>
              <h3>{words(item.title)}</h3>
              <Paragraphs text={item.text} />
            </article>
          ))}
        </div>
      </div>
    </Section>
  )
}

export function Steps({ anchor, block }: SectionProps) {
  return (
    <Section anchor={anchor} name="steps" tone={block.tone}>
      <div className="wrap">
        <Head heading={block.heading} intro={block.intro} />
        <ol className="steps">
          {((block.items ?? []) as { text?: string; title?: string }[]).map((item, index) => (
            <li key={index}>
              <h3>{words(item.title)}</h3>
              <Paragraphs text={item.text} />
            </li>
          ))}
        </ol>
      </div>
    </Section>
  )
}

/** A few numbers that say how big, how many or how long. */
export function Stats({ anchor, block }: SectionProps) {
  return (
    <Section anchor={anchor} name="stats" tone={block.tone}>
      <div className="wrap">
        <Head heading={block.heading} />
        <dl className="stats">
          {((block.items ?? []) as { label?: string; value?: string }[]).map((item, index) => (
            <div key={index}>
              <dd>{words(item.value)}</dd>
              <dt>{words(item.label)}</dt>
            </div>
          ))}
        </dl>
      </div>
    </Section>
  )
}

export function Pricing({ anchor, block }: SectionProps) {
  return (
    <Section anchor={anchor} name="pricing" tone={block.tone}>
      <div className="wrap">
        <Head heading={block.heading} intro={block.intro} />
        <div className="grid pricing">
          {((block.plans ?? []) as Record<string, unknown>[]).map((plan, index) => {
            const features = words(plan.features).split('\n').map((line) => line.trim()).filter(Boolean)
            return (
              <article className={`card plan${plan.highlighted ? ' plan--highlighted' : ''}`} key={index}>
                <h3>{words(plan.name)}</h3>
                <p className="plan__price">{words(plan.price)}</p>
                {plan.note ? <p className="plan__note">{words(plan.note)}</p> : null}
                {features.length ? (
                  <ul>
                    {features.map((line, at) => (
                      <li key={at}>{line}</li>
                    ))}
                  </ul>
                ) : null}
                <Button href={plan.buttonHref} label={plan.buttonLabel} />
              </article>
            )
          })}
        </div>
      </div>
    </Section>
  )
}

export function Testimonials({ anchor, block }: SectionProps) {
  return (
    <Section anchor={anchor} name="testimonials" tone={block.tone}>
      <div className="wrap">
        <Head heading={block.heading} />
        <div className="grid testimonials">
          {((block.items ?? []) as { name?: string; quote?: string; role?: string }[]).map((item, index) => (
            <figure className="card quote" key={index}>
              <blockquote>{words(item.quote)}</blockquote>
              <figcaption>
                <strong>{words(item.name)}</strong>
                {item.role ? <span>{words(item.role)}</span> : null}
              </figcaption>
            </figure>
          ))}
        </div>
      </div>
    </Section>
  )
}

export function Team({ anchor, block }: SectionProps) {
  return (
    <Section anchor={anchor} name="team" tone={block.tone}>
      <div className="wrap">
        <Head heading={block.heading} intro={block.intro} />
        <div className="grid team">
          {((block.members ?? []) as { imageUrl?: string; name?: string; role?: string; text?: string }[]).map((member, index) => (
            <article key={index}>
              <div className="team__photo">
                <Picture alt={member.name} url={member.imageUrl} />
              </div>
              <h3>{words(member.name)}</h3>
              {member.role ? <p className="team__role">{words(member.role)}</p> : null}
              <Paragraphs text={member.text} />
            </article>
          ))}
        </div>
      </div>
    </Section>
  )
}

/** Photos in a grid, or edge to edge with the label and button on the photo, as brand shops do. */
export function Gallery({ anchor, block }: SectionProps) {
  const images = (block.images ?? []) as { buttonLabel?: string; caption?: string; href?: string; imageAlt?: string; imageUrl?: string }[]
  if (block.layout !== 'bleed') {
    return (
      <Section anchor={anchor} name="gallery" tone={block.tone}>
        <div className="wrap">
          <Head heading={block.heading} />
          <div className="gallery">
            {images.map((item, index) => (
              <figure key={index}>
                <Picture alt={item.imageAlt} url={item.imageUrl} />
                {item.caption ? <figcaption>{words(item.caption)}</figcaption> : null}
              </figure>
            ))}
          </div>
        </div>
      </Section>
    )
  }
  return (
    <Section anchor={anchor} className="block--gallery block--bleed" name="gallery" tone={block.tone}>
      {block.heading ? (
        <div className="wrap">
          <Head heading={block.heading} />
        </div>
      ) : null}
      <div className={`tiles tiles--${Math.min(images.length, 3)}`}>
        {images.map((item, index) => {
          const target = safeLink(item.href)
          // A tile with a link is one link, so its button is a look, not a second link inside it.
          const inner = (
            <>
              <Picture alt={item.imageAlt} url={item.imageUrl} />
              {item.caption || (target && item.buttonLabel) ? (
                <span className="tile__words">
                  {item.caption ? <span className="tile__caption">{words(item.caption)}</span> : null}
                  {target && item.buttonLabel ? <span className="tile__button">{words(item.buttonLabel)}</span> : null}
                </span>
              ) : null}
            </>
          )
          return target ? (
            <a className="tile" href={target} key={index}>
              {inner}
            </a>
          ) : (
            <figure className="tile" key={index}>
              {inner}
            </figure>
          )
        })}
      </div>
    </Section>
  )
}

/** Facts in two columns: opening hours, an address, a phone number. */
export function Info({ anchor, block }: SectionProps) {
  return (
    <Section anchor={anchor} id={block.id} name="info" tone={block.tone}>
      <div className="wrap info">
        {block.heading ? <h2>{words(block.heading)}</h2> : null}
        <div>
          <dl>
            {((block.items ?? []) as { label?: string; value?: string }[]).map((item, index) => (
              <div key={index}>
                <dt>{words(item.label)}</dt>
                <dd className="pre-line">{words(item.value)}</dd>
              </div>
            ))}
          </dl>
          <Button href={block.buttonHref} label={block.buttonLabel} />
        </div>
      </div>
    </Section>
  )
}

/** Questions that open to show their answers. The browser does the opening, without any script. */
export function Faq({ anchor, block }: SectionProps) {
  return (
    <Section anchor={anchor} name="faq" tone={block.tone}>
      <div className="wrap info">
        {block.heading ? <h2>{words(block.heading)}</h2> : null}
        <div>
          {((block.items ?? []) as { answer?: string; question?: string }[]).map((item, index) => (
            <details key={index}>
              <summary>{words(item.question)}</summary>
              <Paragraphs text={item.answer} />
            </details>
          ))}
        </div>
      </div>
    </Section>
  )
}

/** Links to other pages, as a row of names or as cards when they have a line of text. */
export function Links({ anchor, block }: SectionProps) {
  const items = ((block.items ?? []) as { href?: string; label?: string; text?: string }[]).filter((item) => item.label && safeLink(item.href))
  return (
    <Section anchor={anchor} name="links" tone={block.tone}>
      <div className="wrap">
        <Head heading={block.heading} intro={block.intro} />
        {items.some((item) => item.text) ? (
          <div className="grid">
            {items.map((item, index) => (
              <a className="card link-card" href={item.href} key={index}>
                <h3>{words(item.label)}</h3>
                <Paragraphs text={item.text} />
              </a>
            ))}
          </div>
        ) : (
          <ul className="link-row">
            {items.map((item, index) => (
              <li key={index}>
                <a href={item.href}>{words(item.label)}</a>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Section>
  )
}

/** The closing call: one line and one button. */
export function Cta({ anchor, block }: SectionProps) {
  return (
    <Section anchor={anchor} name="cta" tone={block.tone || 'dark'}>
      <div className="wrap cta">
        <div>
          <h2>{words(block.heading)}</h2>
          <Paragraphs text={block.text} />
        </div>
        <Button href={block.buttonHref} label={block.buttonLabel} />
      </div>
    </Section>
  )
}

/** Each kind of section and the component that draws it. A kind that is not here yet is drawn from the site's own HTML. */
export const sections: Record<string, (props: SectionProps) => React.ReactNode> = {
  cta: Cta,
  faq: Faq,
  features: Features,
  gallery: Gallery,
  hero: Hero,
  index: Index,
  info: Info,
  links: Links,
  pricing: Pricing,
  split: Split,
  statement: Statement,
  stats: Stats,
  steps: Steps,
  team: Team,
  testimonials: Testimonials,
  text: Text,
}
