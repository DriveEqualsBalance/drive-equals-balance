import ContentCard from '@/components/members/ContentCard'
import PageShell from '@/components/members/PageShell'
import { getForMember, requireMember } from '../_lib/server-api'

export const metadata = { title: 'Members — Drive Equals Balance' }

const PATH = '/members/'

export default async function MembersPage({ searchParams }) {
  const { user } = await requireMember(PATH)
  const { data } = await getForMember('/api/content', PATH)
  const items = Array.isArray(data?.items) ? data.items : []
  // Progress counts only what this member can open: locked items aren't theirs to finish.
  const open = items.filter((item) => !item.locked)
  const done = open.filter((item) => item.completed).length
  // A first-visit greeting. Nothing sets `?welcome=1` today; Neon's `newUserCallbackURL` could.
  const isNew = (await searchParams)?.welcome === '1'
  const greeting = isNew ? 'Welcome' : 'Welcome back'

  return (
    <PageShell currentPage="members" signedIn user={user} width="wide" labelledBy="members-title">
      <header className="member-hero">
        <h1 id="members-title">{user.name ? `${greeting}, ${user.name}` : greeting}</h1>
        <p className="member-hero__lede">
          Lessons, test-route breakdowns and guides for members.
          {isNew
            ? ' Mark each one as complete when you’ve finished it, and your progress shows here.'
            : open.length
              ? ` You’ve completed ${done} of ${open.length}.`
              : ''}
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
          <p className="placeholder">New lessons are on the way. Check back soon.</p>
        )}
      </section>
    </PageShell>
  )
}
