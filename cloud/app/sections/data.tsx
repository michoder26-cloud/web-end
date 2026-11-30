import { Fragment, type ReactNode } from 'react'
import { Button, hasPhoto, Head, Paragraphs, Picture, Section, words, type SectionProps } from './parts'
import type { Actor, DataField, Item, PageRecords, Tools } from './types'

/**
 * The sections that show what the site holds for this visitor: products, forms, records and tables.
 * The Worker has already loaded the data and checked who may see it. These components only draw it,
 * using the site's own rules (tools) for anything the visitor's rights decide.
 */

const pathOf = (pageSlug: string) => `/${pageSlug === 'home' ? '' : pageSlug}`

/** A box that keeps bots out: people never see it, so anything typed in it means the form was not sent by a person. */
function Trap() {
  return (
    <label aria-hidden="true" className="trap">
      Leave this empty
      <input autoComplete="off" name="website" tabIndex={-1} />
    </label>
  )
}

/** "Log in to use this", with a button that brings the visitor back here afterwards. */
function LogIn({ message, path, tools, language }: { language?: string; message: string; path: string; tools: Tools }) {
  return (
    <>
      <p>{message}</p>
      <a className="button" href={`/login?next=${encodeURIComponent(path)}`}>
        {tools.words(language).logIn}
      </a>
    </>
  )
}

/** One value of a record as the page shows it: a photo, a date in the visitor's language, a tick, a linked record's name, a link. */
function RecordValue({ field, language, loaded, tools, value }: { field: DataField; language?: string; loaded: PageRecords; tools: Tools; value: unknown }): ReactNode {
  if (field.type === 'image') return <Picture alt={field.label} url={value} />
  if (field.type === 'date' && typeof value === 'string') {
    try {
      return new Intl.DateTimeFormat(language || 'en', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(`${value}T00:00:00Z`))
    } catch {
      return value
    }
  }
  if (field.type === 'boolean') return value ? '✓' : '—'
  if (field.type === 'reference') return loaded.labels.get(`${field.name}:${value}`) ?? `#${value}`
  if (field.type === 'url' && tools.isSafeHref(value)) {
    return (
      <a href={value} rel="noopener noreferrer">
        {value}
      </a>
    )
  }
  return words(value)
}

const inputTypes: Record<string, string> = { date: 'date', email: 'email', number: 'number', phone: 'tel', reference: 'number', time: 'time', url: 'url' }

/** One box of a record form, filled with the record's value when it changes one, or the field's default when it adds one. */
function RecordInput({ current, field, fullLabel, loaded }: { current?: unknown; field: DataField; fullLabel: string; loaded: PageRecords }) {
  const has = current !== undefined
  const value = has ? current : field.default
  const start = value === undefined ? '' : String(value)
  const required = field.required ? true : undefined
  if (field.type === 'boolean') {
    return (
      <label className="check">
        <input defaultChecked={has ? current === true : field.default === true} name={field.name} type="checkbox" />
        {` ${field.label}`}
      </label>
    )
  }
  if (field.type === 'textarea') {
    return (
      <label>
        {field.label}
        <textarea defaultValue={start} maxLength={10000} name={field.name} required={required} rows={4} />
      </label>
    )
  }
  const choices =
    field.type === 'select'
      ? (field.options ?? []).map((option) => ({ full: false, label: option, value: option }))
      : field.type === 'reference'
        ? (loaded.options.get(field.name)?.map((option) => ({ full: option.full, label: option.label, value: String(option.id) })) ?? null)
        : null
  if (choices) {
    const chosen = choices.find((choice) => choice.value === start)
    return (
      <label>
        {field.label}
        <select defaultValue={chosen ? start : undefined} name={field.name} required={required}>
          <option value="">—</option>
          {choices.map((choice) => (
            <option disabled={choice.full || undefined} key={choice.value} value={choice.value}>
              {choice.full ? `${choice.label} (${fullLabel})` : choice.label}
            </option>
          ))}
        </select>
      </label>
    )
  }
  return (
    <label>
      {field.label}
      <input defaultValue={start} maxLength={500} name={field.name} required={required} step={field.type === 'number' ? 'any' : undefined} type={inputTypes[field.type] ?? 'text'} />
    </label>
  )
}

