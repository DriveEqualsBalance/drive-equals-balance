import PageShell from '@/components/members/PageShell'
import CourseCards from '@/components/members/CourseSummary'
import PassPlanSummary from '@/components/members/PassPlanSummary'
import { getForMember, requireMember } from '../_lib/server-api'

export const metadata = { title: 'My ride — Drive Equals Balance' }

const PATH = '/members/'

/**
 * My ride, the signed-in member's home (`/` comes here too, src/proxy.js): the member's Pass Plan (GET /api/pass-plan), as a progress doughnut
 * and the next thing to do, its areas, the test countdown and more; or the invitation to build
 * one. The member lessons (GET /api/content) follow, smaller, after the course cards (CourseSummary).
 */
export default async function MembersPage({ searchParams }) {
  const { user } = await requireMember(PATH)
  const [{ data }, { data: content }] = await Promise.all([
    getForMember('/api/pass-plan', PATH),
    getForMember('/api/content', PATH),
  ])
  const savedState = data?.state && typeof data.state === 'object' ? data.state : null
  const lessons = Array.isArray(content?.items) ? content.items : []
  // A first-visit greeting: the welcome step (/welcome/) comes here with `?welcome=1`.
  const isNew = (await searchParams)?.welcome === '1'
  const greeting = isNew ? 'Welcome' : 'Welcome back'

  return (
    <PageShell currentPage="members" signedIn user={user} width="wide" labelledBy="members-title">
      <header className="member-hero">
        <h1 id="members-title">{user.name ? `${greeting}, ${user.name}` : greeting}</h1>
        <p className="member-hero__lede">Your pass plan, how far through it you are, and what to do next.</p>
      </header>
      <PassPlanSummary savedState={savedState} lessons={lessons} course={<CourseCards savedState={savedState} alpha={user.alpha === true} />} />
    </PageShell>
  )
}
