import Icon from './Icon'

const links = [
  { href: 'https://www.youtube.com/@driveequalsbalance', label: 'YouTube', icon: 'youtube-icon' },
  { href: 'https://www.instagram.com/drive.equals.balance', label: 'Instagram', icon: 'instagram-icon' },
  {
    href: 'https://www.youtube.com/@driveequalsbalance?sub_confirmation=1',
    label: 'Subscribe on YouTube',
    icon: 'subscribe-icon',
  },
]

/** Social icon row inside the hero (home and Project R1). */
export default function HeroSocial() {
  return (
    <nav className="hero-social" aria-label="Social media">
      <ul>
        {links.map((link) => (
          <li key={link.icon}>
            <a href={link.href} target="_blank" rel="noopener noreferrer" aria-label={link.label}>
              <Icon name={link.icon} className="hero-social__icon" />
            </a>
          </li>
        ))}
      </ul>
    </nav>
  )
}
