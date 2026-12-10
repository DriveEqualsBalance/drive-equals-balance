import { contentUrl } from '@/lib/site-urls'
import { kindLabels, tierLabel } from './content-labels'

/**
 * One catalogue item (ContentSummary). Locked items show their title and summary but no link.
 * @param {{ item: { slug: string, title: string, summary?: string, kind: string, requiredTier: string, locked: boolean, completed: boolean } }} props
 */
export default function ContentCard({ item }) {
  const titleId = `content-${item.slug}`
  const meta = (
    <p className="content-card__meta">
      <span className="content-card__kind">{kindLabels[item.kind] || 'Lesson'}</span>
      {item.locked ? <span className="content-card__badge content-card__badge--locked">{tierLabel(item.requiredTier)}</span> : null}
      {item.completed ? <span className="content-card__badge content-card__badge--done">Completed</span> : null}
    </p>
  )
  return (
    <article className={`content-card${item.locked ? ' content-card--locked' : ''}`} aria-labelledby={titleId}>
      {meta}
      <h3 id={titleId} className="content-card__title">
        {item.locked ? item.title : <a href={contentUrl(item.slug)}>{item.title}</a>}
      </h3>
      {item.summary ? <p className="content-card__summary">{item.summary}</p> : null}
      {item.locked ? (
        <p className="content-card__note">For {tierLabel(item.requiredTier).toLowerCase()} members.</p>
      ) : null}
    </article>
  )
}
