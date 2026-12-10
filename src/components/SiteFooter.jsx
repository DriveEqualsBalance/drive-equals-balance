import Icon from './Icon'
import { PARTNER_EMAIL } from '@/lib/site-constants'
import { homeUrl } from '@/lib/site-urls'

const partners = [
  { href: 'https://passmastersmct.co.uk/', name: 'Pass Masters Motorcycle Training' },
  { href: 'https://www.rncmotorcycles.co.uk/', name: 'RNC Motorcycles' },
  { href: 'https://www.macna.com/en', name: 'MACNA' },
  { href: 'https://chigee.com/', name: 'Chigee' },
]

const socials = [
  { href: 'https://www.youtube.com/@driveequalsbalance', icon: 'youtube-icon', label: 'YouTube' },
  { href: 'https://www.instagram.com/drive.equals.balance', icon: 'instagram-icon', label: 'Instagram' },
  {
    href: 'https://www.youtube.com/@driveequalsbalance?sub_confirmation=1',
    icon: 'subscribe-icon',
    label: 'Subscribe on YouTube',
  },
]

/**
 * Shared site footer.
 * @param {{ currentPage: 'home' | 'project-r1' | 'test-plan' }} props Subpages get a Home link in the meta line.
 */
export default function SiteFooter({ currentPage }) {
  const partnerEmail = PARTNER_EMAIL
  const innerClass = `site-footer__inner${partnerEmail ? ' site-footer__inner--three-cols' : ''}`

  return (
    <footer className="site-footer">
      <div className={innerClass}>
        <section className="site-footer__block" aria-labelledby="footer-partners-heading">
          <h2 id="footer-partners-heading">Partners</h2>
          <div className="site-footer__partner-links">
            {partners.map((partner) => (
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
            <a href={`${homeUrl}#partner`} className="site-footer__collab-link">
              Partner with Drive Equals Balance
            </a>
          </div>
        </section>
        <section className="site-footer__block site-footer__block--social" aria-labelledby="footer-social-heading">
          <h2 id="footer-social-heading">Social</h2>
          <ul className="site-footer__social-list">
            {socials.map((social) => (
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
      {currentPage === 'home' ? (
        <p className="site-footer__meta">© Drive Equals Balance</p>
      ) : (
        <p className="site-footer__meta">
          © Drive Equals Balance ·{' '}
          <a href={homeUrl} className="site-footer__home-link">
            Home
          </a>
        </p>
      )}
    </footer>
  )
}
