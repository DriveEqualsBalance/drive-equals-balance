/**
 * Server only: the excerpt shown in the /pass-plan/ "Official guidance" overlay.
 *
 * gov.uk won't be framed (X-Frame-Options / frame-ancestors), so instead of an iframe we read the
 * page from gov.uk's public Content API (https://www.gov.uk/api/content/<path>), cut out the
 * section the ref's #fragment points at, and sanitise it. Only refs listed in
 * test-feedback-sources.js can be fetched: the caller passes an item id and an index, never a URL.
 * Content is public sector information under the Open Government Licence v3.0; the overlay
 * credits it and links to the live page.
 */
import sanitizeHtml from 'sanitize-html'
import { itemRefs } from './test-feedback-sources'

const GOVUK = 'https://www.gov.uk'
const IMAGE_HOSTS = new Set(['www.gov.uk', 'assets.publishing.service.gov.uk', 'assets.digital.cabinet-office.gov.uk'])
/** Refresh from gov.uk at most once a day. */
export const REVALIDATE_SECONDS = 86400
/** A section longer than this is cut at a block boundary; the overlay links to the full page. */
const MAX_HTML = 30000

/**
 * @param {string} itemId
 * @param {number} index
 * @returns {import('./test-feedback-sources').SourceRef | null}
 */
export function findRef(itemId, index) {
  if (!Object.hasOwn(itemRefs, itemId) || !Number.isInteger(index) || index < 0) return null
  return itemRefs[itemId][index] ?? null
}

/** True for gov.uk HTML pages, which the Content API serves; false for PDFs and anything else. */
export function isGovukPage(url) {
  const parsed = new URL(url)
  return parsed.origin === GOVUK && !parsed.pathname.endsWith('.pdf')
}

/**
 * @param {import('./test-feedback-sources').SourceRef} ref
 * @returns {Promise<{ html: string, pageTitle: string, updatedAt: string | null, truncated: boolean }>}
 */
export async function fetchExcerpt(ref) {
  const pageUrl = new URL(ref.url)
  const response = await fetch(`${GOVUK}/api/content${pageUrl.pathname}`, {
    headers: { accept: 'application/json' },
    next: { revalidate: REVALIDATE_SECONDS },
    signal: AbortSignal.timeout(8000),
  })
  if (!response.ok) throw new Error(`gov.uk content API ${response.status}`)
  const data = await response.json()
  const body = data?.details?.body
  if (typeof body !== 'string' || !body) throw new Error('gov.uk content API: no body')

  const fragment = decodeURIComponent(pageUrl.hash.slice(1))
  const section = ruleNumbers(ref).length > 1 ? sliceRules(body, ruleNumbers(ref)) : fragment ? sliceSection(body, fragment) : sliceIntro(body)
  if (!section) throw new Error(`section #${fragment} not found`)

  const { html, truncated } = limit(section)
  return {
    html: clean(html, `${GOVUK}${pageUrl.pathname}`),
    pageTitle: typeof data.title === 'string' ? data.title : '',
    updatedAt: typeof data.public_updated_at === 'string' ? data.public_updated_at : null,
    truncated,
  }
}

const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/**
 * The content under the heading with this id, up to the next heading of the same or a higher
 * level. The heading itself is left out: the overlay shows the ref's label as its title.
 * gov.uk bodies (govspeak) keep headings at the top level, so slicing the string is safe; the
 * sanitiser closes anything left open.
 */
export function sliceSection(html, id) {
  const bounds = sectionBounds(html, id)
  return bounds ? html.slice(bounds.contentStart, bounds.end).trim() || null : null
}

/** Where a heading starts, where its content starts, and where its section ends. */
function sectionBounds(html, id) {
  const heading = new RegExp(`<h([1-6])\\b[^>]*\\bid="${escapeRegExp(id)}"[^>]*>[\\s\\S]*?</h\\1>`, 'i').exec(html)
  if (!heading) return null
  const contentStart = heading.index + heading[0].length
  const next = new RegExp(`<h[1-${heading[1]}]\\b`, 'i').exec(html.slice(contentStart))
  return { start: heading.index, contentStart, end: next ? contentStart + next.index : html.length }
}

/**
 * Highway Code refs that name several rules ("Rules 184–186", "Rules 239 and 243"): the rule
 * numbers to show. One rule, or any other source, gives [] or a single number.
 */
