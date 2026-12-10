import ContentCard from '@/components/members/ContentCard'
import PageShell from '@/components/members/PageShell'
import { getForMember, requireMember } from '../_lib/server-api'

export const metadata = { title: 'Members — Drive Equals Balance' }

const PATH = '/members/'

export default async function MembersPage() {
  const { user } = await requireMember(PATH)
  const { data } = await getForMember('/api/content', PATH)
  const items = Array.isArray(data?.items) ? data.items : []
  const done = items.filter((item) => item.completed).length

  return (
    <PageShell currentPage="members" signedIn width="wide" labelledBy="members-title">
      <header className="member-hero">
        <p className="member-eyebrow">Members</p>
        <h1 id="members-title">{user.name ? `Welcome back, ${user.name}` : 'Welcome back'}</h1>
        <p className="member-hero__lede">
          Lessons, test-route breakdowns and guides for members.
          {items.length ? ` You’ve completed ${done} of ${items.length}.` : ''}
        </p>
      </header>
      <section className="member-catalogue" aria-labelledby="catalogue-title">
        <h2 id="catalogue-title" className="visually-hidden">
          Member content
        </h2>
        {items.length ? (
          <ul className="member-catalogue__list">
            {items.map((item) => (
              <li key={item.slug}>
                <ContentCard item={item} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="member-empty">New lessons are on the way. Check back soon.</p>
        )}
      </section>
    </PageShell>
  )
}
