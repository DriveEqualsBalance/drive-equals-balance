import { redirect } from 'next/navigation'
import AuthCard from '@/components/members/AuthCard'
import PageShell from '@/components/members/PageShell'
import WelcomeForm from '@/components/members/WelcomeForm'
import { membersUrl } from '@/lib/site-urls'
import { readNext } from '../_lib/auth-page'
import { getMe, loginWithNext } from '../_lib/server-api'

export const metadata = { title: 'Welcome — Drive Equals Balance' }

/**
 * Asks a signed-in member with no name on file for their first name (requireMember sends them
 * here), then goes on to `next`. Design: docs/superpowers/specs/2026-12-18-welcome-first-name-design.md.
 * Signed out → sign in and come back; already named → straight on.
 */
export default async function WelcomePage({ searchParams }) {
  const next = await readNext(searchParams)
  const { user } = await getMe()
  if (!user) redirect(loginWithNext(next ? `/welcome/?next=${encodeURIComponent(next)}` : '/welcome/'))
  if (user.name?.trim()) redirect(next || membersUrl)

  return (
    <PageShell currentPage="welcome" signedIn user={user} width="narrow" labelledBy="welcome-title">
      <AuthCard id="welcome-title" title="What should we call you?" lede="Just your first name. You can change it later on your account page.">
        {/* The members page greets a first visit with "Welcome" (its `?welcome=1`). */}
        <WelcomeForm next={!next || next === membersUrl ? `${membersUrl}?welcome=1` : next} />
      </AuthCard>
    </PageShell>
  )
}