/** Products from one collection, with category buttons, sold-out and sale marks, and a buy button when the shop is on. */
export function Collection({ block, context, tools }: SectionProps) {
  if (!context || !tools) return null
  const t = tools.words(context.language)
  const all = context.items.get(block.collection) ?? []
  const anchor = block.id ? `#${block.id}` : ''
  const categories = [...new Set(all.map((item) => item.category).filter(Boolean))]
  const asked = context.query?.get('category') ?? ''
  const chosen = block.filters && categories.includes(asked) ? asked : null
  const list = all.filter((item) => !chosen || item.category === chosen).slice(0, Number(block.limit) || undefined)
  if (!list.length) return null
  const row = block.layout === 'row'
  const card = (item: Item) => {
    const target = item.link_href || (block.orderField && String(block.buttonHref).startsWith('#') ? `?${encodeURIComponent(block.orderField)}=${encodeURIComponent(item.title)}${block.buttonHref}` : block.buttonHref)
    const detail = `/product/${item.id}`
    const available = tools.isAvailable(item)
    const options = item.variants ?? []
    const firstPrice = options.find((option) => option.price)?.price || item.price
    const buyable = context.cart && !target && tools.parsePrice(firstPrice)
    const badge = !available ? t.soldOut : item.compare_price ? t.sale : ''
    const image = hasPhoto(item.image_url) ? (
      <div className="product__image">
        <Picture alt={item.image_alt || item.title} url={item.image_url} />
        {badge ? <span className="product__badge">{badge}</span> : null}
      </div>
    ) : null
    // Brand shops show a photo, a name and a price. The whole card opens the product's page, where the size and the bag are.
    if (context.style === 'boutique' && !target) {
      return (
        <article className="product product--quiet" key={item.id}>
          <a className="product__link" href={detail}>
            {image}
            <h3>{item.title}</h3>
            <p className="product-price">
              {item.price ? <span>{item.price}</span> : null}
              {item.compare_price ? <s>{item.compare_price}</s> : null}
            </p>
          </a>
        </article>
      )
    }
    const action = buyable ? (
      !available ? (
        <p className="product__sold-out">{t.soldOut}</p>
      ) : options.length ? (
        <a className="button button--ghost" href={detail}>
          {t.chooseOption}
        </a>
      ) : (
        <form action="/cart/add" className="product__buy" method="post">
          <input name="item" type="hidden" value={item.id} />
          <button className="button" type="submit">
            {words(item.link_label || block.buttonLabel || t.addToCart)}
          </button>
        </form>
      )
    ) : target && item.link_href && !available ? (
      <p className="product__sold-out">{t.soldOut}</p>
    ) : (
      <Button href={target} label={item.link_label || block.buttonLabel} />
    )
    return (
      <article className="product" key={item.id}>
        <a className="product__link" href={detail}>
          {image ?? (badge ? <span className="product__badge product__badge--inline">{badge}</span> : null)}
          <h3>{item.title}</h3>
        </a>
        <p className="product-price">
          {item.price ? <strong>{item.price}</strong> : null}
          {item.compare_price ? <s>{item.compare_price}</s> : null}
        </p>
        {item.body ? <p className="product__text">{item.body}</p> : null}
        {action}
      </article>
    )
  }
  return (
    <Section id={block.id} name="collection" tone={block.tone}>
      <div className="wrap">
        <Head heading={block.heading} intro={block.intro} />
        {block.filters && categories.length > 1 ? (
          <nav aria-label={t.products} className="filter-pills">
            <a aria-current={chosen ? undefined : 'true'} href={`/${anchor}`}>
              {t.allCategories}
            </a>
            {categories.map((category) => (
              <a aria-current={category === chosen ? 'true' : undefined} href={`?category=${encodeURIComponent(category)}${anchor}`} key={category}>
                {category}
              </a>
            ))}
          </nav>
        ) : null}
        {/* A row is one line you scroll sideways, so a long range doesn't make the page long. No script: the browser's own scrolling. */}
        <div aria-label={row ? words(block.heading || t.products) : undefined} className={`products${row ? ' products--row' : ''}`} role={row ? 'region' : undefined} tabIndex={row ? 0 : undefined}>
          {list.map(card)}
        </div>
      </div>
    </Section>
  )
}

const formInputTypes: Record<string, string> = { date: 'date', email: 'email', number: 'number', phone: 'tel', text: 'text', time: 'time' }

