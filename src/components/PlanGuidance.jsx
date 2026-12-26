'use client'

import { useEffect, useState } from 'react'
import DoneMark from '@/components/DoneMark'
import TextLink from '@/components/TextLink'
import Dialog from '@/components/members/Dialog'
import { guideKey } from '@/lib/pass-plan-progress'
import { passPlanUrl } from '@/lib/site-urls'
import { itemRefs, refsOf, sources } from '@/lib/test-feedback-sources'

/**
 * The official guidance of a Pass Plan area: its links, the overlay that shows a gov.uk excerpt
 * (opening it counts as read) and the licence line. Shared by the Pass Plan (TestPlanner) and the
 * courses (Course).
 */

const OGL_URL = 'https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/'

/** The guidance refs shown for an item (unknown sources skipped). */
export const refsFor = (item) => refsOf(item).filter((ref) => ref && sources[ref.source])

/** Official guidance links, each labelled with the document it comes from (right column).
 *  Each opens the overlay (SourceDialog); the overlay has the button to the full page. */
export function SourceLinks({ item, onOpen, done }) {
  const refs = refsOf(item).map((ref, index) => ({ ref, index })).filter(({ ref }) => ref && sources[ref.source])
  if (!refs.length) return null
  const headingId = `src-${item.id}`
  return (
    <div className="plan-item__sources">
      <strong id={headingId} className="plan-item__sources-title">
        Official guidance
      </strong>
      <ul aria-labelledby={headingId}>
        {refs.map(({ ref, index }) => (
          <li key={`${ref.source}-${ref.label}-${ref.url}`} className="plan-source">
            <span className="plan-source__from" aria-hidden="true">
              {sources[ref.source].shortName}
            </span>
            <button
              type="button"
              className="link plan-source__link"
              aria-haspopup="dialog"
              data-href={ref.url}
              onClick={() => onOpen({ itemId: item.refsId ?? item.id, index })}
            >
              <span className="visually-hidden">{sources[ref.source].shortName}: </span>
              {ref.label}
            </button>
            {done.has(guideKey(ref)) ? <DoneMark label="Read" /> : null}
          </li>
        ))}
      </ul>
    </div>
  )
}

const isPdf = (url) => new URL(url).pathname.endsWith('.pdf')

/** What to say about a PDF ref, which has no section to show. */
function pdfNote(ref) {
  const page = new URL(ref.url).hash.match(/page=(\d+)/)?.[1]
  if (ref.source === 'report') {
    return `This fault is marked in the “${ref.label}” box of the DVSA motorcycle Module 2 test report (form MC-Mod2). The form is a two-page PDF, so it opens in its own tab.`
  }
  return `${ref.label} in the National standard for riding mopeds and motorcycles, which sets out what a safe rider must be able to do and understand. The standard is a PDF, so it opens in its own tab${page ? ` at page ${page}` : ''}.`
}

/** Excerpts already loaded this visit, by "itemId:index". */
const excerptCache = new Map()

/** The overlay for one "Official guidance" link: the gov.uk section, or a note for PDFs. */
export function SourceDialog({ target, onClose }) {
  const ref = target ? itemRefs[target.itemId]?.[target.index] : null
  const key = target ? `${target.itemId}:${target.index}` : ''
  const [loaded, setLoaded] = useState({ key: '', excerpt: null, failed: false })

  useEffect(() => {
    if (!ref || ref.forYou || isPdf(ref.url) || excerptCache.has(key)) return undefined
    const controller = new AbortController()
    const url = `${passPlanUrl}excerpt/?item=${encodeURIComponent(target.itemId)}&ref=${target.index}`
    fetch(url, { signal: controller.signal })
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error(String(response.status)))))
      .then((excerpt) => {
        excerptCache.set(key, excerpt)
        setLoaded({ key, excerpt, failed: false })
      })
      .catch((error) => {
        if (error.name !== 'AbortError') setLoaded({ key, excerpt: null, failed: true })
      })
    return () => controller.abort()
  }, [ref, key, target])

  const source = ref ? sources[ref.source] : null
  const pdf = ref ? isPdf(ref.url) : false
  const excerpt = excerptCache.get(key) ?? (loaded.key === key ? loaded.excerpt : null)
  const failed = loaded.key === key && loaded.failed
  const loading = Boolean(ref) && !ref.forYou && !pdf && !excerpt && !failed

  return (
    <Dialog
      open={Boolean(ref)}
      onClose={onClose}
      labelledBy="source-dialog-title"
      initialFocusId="source-dialog-close"
      className="source-dialog"
      closeOnBackdrop
    >
      {ref ? (
        <div className="source-dialog__inner">
          <header className="source-dialog__head">
            <div>
              <p className="source-dialog__from">{source.name}</p>
              <h2 id="source-dialog-title">{ref.label}</h2>
              {excerpt?.pageTitle ? <p className="source-dialog__page">From “{excerpt.pageTitle}” on gov.uk</p> : null}
            </div>
            <button type="button" id="source-dialog-close" className="source-dialog__close" onClick={onClose}>
              <span aria-hidden="true">×</span>
              <span className="visually-hidden">Close</span>
            </button>
          </header>

          <div className="source-dialog__body" tabIndex={0} aria-busy={loading} aria-label={`${ref.label}, excerpt`}>
            {pdf ? <p>{pdfNote(ref)}</p> : null}
            {ref.forYou ? (
              <div className="source-excerpt">
                <p>{ref.source === 'hc' ? 'The main points for your bike:' : 'This is written for instructors. Here’s what it means for you:'}</p>
                <ul>
                  {ref.forYou.map((point) => (
                    <li key={point}>{point}</li>
                  ))}
                </ul>
              </div>
            ) : null}
            {loading ? <p className="source-dialog__status">Loading this section from gov.uk…</p> : null}
            {failed ? (
              <p className="source-dialog__status">
                We couldn’t load this section from gov.uk just now. You can still read it on gov.uk.
              </p>
            ) : null}
            {excerpt ? (
              <>
                <div className="source-excerpt" dangerouslySetInnerHTML={{ __html: excerpt.html }} />
                {excerpt.truncated ? (
                  <p className="source-dialog__status">This section continues on gov.uk.</p>
                ) : null}
              </>
            ) : null}
          </div>

          <footer className="source-dialog__foot">
            {/* Reading it here is the point, so "Done" leads; gov.uk is there for the full page. */}
            <div className="source-dialog__actions">
              <button type="button" className="button button--primary" onClick={onClose}>
                Done
              </button>
              <TextLink href={ref.url} external>
                {pdf ? 'Open the PDF' : 'Read it on gov.uk'}
              </TextLink>
            </div>
            <p className="source-dialog__licence">
              {ref.forYou ? 'Our summary. The latest version is on gov.uk. ' : pdf ? '' : 'Excerpt from gov.uk, which has the latest version. '}Contains public sector information
              licensed under the{' '}
              <TextLink href={OGL_URL} external>
                Open Government Licence v3.0
              </TextLink>
              .
            </p>
          </footer>
        </div>
      ) : null}
    </Dialog>
  )
}

/** The licence line for the gov.uk guidance links. */
export function GuidanceAttribution() {
  return (
    <p className="plan-attribution">
      Official guidance links go to gov.uk. Contains public sector information licensed under the{' '}
      <TextLink href={OGL_URL} external>
        Open Government Licence v3.0
      </TextLink>
      . © Crown copyright.
    </p>
  )
}
