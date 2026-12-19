import Icon from './Icon'
import { SOCIAL_LINKS } from '@/lib/site-links'

/** Social icon row inside the hero (home and Project R1). */
export default function HeroSocial() {
  return (
    <nav className="hero__social" aria-label="Social media">
      <ul>
        {SOCIAL_LINKS.map((link) => (
          <li key={link.icon}>
            <a href={link.href} target="_blank" rel="noopener noreferrer" aria-label={link.label}>
              <Icon name={link.icon} className="hero__social-icon" />
            </a>
          </li>
        ))}
      </ul>
    </nav>
  )
}
