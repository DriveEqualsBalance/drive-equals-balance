import CookieSettingsButton from './CookieSettingsButton'
import Icon from './Icon'
import PublicHomeLink from './PublicHomeLink'
import { PARTNER_EMAIL } from '@/lib/site-constants'
import { SOCIAL_LINKS } from '@/lib/site-links'
import { SPONSORS } from '@/lib/sponsors'
import { homeUrl, privacyUrl, termsUrl } from '@/lib/site-urls'

/**
 * Shared site footer.
 * @param {{ currentPage: string, analytics?: boolean }} props Subpages get a Home link in the meta line.
 * `analytics`: set only on (site) pages, the ones whose layout has <ConsentBanner>; adds "Cookie settings".
 */
export default function SiteFooter({ currentPage, analytics = false }) {
  const partnerEmail = PARTNER_EMAIL
  const innerClass = `site-footer__inner${partnerEmail ? ' site-footer__inner--three-cols' : ''}`

  return (
    <footer className="site-footer">
      <div className={innerClass}>
        <section className="site-footer__block" aria-labelledby="footer-partners-heading">
          <h2 id="footer-partners-heading">Partners</h2>
          <div className="site-footer__partner-links">
            {SPONSORS.map((partner) => (
              <a
                key={partner.href}
                href={partner.href}
                className="site-footer__partner-link"
                target="_blank"
                rel="noopener noreferrer"
              >
                {partner.name}
              </a>
            ))}
            <PublicHomeLink hash="#partner" className="site-footer__collab-link">
              Partner with Drive Equals Balance
            </PublicHomeLink>
          </div>
        </section>
        <section className="site-footer__block site-footer__block--social" aria-labelledby="footer-social-heading">
          <h2 id="footer-social-heading">Social</h2>
          <ul className="site-footer__social-list">
            {SOCIAL_LINKS.map((social) => (
              <li key={social.href}>
                <a href={social.href} className="site-footer__social-link" target="_blank" rel="noopener noreferrer">
                  <Icon name={social.icon} className="site-footer__social-icon" />
                  <span>{social.label}</span>
                </a>
              </li>
            ))}
          </ul>
        </section>
        {partnerEmail ? (
          <section
            className="site-footer__block site-footer__block--contact"
            aria-labelledby="footer-contact-heading"
          >
            <h2 id="footer-contact-heading">Contact</h2>
            <a href={`mailto:${partnerEmail}`} className="site-footer__contact-link">
              <Icon name="email-icon" className="site-footer__contact-icon" />
              <span className="site-footer__contact-email">{partnerEmail}</span>
            </a>
          </section>
        ) : null}
      </div>
      <p className="site-footer__meta">
        © Drive Equals Balance
        {' · '}
        <a
          href={privacyUrl}
          className="site-footer__home-link"
          aria-current={currentPage === 'privacy' ? 'page' : undefined}
        >
          Privacy
        </a>
        {' · '}
        <a
          href={termsUrl}
          className="site-footer__home-link"
          aria-current={currentPage === 'terms' ? 'page' : undefined}
        >
          Terms
        </a>
        {analytics ? (
          <>
            {' · '}
            <CookieSettingsButton className="site-footer__home-link" />
          </>
        ) : null}
        {currentPage === 'home' ? null : (
          <>
            {' · '}
            <a href={homeUrl} className="site-footer__home-link">
              Home
            </a>
          </>
        )}
      </p>
    </footer>
  )
}
