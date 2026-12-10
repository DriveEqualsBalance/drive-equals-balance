import AuthCard from '@/components/members/AuthCard'
import PageShell from '@/components/members/PageShell'
import VerifyEmailForm from '@/components/members/VerifyEmailForm'
import { showDevMailHint } from '../_lib/server-api'
import { redirectIfSignedIn } from '../_lib/auth-page'

export const metadata = { title: 'Verify your email — Drive Equals Balance' }

export default async function VerifyEmailPage() {
  await redirectIfSignedIn(null)
  return (
    <PageShell currentPage="login" signedIn={false} width="narrow" labelledBy="verify-title">
      <AuthCard
        id="verify-title"
        eyebrow="One more step"
        title="Check your email"
        lede="We’ve sent a 6-digit code to your email address. Enter it below to finish setting up your account."
      >
        <VerifyEmailForm devHint={showDevMailHint()} />
      </AuthCard>
    </PageShell>
  )
}