/** A form whose entries reach the owner: contact, booking or order requests, newsletter sign-ups. */
export function Form({ block, context, tools }: SectionProps) {
  if (!context || !tools) return null
  const name = String(block.name)
  const t = tools.words(context.language)
  const copy = (
    <div>
      {block.heading ? <h2>{words(block.heading)}</h2> : null}
      <Paragraphs text={block.intro} />
    </div>
  )
  if (block.membersOnly && !context.customer) {
    return (
      <Section id={`form-${name}`} name="form" tone={block.tone}>
        <div className="wrap info">
          {copy}
          <div>
            <LogIn language={context.language} message={t.loginToUse} path={pathOf(context.pageSlug)} tools={tools} />
          </div>
        </div>
      </Section>
    )
  }
  const fields = (block.fields ?? []) as { label: string; name: string; options?: string[]; required?: boolean; type: string }[]
  return (
    <Section id={`form-${name}`} name="form" tone={block.tone}>
      <div className="wrap info">
        {copy}
        <div>
          {context.sent === name ? <p role="status">{words(block.sentMessage || 'Thank you. We have received this.')}</p> : context.error === name ? <p role="alert">{words(block.errorMessage || 'That did not send. Please check the form and try again.')}</p> : null}
          <form action={`/form/${context.pageSlug}/${name}`} className="contact-form" method="post">
            {fields.map((item) => {
              const required = item.required ? true : undefined
              if (item.type === 'checkbox') {
                return (
                  <label className="check" key={item.name}>
                    <input name={item.name} required={required} type="checkbox" />
                    {` ${item.label}`}
                  </label>
                )
              }
              if (item.type === 'textarea') {
                return (
                  <label key={item.name}>
                    {item.label}
                    <textarea maxLength={5000} name={item.name} required={required} rows={4} />
                  </label>
                )
              }
              if (item.type === 'select') {
                // A product's order button fills in its name, as ?field=name.
                const asked = context.query?.get(item.name)
                return (
                  <label key={item.name}>
                    {item.label}
                    <select defaultValue={asked && (item.options ?? []).includes(asked) ? asked : undefined} name={item.name} required={required}>
                      <option value="">—</option>
                      {(item.options ?? []).map((option) => (
                        <option key={option} value={option}>
                          {option}
                        </option>
                      ))}
                    </select>
                  </label>
                )
              }
              return (
                <label key={item.name}>
                  {item.label}
                  <input maxLength={500} name={item.name} required={required} step={item.type === 'number' ? 'any' : undefined} type={formInputTypes[item.type] ?? 'text'} />
                </label>
              )
            })}
            {/* A newsletter form says what sending it means. A form with the box asks, unticked, so only people who tick it get news. */}
            {block.newsletter === 'checkbox' ? (
              <label className="check">
                <input name="_newsletter" type="checkbox" />
                {` ${t.newsAskShort}`}
              </label>
            ) : block.newsletter === 'signup' ? (
              <p className="form-note">{t.newsFormNote}</p>
            ) : null}
            <Trap />
            <button className="button" type="submit">
              {words(block.buttonLabel || 'Send')}
            </button>
          </form>
        </div>
      </div>
    </Section>
  )
}

