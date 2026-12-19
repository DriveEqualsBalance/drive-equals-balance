/**
 * The only place member content is rendered as HTML: article bodies that Go has already rendered
 * from Markdown with raw HTML off and passed through an allowlist sanitiser (bluemonday), as
 * spec §7.4 and members-api.md require. The strict nonce CSP on member pages is the second layer:
 * even if a script tag slipped through, it would not run.
 * @param {{ html: string, className?: string }} props
 */
export default function SanitizedHtml({ html, className }) {
  return <div className={className} dangerouslySetInnerHTML={{ __html: html }} />
}
