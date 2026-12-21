/**
 * The Alpha or Beta tag for a feature's stage (src/lib/course-list.js); nothing for a finished one.
 * @param {{ stage?: 'alpha' | 'beta' }} props
 */
export default function StageBadge({ stage }) {
  if (stage === 'alpha') return <span className="badge badge--small badge--alpha">Alpha</span>
  if (stage === 'beta') return <span className="badge badge--small badge--beta">Beta</span>
  return null
}