/** Records from one of the owner's tables as cards, such as a customer's own bookings, with places left and a remove button. */
export function Records({ block, context, tools }: SectionProps) {
  const loaded = context?.records?.get(context.blockIndex)
  if (!context || !tools || !loaded) return null
  const t = tools.words(context.language)
  const path = pathOf(context.pageSlug)
  const anchor = block.id || `record-${loaded.table.name}`
  if (!loaded.scope) {
    if (context.customer || ['owner', 'staff'].includes(loaded.table.read_access)) return null
    return (
      <Section id={anchor} name="records" tone={block.tone}>
        <div className="wrap">
          <Head heading={block.heading} intro={block.intro} />
          <LogIn language={context.language} message={t.loginToSee} path={path} tools={tools} />
        </div>
      </Section>
    )
  }
  const actor: Actor = { admin: false, customer: context.customer }
  const chosen = block.fields as string[] | undefined
  const fields = loaded.table.fields.filter((field) => !chosen || chosen.includes(field.name))
  return (
    <Section id={anchor} name="records" tone={block.tone}>
      <div className="wrap">
        <Head heading={block.heading} intro={block.intro} />
        {loaded.rows.length ? (
          <div className="records">
            {loaded.rows.map((row) => {
              const shown = tools.showRecord(loaded.table, row, actor)
              const present = fields.filter((field) => shown[field.name] !== undefined)
              const left = loaded.left.get(row.id)
              return (
                <article className="card account__record" key={row.id}>
                  {present
                    .filter((field) => field.type === 'image')
                    .map((field) => (
                      <RecordValue field={field} key={field.name} language={context.language} loaded={loaded} tools={tools} value={shown[field.name]} />
                    ))}
                  <dl>
                    {present
                      .filter((field) => field.type !== 'image')
                      .map((field) => (
                        <div key={field.name}>
                          <dt>{field.label}</dt>
                          <dd className="pre-line">
                            <RecordValue field={field} language={context.language} loaded={loaded} tools={tools} value={shown[field.name]} />
                          </dd>
                        </div>
                      ))}
                    {left === undefined ? null : (
                      <div>
                        <dt>{t.spotsLeft}</dt>
                        <dd>{left || t.full}</dd>
                      </div>
                    )}
                  </dl>
                  {block.allowDelete && tools.canChange(loaded.table, actor, row) ? (
                    <form action={`/data/${loaded.table.name}/${row.id}/delete`} method="post">
                      <input name="next" type="hidden" value={path} />
                      <button className="link-button" type="submit">
                        {t.remove}
                      </button>
                    </form>
                  ) : null}
                </article>
              )
            })}
          </div>
        ) : (
          <p>{t.recordsEmpty}</p>
        )}
      </div>
    </Section>
  )
}

/** A select with a label, for the table's filters and sorting. */
function Choice({ choices, current, label, name }: { choices: { label: string; value: string }[]; current: string; label: string; name: string }) {
  return (
    <label>
      {label}
      <select defaultValue={choices.some((choice) => choice.value === current) ? current : undefined} name={name}>
        {choices.map((choice) => (
          <option key={choice.value} value={choice.value}>
            {choice.label}
          </option>
        ))}
      </select>
    </label>
  )
}

