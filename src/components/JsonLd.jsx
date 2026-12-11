/**
 * Structured data for search engines (schema.org JSON-LD). `<` is escaped so text in the data can't
 * close the script tag. The script isn't executed, so the CSP doesn't apply to it.
 */
export default function JsonLd({ data }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify({ '@context': 'https://schema.org', ...data }).replace(/</g, '\\u003c') }}
    />
  )
}
