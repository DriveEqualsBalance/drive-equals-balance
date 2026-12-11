import MarkCompleteButton from '@/components/members/MarkCompleteButton'
import PageShell from '@/components/members/PageShell'
import SanitizedHtml from '@/components/members/SanitizedHtml'
import { kindLabels, tierLabel } from '@/components/members/content-labels'
import { membersUrl } from '@/lib/site-urls'
import { apiGet, getForMember, requireMember } from '../../_lib/server-api'
import TextLink from '@/components/TextLink'

export async function generateMetadata({ params }) {
  const { slug } = await params
  const { status, data } = await apiGet(`/api/content/${encodeURIComponent(slug)}`)
  const title = status === 200 && data?.item?.title ? data.item.title : 'Member content'
  return { title: `${title} — Drive Equals Balance` }
}

const MEDIA_LABELS = { video: 'video', download: 'download', audio: 'audio' }

export default async function ContentPage({ params }) {
  const { slug } = await params
  const path = `/members/${encodeURIComponent(slug)}/`
  await requireMember(path)
  const { status, data } = await getForMember(`/api/content/${encodeURIComponent(slug)}`, path)

  if (status === 403) {
    return (
      <PageShell currentPage="members" signedIn width="narrow" labelledBy="content-title">
        <BackLink />
        <header className="member-hero member-hero--left">
          <p className="member-eyebrow">{tierLabel(data?.requiredTier)} content</p>
          <h1 id="content-title">This one is for {tierLabel(data?.requiredTier)} members</h1>
          <p className="member-hero__lede">
            Your membership doesn’t include it yet. Premium membership isn’t available at the moment.
          </p>
        </header>
      </PageShell>
    )
  }

  const item = data?.item || {}
  const media = item.media
  return (
    <PageShell currentPage="members" signedIn width="narrow" labelledBy="content-title">
      <BackLink />
      <article className="member-article" aria-labelledby="content-title">
        <header className="member-hero member-hero--left">
          <p className="member-eyebrow">{kindLabels[item.kind] || 'Lesson'}</p>
          <h1 id="content-title">{item.title}</h1>
          {item.summary ? <p className="member-hero__lede">{item.summary}</p> : null}
        </header>
        {media ? (
          <div className="placeholder placeholder--media member-media" role="note">
            <p>
              {media.available
                ? `This ${MEDIA_LABELS[media.type] || 'file'} will play here.`
                : `The ${MEDIA_LABELS[media.type] || 'media'} for this lesson is coming soon.`}
            </p>
          </div>
        ) : null}
        {item.bodyHtml ? <SanitizedHtml html={item.bodyHtml} className="member-article__body" /> : null}
        <MarkCompleteButton slug={item.slug || slug} completed={item.completed} />
      </article>
    </PageShell>
  )
}

function BackLink() {
  return (
    <p className="member-back">
      <TextLink href={membersUrl}>
        <span aria-hidden="true">← </span>All member content
      </TextLink>
    </p>
  )
}
