import Icon from './Icon'
import { PARTNER_EMAIL } from '@/lib/site-constants'
import { INSTAGRAM_URL, YOUTUBE_URL } from '@/lib/site-links'

/** Partner with Drive Equals Balance: main copy plus aside CTAs (home and Project R1). */
export default function PartnerSection() {
  const partnerEmail = PARTNER_EMAIL
  return (
    <section id="partner" className="section section--spacious section--raised partner" aria-labelledby="partner-heading">
      <div className="split split--aside">
        <div className="split__text">
          <h2 id="partner-heading">Partner with Drive Equals Balance</h2>
          <p className="partner__lede">Let’s collaborate on training, content, and brand partnerships.</p>
          <div className="partner__body">
            <p>
              If you’ve got an idea, a collaboration in mind, or you think there’s a way we could work together,
              I’d love to hear from you. Whether you’re a brand, a training school, or a fellow creator, I’m always
              open to opportunities that bring real value to riders and the community. Reach out and let’s see what
              we can build together.
            </p>
          </div>
        </div>
        <aside className="tile tile--inset" aria-labelledby="partner-contact-heading">
          <h3 id="partner-contact-heading" className="tile__title">
            Get in touch
          </h3>
          <p className="tile__lede">Tell me a bit about your idea.</p>
          <ul className="tile__links">
            <li>
              <a
                href={INSTAGRAM_URL}
                className="tile-link tile-link--instagram"
                target="_blank"
                rel="noopener noreferrer"
              >
                <Icon name="instagram-icon" className="tile-link__icon" />
                <span>Message on Instagram</span>
              </a>
            </li>
            <li>
              <a
                href={YOUTUBE_URL}
                className="tile-link tile-link--youtube"
                target="_blank"
                rel="noopener noreferrer"
              >
                <Icon name="youtube-icon" className="tile-link__icon" />
                <span>YouTube channel</span>
              </a>
            </li>
            {partnerEmail ? (
              <li>
                <a
                  href={`mailto:${partnerEmail}?subject=${encodeURIComponent('Partnership — Drive Equals Balance')}`}
                  className="tile-link tile-link--email"
                  aria-label={`Email ${partnerEmail} about a partnership`}
                >
                  <Icon name="email-icon" className="tile-link__icon" />
                  <span>Email</span>
                </a>
              </li>
            ) : null}
          </ul>
        </aside>
      </div>
    </section>
  )
}
