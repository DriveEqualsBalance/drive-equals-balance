import AuthCard from '@/components/members/AuthCard'
import PageShell from '@/components/members/PageShell'
import SignUpForm from '@/components/members/SignUpForm'
import { getAuthConfig } from '../_lib/server-api'
import { readNext, redirectIfSignedIn } from '../_lib/auth-page'

export const metadata = { title: 'Create an account — Drive Equals Balance' }

export default async function SignUpPage({ searchParams }) {
  const next = await readNext(searchParams)
  await redirectIfSignedIn(next)
  const config = await getAuthConfig()

  return (
    <PageShell currentPage="login" signedIn={false} width="narrow" labelledBy="signup-title">
      <AuthCard
        id="signup-title"
        eyebrow="Free membership"
        title="Create your account"
        lede="Members get extra lessons, test-route breakdowns and guides. It’s free: all you need is an email address."
      >
        <SignUpForm minLength={config.passwordMinLength} maxLength={config.passwordMaxLength} next={next} />
      </AuthCard>
    </PageShell>
  )
}