export function ruleNumbers(ref) {
  if (ref.source !== 'hc') return []
  const match = /^Rules?\s+(\d+)(?:\s*[–-]\s*(\d+)|\s+and\s+(\d+))?/.exec(ref.label)
  if (!match) return []
  const first = Number(match[1])
  if (match[2]) {
    const last = Number(match[2])
    return last > first && last - first < 20 ? Array.from({ length: last - first + 1 }, (_, i) => first + i) : [first]
  }
  return match[3] ? [first, Number(match[3])] : [first]
}

/**
 * Several rules, each with its own "Rule N" heading so the reader can tell them apart, along
 * with the pictures and captions that follow each one. A run of consecutive rules is one slice
 * (keeping any section heading between them); separate rules are joined.
 */
export function sliceRules(html, numbers) {
  const parts = []
  let run = null
  for (const number of numbers) {
    const bounds = sectionBounds(html, `rule${number}`)
    if (!bounds) continue
    if (run && number === run.last + 1) {
      run.end = bounds.end
    } else {
      if (run) parts.push(html.slice(run.start, run.end))
      run = { start: bounds.start, end: bounds.end }
    }
    run.last = number
  }
  if (run) parts.push(html.slice(run.start, run.end))
  return parts.join('\n').trim() || null
}

/**
 * No fragment: the whole page (these are short reference pages, such as the Highway Code's road
 * markings diagrams), minus the "Download … (PDF)" line gov.uk puts first.
 */
export function sliceIntro(html) {
  return html.replace(/<div class="form-download">[\s\S]*?<\/div>/i, '').trim() || null
}

/** Cut an over-long section after the last complete top-level block that fits. */
function limit(html) {
  if (html.length <= MAX_HTML) return { html, truncated: false }
  const cut = html.slice(0, MAX_HTML)
  const end = Math.max(cut.lastIndexOf('</p>'), cut.lastIndexOf('</ul>'), cut.lastIndexOf('</ol>'), cut.lastIndexOf('</table>'))
  return { html: end > 0 ? cut.slice(0, end) : cut, truncated: true }
}

/** The overlay's title is an h2, so gov.uk's h2–h5 move down one level. */
const demote = (to) => (tagName, attribs) => ({ tagName: to, attribs })

function absolute(href, pageUrl) {
  try {
    return new URL(href, href.startsWith('#') ? pageUrl : GOVUK).toString()
  } catch {
    return ''
  }
}

/** Sanitise gov.uk HTML for the overlay: text, lists, tables, links (new tab) and gov.uk images. */
export function clean(html, pageUrl) {
  return sanitizeHtml(html, {
    allowedTags: [
      'h3', 'h4', 'h5', 'h6', 'p', 'ul', 'ol', 'li', 'strong', 'em', 'b', 'i', 'a', 'br', 'abbr',
      'blockquote', 'table', 'caption', 'thead', 'tbody', 'tr', 'th', 'td', 'figure', 'figcaption', 'img',
    ],
    allowedAttributes: {
      a: ['href', 'target', 'rel'],
      img: ['src', 'alt', 'width', 'height', 'loading', 'decoding'],
      abbr: ['title'],
      th: ['scope', 'colspan', 'rowspan'],
      td: ['colspan', 'rowspan'],
    },
    allowedSchemes: ['https', 'mailto'],
    allowedSchemesAppliedToAttributes: ['href', 'src'],
    allowProtocolRelative: false,
    transformTags: {
      h2: demote('h3'),
      h3: demote('h4'),
      h4: demote('h5'),
      h5: demote('h6'),
      a: (tagName, attribs) => {
        const href = attribs.href ? absolute(attribs.href, pageUrl) : ''
        return href
          ? { tagName, attribs: { href, target: '_blank', rel: 'noopener noreferrer' } }
          : { tagName: 'span', attribs: {} }
      },
      img: (tagName, attribs) => {
        const src = attribs.src ? absolute(attribs.src, pageUrl) : ''
        const host = src ? new URL(src).hostname : ''
        return {
          tagName,
          attribs: IMAGE_HOSTS.has(host)
            ? { src, alt: attribs.alt ?? '', width: attribs.width, height: attribs.height, loading: 'lazy', decoding: 'async' }
            : {},
        }
      },
    },
    // Images from anywhere but gov.uk lose their src above; drop them entirely.
    exclusiveFilter: (frame) => frame.tag === 'img' && !frame.attribs.src,
  })
}