/** One of the owner's tables, searched, filtered, sorted and paged with plain links and a GET form, or one record of it. */
export function Table({ block, context, tools }: SectionProps) {
  const loaded = context?.records?.get(context.blockIndex)
  if (!context || !tools || !loaded) return null
  const t = tools.words(context.language)
  const anchor = block.id || `table-${loaded.table.name}`
  if (!loaded.scope) {
    if (context.customer || ['owner', 'staff'].includes(loaded.table.read_access)) return null
    return (
      <Section id={anchor} name="table" tone={block.tone}>
        <div className="wrap">
          <Head heading={block.heading} intro={block.intro} />
          <LogIn language={context.language} message={t.loginToSee} path={pathOf(context.pageSlug)} tools={tools} />
        </div>
      </Section>
    )
  }
  const actor: Actor = { admin: false, customer: context.customer }
  const shown = loaded.rows.map((row) => ({ data: tools.showRecord(loaded.table, row, actor), id: row.id }))
  const visible = tools.visibleFields(loaded.table, actor)
  const value = (field: DataField, data: unknown) => <RecordValue field={field} language={context.language} loaded={loaded} tools={tools} value={data} />
  if (block.detail) {
    const one = shown[0]
    return (
      <Section id={anchor} name="table" tone={block.tone}>
        <div className="wrap">
          <Head heading={block.heading} intro={block.intro} />
          {one ? (
            <article className="card account__record table__detail">
              {visible.filter((field) => field.type === 'image').map((field) => <Fragment key={field.name}>{value(field, one.data[field.name])}</Fragment>)}
              <dl>
                {visible
                  .filter((field) => one.data[field.name] !== undefined && field.type !== 'image')
                  .map((field) => (
                    <div key={field.name}>
                      <dt>{field.label}</dt>
                      <dd className="pre-line">{value(field, one.data[field.name])}</dd>
                    </div>
                  ))}
              </dl>
            </article>
          ) : (
            <p>{t.tableNotFound}</p>
          )}
        </div>
      </Section>
    )
  }
  const index = context.blockIndex
  const key = `t${index}`
  const columns = tools.tableColumns(loaded.table, block, actor)
  const filters = tools.filterFields(block, columns, visible)
  const state = tools.readState(block, index, context.query ?? new URLSearchParams(), columns, filters)
  const plain = (field: DataField, data: unknown) => (field.type === 'boolean' ? (data ? t.tableYes : t.tableNo) : field.type === 'reference' ? (loaded.labels.get(`${field.name}:${data}`) ?? `#${data}`) : String(data))
  const view = tools.viewRows(shown, columns, filters, state, tools.pageSizeOf(block), plain, context.language, loaded.knownTotal)
  // Links and the form keep this table's choices, and the choices of other tables on the page.
  const others: [string, string][] = []
  context.query?.forEach((given, name) => {
    if (/^t\d+[a-z]/.test(name) && name.match(/^t(\d+)/)?.[1] !== String(index)) others.push([name, given])
  })
  const href = (change: { dir?: string; page?: number; sort?: string }) => {
    const params = new URLSearchParams(others)
    if (state.q) params.set(`${key}q`, state.q)
    for (const [name, chosen] of Object.entries(state.filters)) params.set(`${key}f_${name}`, chosen)
    const sort = change.sort ?? state.sort
    if (sort) {
      params.set(`${key}s`, sort)
      params.set(`${key}d`, change.dir ?? state.dir)
    }
    if (change.page && change.page > 1) params.set(`${key}p`, String(change.page))
    return `?${params.toString()}#${anchor}`
  }
  const sortable = columns.filter((field) => field.type !== 'image')
  const active = Boolean(state.q || Object.keys(state.filters).length)
  const detailPage = typeof block.detailPage === 'string' && /^[a-z0-9-]{1,60}$/.test(block.detailPage) ? block.detailPage : ''
  const search = loaded.rows.length ? (
    <form action={`#${anchor}`} className="table__tools contact-form" method="get">
      {others.map(([name, given]) => (
        <input key={name} name={name} type="hidden" value={given} />
      ))}
      {block.search === false ? null : (
        <label>
          {t.tableSearch}
          <input defaultValue={state.q} maxLength={100} name={`${key}q`} type="search" />
        </label>
      )}
      {filters.map((field) => (
        <Choice
          choices={[{ label: t.tableAll, value: '' }, ...(field.type === 'boolean' ? [{ label: t.tableYes, value: 'true' }, { label: t.tableNo, value: 'false' }] : (field.options ?? []).map((option) => ({ label: option, value: option })))]}
          current={state.filters[field.name] ?? ''}
          key={field.name}
          label={field.label}
          name={`${key}f_${field.name}`}
        />
      ))}
      {sortable.length ? (
        <>
          <Choice choices={[{ label: t.tableDefaultOrder, value: '' }, ...sortable.map((field) => ({ label: field.label, value: field.name }))]} current={state.sort} label={t.tableSortBy} name={`${key}s`} />
          <Choice choices={[{ label: t.tableUp, value: 'asc' }, { label: t.tableDown, value: 'desc' }]} current={state.dir} label={t.tableSortBy} name={`${key}d`} />
        </>
      ) : null}
      <div className="table__buttons">
        <button className="button button--small" type="submit">
          {t.tableSearchGo}
        </button>
        {active ? (
          <a className="table__clear" href={`?${new URLSearchParams(others).toString()}#${anchor}`}>
            {t.tableClear}
          </a>
        ) : null}
      </div>
    </form>
  ) : null
  return (
    <Section id={anchor} name="table" tone={block.tone}>
      <div className="wrap">
        <Head heading={block.heading} intro={block.intro} />
        {search}
        {loaded.rows.length ? (
          <p className="table__count">{`${view.total} ${t.tableResults}`}</p>
        ) : null}
        {loaded.capped ? <p className="table__count">{t.tableCapped}</p> : null}
        {view.total ? (
          <>
            <div className="table__scroll">
              <table className="table">
                <caption className="table__caption">{words(block.heading || loaded.table.label)}</caption>
                <thead>
                  <tr>
                    {columns.map((field) => {
                      const on = state.sort === field.name
                      return (
                        <th aria-sort={on ? (state.dir === 'asc' ? 'ascending' : 'descending') : undefined} key={field.name} scope="col">
                          {field.type === 'image' ? (
                            field.label
                          ) : (
                            <a href={href({ dir: on && state.dir === 'asc' ? 'desc' : 'asc', sort: field.name })}>
                              {field.label}
                              {on ? <span aria-hidden="true">{` ${state.dir === 'asc' ? '▲' : '▼'}`}</span> : null}
                            </a>
                          )}
                        </th>
                      )
                    })}
                  </tr>
                </thead>
                <tbody>
                  {view.rows.map((row) => (
                    <tr key={row.id}>
                      {columns.map((field, position) => {
                        const data = row.data[field.name]
                        const empty = data === undefined || data === null || data === ''
                        let content: ReactNode = empty ? '—' : value(field, data)
                        // A link can't sit inside the row's own link, so the first cell shows a web address as plain text.
                        if (detailPage && position === 0) {
                          content = (
                            <a className="table__open" href={`/${detailPage}?row=${row.id}`} title={t.tableOpen}>
                              {empty ? '—' : field.type === 'url' ? String(data) : content}
                            </a>
                          )
                        }
                        return (
                          <td data-label={field.label} key={field.name}>
                            {content}
                          </td>
                        )
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {view.pages > 1 ? (
              <nav aria-label={t.tablePages} className="table__pager">
                {view.page > 1 ? (
                  <a href={href({ page: view.page - 1 })} rel="prev">
                    {t.tablePrev}
                  </a>
                ) : (
                  <span />
                )}
                <span>{`${t.tablePage} ${view.page} ${t.tableOf} ${view.pages}`}</span>
                {view.page < view.pages ? (
                  <a href={href({ page: view.page + 1 })} rel="next">
                    {t.tableNext}
                  </a>
                ) : (
                  <span />
                )}
              </nav>
            ) : null}
          </>
        ) : (
          <p role="status">{loaded.rows.length ? t.tableNoMatches : t.recordsEmpty}</p>
        )}
      </div>
    </Section>
  )
}

/** What the form says after sending: thanks, a full slot, a double booking or a failure. */
function RecordStatus({ anchor, block, context, done, t }: { anchor: string; block: SectionProps['block']; context: NonNullable<SectionProps['context']>; done: string; t: Record<string, string> }) {
  if (context.sent === anchor) return <p role="status">{words(block.sentMessage || done)}</p>
  if (context.error !== anchor) return null
  const why = context.query?.get('why')
  return <p role="alert">{why === 'full' ? t.recordFull : why === 'duplicate' ? t.recordDuplicate : words(block.errorMessage || t.recordFailed)}</p>
}

/** A form that adds a record to one of the owner's tables, such as a booking. */
export function RecordForm({ block, context, tools }: SectionProps) {
  const loaded = context?.records?.get(context.blockIndex)
  if (!context || !tools || !loaded) return null
  const t = tools.words(context.language)
  const path = pathOf(context.pageSlug)
  const anchor = `record-${loaded.table.name}`
  const copy = (
    <div>
      {block.heading ? <h2>{words(block.heading)}</h2> : null}
      <Paragraphs text={block.intro} />
    </div>
  )
  if (!tools.canCreate(loaded.table, { admin: false, customer: context.customer })) {
    if (context.customer || ['owner', 'staff'].includes(loaded.table.write_access)) return null
    return (
      <Section id={anchor} name="form" tone={block.tone}>
        <div className="wrap info">
          {copy}
          <div>
            <LogIn language={context.language} message={t.loginToUse} path={path} tools={tools} />
          </div>
        </div>
      </Section>
    )
  }
  const chosen = block.fields as string[] | undefined
  return (
    <Section id={anchor} name="form" tone={block.tone}>
      <div className="wrap info">
        {copy}
        <div>
          <RecordStatus anchor={anchor} block={block} context={context} done={t.recordSent} t={t} />
          <form action={`/data/${loaded.table.name}`} className="contact-form" method="post">
            <input name="next" type="hidden" value={path} />
            {loaded.table.fields
              .filter((field) => !field.staffOnly && !field.readOnly && (!chosen || chosen.includes(field.name)))
              .map((field) => (
                <RecordInput field={field} fullLabel={t.full} key={field.name} loaded={loaded} />
              ))}
            <Trap />
            <button className="button" type="submit">
              {words(block.buttonLabel || t.recordSend)}
            </button>
          </form>
        </div>
      </div>
    </Section>
  )
}

/** Lets a logged-in customer change or cancel their own records, such as a booking. No scripts, so each record is its own plain form. */
export function Record({ block, context, tools }: SectionProps) {
  const loaded = context?.records?.get(context.blockIndex)
  if (!context || !tools || !loaded) return null
  const t = tools.words(context.language)
  const path = pathOf(context.pageSlug)
  const anchor = `record-${loaded.table.name}`
  const copy = (
    <div>
      {block.heading ? <h2>{words(block.heading)}</h2> : null}
      <Paragraphs text={block.intro} />
    </div>
  )
  if (!context.customer) {
    // Only prompt a login the table could actually let a customer use.
    if (['owner', 'staff'].includes(loaded.table.write_access)) return null
    return (
      <Section id={anchor} name="form" tone={block.tone}>
        <div className="wrap info">
          {copy}
          <div>
            <LogIn language={context.language} message={t.loginToEdit} path={path} tools={tools} />
          </div>
        </div>
      </Section>
    )
  }
  const actor: Actor = { admin: false, customer: context.customer }
  const chosen = block.fields as string[] | undefined
  const usable = (field: DataField) => !field.staffOnly && (!chosen || chosen.includes(field.name))
  return (
    <Section id={anchor} name="form" tone={block.tone}>
      <div className="wrap info">
        {copy}
        <div>
          <RecordStatus anchor={anchor} block={block} context={context} done={t.recordUpdated} t={t} />
          {loaded.rows.length ? (
            loaded.rows.map((row) => {
              const shown = tools.showRecord(loaded.table, row, actor)
              return (
                <div className="record-edit" key={row.id}>
                  <form action={`/data/${loaded.table.name}/${row.id}`} className="contact-form" method="post">
                    <input name="next" type="hidden" value={path} />
                    {/* An unticked box sends nothing, so the form names the boxes it shows. The others keep their value when saved. */}
                    {loaded.table.fields
                      .filter((field) => field.type === 'boolean' && usable(field) && !field.readOnly && !field.setOnce)
                      .map((field) => (
                        <input key={field.name} name="_box" type="hidden" value={field.name} />
                      ))}
                    {/* Staff-only fields never reach this page; read-only and set-once ones show but can't be edited. */}
                    {loaded.table.fields.filter(usable).map((field) =>
                      field.readOnly || field.setOnce ? (
                        shown[field.name] === undefined ? null : (
                          <p className="record-fixed" key={field.name}>
                            <span className="record-fixed__label">{field.label}</span>{' '}
                            <span className="pre-line">
                              <RecordValue field={field} language={context.language} loaded={loaded} tools={tools} value={shown[field.name]} />
                            </span>
                          </p>
                        )
                      ) : (
                        <RecordInput current={shown[field.name]} field={field} fullLabel={t.full} key={field.name} loaded={loaded} />
                      ),
                    )}
                    <button className="button" type="submit">
                      {words(block.buttonLabel || t.recordSave)}
                    </button>
                  </form>
                  {block.allowDelete ? (
                    <form action={`/data/${loaded.table.name}/${row.id}/delete`} method="post">
                      <input name="next" type="hidden" value={path} />
                      <button className="link-button" type="submit">
                        {t.remove}
                      </button>
                    </form>
                  ) : null}
                </div>
              )
            })
          ) : (
            <p>{t.recordsEmpty}</p>
          )}
        </div>
      </div>
    </Section>
  )
}

/** Custom code, shown in its own frame from its own address, because a srcdoc frame would inherit this page's ban on scripts. */
export function Html({ anchor, block, context }: SectionProps) {
  if (!context) return null
  return (
    <Section anchor={anchor} name="html" tone={block.tone}>
      <div className="wrap">
        <iframe className="custom-html" height={Math.min(Math.max(Number(block.height) || 400, 50), 3000)} sandbox="allow-scripts allow-forms" src={`/frame/${context.pageSlug}/${context.blockIndex}`} title={words(block.title || 'Custom section')} />
      </div>
    </Section>
  )
}

/** Each kind of section that shows the site's data, and the component that draws it. */
export const dataSections: { [kind: string]: (props: SectionProps) => ReactNode } = {
  collection: Collection,
  form: Form,
  html: Html,
  record: Record,
  'record-form': RecordForm,
  records: Records,
  table: Table,
}
