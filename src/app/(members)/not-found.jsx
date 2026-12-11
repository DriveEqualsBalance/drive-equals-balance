import PageShell from '@/components/members/PageShell'
import { membersUrl } from '@/lib/site-urls'
import { getMe } from './_lib/server-api'
import TextLink from '@/components/TextLink'

export default async function MembersNotFound() {
  const me = await getMe()
  return (
    <PageShell currentPage="members" signedIn={Boolean(me.user)} width="narrow" labelledBy="notfound-title">
      <header className="member-hero">
        <p className="member-eyebrow">Members</p>
        <h1 id="notfound-title">We couldn’t find that page</h1>
        <p className="member-hero__lede">
          It may have moved. <TextLink href={membersUrl}>Browse all member content</TextLink>.
        </p>
      </header>
    </PageShell>
  )
}
