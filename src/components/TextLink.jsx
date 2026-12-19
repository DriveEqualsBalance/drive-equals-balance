/**
 * A text link (.link, src/styles/components/link.css). Use .button for actions styled as buttons.
 *
 * @param {object} props
 * @param {string} props.href
 * @param {boolean} [props.external] opens in a new tab with rel="noopener noreferrer" and tells
 *   screen reader users so ("opens in new tab" is visually hidden)
 * @param {'standalone'} [props.variant] a link on its own line rather than inside a sentence
 * @param {string} [props.className] extra classes for layout hooks
 */
export default function TextLink({ href, external = false, variant, className, children, ...rest }) {
  const classes = ['link', variant && `link--${variant}`, className].filter(Boolean).join(' ')
  const newTab = external ? { target: '_blank', rel: 'noopener noreferrer' } : {}
  return (
    <a href={href} className={classes} {...newTab} {...rest}>
      {children}
      {external ? <span className="visually-hidden"> (opens in new tab)</span> : null}
    </a>
  )
}
