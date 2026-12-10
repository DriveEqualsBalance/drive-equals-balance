import AuthCard from '@/components/members/AuthCard'
import PageShell from '@/components/members/PageShell'
import SignInForm from '@/components/members/SignInForm'
import { readNext, redirectIfSignedIn } from '../_lib/auth-page'

export const metadata = { title: 'Sign in — Drive Equals Balance' }

export default async function LoginPage({ searchParams }) {
  const next = await readNext(searchParams)
  await redirectIfSignedIn(next)
  const params = (await searchParams) || {}
  let notice = null
  if (params.signedOut === 'everywhere') notice = 'You’ve been signed out on every device.'
  else if (next) notice = 'Please sign in to continue.'

  return (
    <PageShell currentPage="login" signedIn={false} width="narrow" labelledBy="login-title">
      <AuthCard id="login-title" eyebrow="Members" title="Sign in" lede="Welcome back. Sign in with your email and password.">
        <SignInForm next={next} notice={notice} />
      </AuthCard>
    </PageShell>
  )
}
