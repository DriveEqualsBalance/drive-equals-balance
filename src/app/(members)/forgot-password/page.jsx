import AuthCard from '@/components/members/AuthCard'
import ForgotPasswordForm from '@/components/members/ForgotPasswordForm'
import PageShell from '@/components/members/PageShell'
import { showDevMailHint } from '../_lib/server-api'
import { redirectIfSignedIn } from '../_lib/auth-page'

export const metadata = { title: 'Reset your password — Drive Equals Balance' }

export default async function ForgotPasswordPage() {
  await redirectIfSignedIn(null)
  return (
    <PageShell currentPage="login" signedIn={false} width="narrow" labelledBy="forgot-title">
      <AuthCard
        id="forgot-title"
        eyebrow="Members"
        title="Forgot your password?"
        lede="Enter the email you use for your account and we’ll send you a link to choose a new password."
      >
        <ForgotPasswordForm devHint={showDevMailHint()} />
      </AuthCard>
    </PageShell>
  )
}
