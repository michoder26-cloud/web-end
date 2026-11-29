import type { ReactNode } from 'react'
import type { PageFrame } from './types'

/** The header, footer and the shop's tab bar of every page, drawn from what the Worker worked out for this page. */

/** A line icon, drawn with the text's colour. Screen readers skip it: the link beside it has the words. */
function Icon({ children }: { children: ReactNode }) {
  return (
    <svg aria-hidden="true" fill="none" height="22" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" viewBox="0 0 24 24" width="22">
      {children}
    </svg>
  )
}

const Bag = () => (
  <Icon>
    <path d="M6 8h12l1 12H5L6 8Z" />
    <path d="M9 8V6a3 3 0 0 1 6 0v2" />
  </Icon>
)
const Grid = () => (
  <Icon>
    <rect height="7" rx="1.5" width="7" x="4" y="4" />
    <rect height="7" rx="1.5" width="7" x="13" y="4" />
    <rect height="7" rx="1.5" width="7" x="4" y="13" />
    <rect height="7" rx="1.5" width="7" x="13" y="13" />
  </Icon>
)
const House = () => (
  <Icon>
    <path d="m4 11 8-7 8 7v9h-5v-6H9v6H4v-9Z" />
  </Icon>
)
const Person = () => (
  <Icon>
    <circle cx="12" cy="8" r="4" />
    <path d="M4 21c1-5 4-7 8-7s7 2 8 7" />
  </Icon>
)

const MenuLinks = ({ frame }: { frame: PageFrame }) => (
  <>
    {frame.links.map((item, index) => (
      <a href={item.href} key={index}>
        {item.label}
      </a>
    ))}
  </>
)

/** The site's name, the menu, other languages, a header button, and the cart and account links when they are on. */
export function SiteHeader({ frame }: { frame: PageFrame }) {
  const accountName = frame.customer ? frame.words.account : frame.words.logIn
  const cartName = `${frame.words.cart}${frame.cartCount ? ` (${frame.cartCount})` : ''}`
  // The boutique look shows the bag and the account as icons, as brand shops do. Their names stay for screen readers.
  const account = frame.accounts ? (
    <a aria-label={frame.quiet ? accountName : undefined} className={`site-account${frame.quiet ? ' site-icon' : ''}`} href={frame.customer ? '/account' : '/login'}>
      {frame.quiet ? <Person /> : accountName}
    </a>
  ) : null
  const cart = frame.cart ? (
    <a aria-label={frame.quiet ? cartName : undefined} className={`site-account${frame.quiet ? ' site-icon' : ''}`} href="/cart">
      {frame.quiet ? (
        <>
          <Bag />
          {frame.cartCount ? <span className="site-icon__count">{frame.cartCount}</span> : null}
        </>
      ) : (
        cartName
      )}
    </a>
  ) : null
  const hasNav = frame.links.length || (!frame.quiet && (cart || account))
  return (
    <header className="site-header">
      <div className="wrap site-header__inner">
        <a className="site-name" href="/">
          {frame.name}
        </a>
        {hasNav ? (
          <nav aria-label="Main">
            <MenuLinks frame={frame} />
            {frame.quiet ? null : (
              <>
                {cart}
                {account}
              </>
            )}
          </nav>
        ) : null}
        {frame.languages.map((one) => (
          <a className="site-lang" href={one.href} hrefLang={one.code} key={one.code} lang={one.code}>
            {one.name}
          </a>
        ))}
        {!frame.quiet && frame.headerButton ? (
          <a className="button button--small" href={frame.headerButton.href}>
            {frame.headerButton.label}
          </a>
        ) : null}
        {frame.quiet && (cart || account) ? (
          <div className="site-icons">
            {account}
            {cart}
          </div>
        ) : null}
      </div>
    </header>
  )
}

/** The site's name and words, the menu again, how to reach the owner, and the credit line. */
export function SiteFooter({ frame }: { frame: PageFrame }) {
  return (
    <footer className="site-footer">
      <div className="wrap">
        <div className="site-footer__grid">
          <div>
            <p className="site-footer__name">{frame.name}</p>
            {frame.tagline ? <p>{frame.tagline}</p> : null}
            {frame.footerText ? <p className="pre-line">{frame.footerText}</p> : null}
          </div>
          {frame.links.length ? (
            <nav aria-label="Footer">
              <MenuLinks frame={frame} />
            </nav>
          ) : null}
          {frame.email || frame.phone || frame.address ? (
            <address>
              {frame.address ? <p className="pre-line">{frame.address}</p> : null}
              {frame.phone ? <a href={`tel:${frame.phone.replace(/[^\d+]/g, '')}`}>{frame.phone}</a> : null}
              {frame.email ? <a href={`mailto:${frame.email}`}>{frame.email}</a> : null}
            </address>
          ) : null}
        </div>
        <p className="site-credit">
          {'Made with '}
          <a href={frame.repository}>web-end</a>
          {', free and open source.'}
        </p>
      </div>
    </footer>
  )
}

/** The bar of tabs at the bottom of a phone screen, for shops: home, products, the bag and the account. */
export function TabBar({ frame }: { frame: PageFrame }) {
  if (!frame.cart) return null
  return (
    <nav aria-label={frame.words.home} className="tab-bar">
      <a href="/">
        <House />
        <span>{frame.words.home}</span>
      </a>
      <a href={frame.productsHref}>
        <Grid />
        <span>{frame.words.products}</span>
      </a>
      <a href="/cart">
        <Bag />
        <span>{`${frame.words.cart}${frame.cartCount ? ` (${frame.cartCount})` : ''}`}</span>
      </a>
      {frame.accounts ? (
        <a href={frame.customer ? '/account' : '/login'}>
          <Person />
          <span>{frame.customer ? frame.words.account : frame.words.logIn}</span>
        </a>
      ) : null}
    </nav>
  )
}
