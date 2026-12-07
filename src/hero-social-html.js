const NEW_TAB = ' (opens in a new tab)'

/**
 * Hero social icon links (bottom-right of the hero on home and Project R1).
 * Icon-only links, so the new-tab cue goes in the aria-label.
 * @param {string} assetBase import.meta.env.BASE_URL
 */
export function getHeroSocialHtml(assetBase) {
  const links = [
    { href: 'https://www.youtube.com/@driveequalsbalance', label: 'YouTube', icon: 'youtube-icon' },
    { href: 'https://www.instagram.com/drive.equals.balance', label: 'Instagram', icon: 'instagram-icon' },
    {
      href: 'https://www.youtube.com/@driveequalsbalance?sub_confirmation=1',
      label: 'Subscribe on YouTube',
      icon: 'subscribe-icon',
    },
  ]
  return `<nav class="hero-social" aria-label="Social media">
    <ul>${links
      .map(
        ({ href, label, icon }) => `
      <li>
        <a href="${href}" target="_blank" rel="noopener noreferrer" aria-label="${label}${NEW_TAB}">
          <svg class="hero-social__icon" role="presentation" aria-hidden="true"><use href="${assetBase}icons.svg#${icon}"></use></svg>
        </a>
      </li>`
      )
      .join('')}
    </ul>
  </nav>`
}
