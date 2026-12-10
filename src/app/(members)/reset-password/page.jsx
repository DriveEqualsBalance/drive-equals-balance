import AuthCard from '@/components/members/AuthCard'
import PageShell from '@/components/members/PageShell'
import ResetPasswordForm from '@/components/members/ResetPasswordForm'
import { getAuthConfig, getMe } from '../_lib/server-api'

export const metadata = {
  title: 'Choose a new password — Drive Equals Balance',
  // The token is in the fragment; never leak this URL in a Referer (src/proxy.js also sends no-referrer).
  referrer: 'no-referrer',
}

/** Works signed in or out: a reset link opened in a signed-in browser still resets that account's password. */
export default async function ResetPasswordPage() {
  const [config, me] = await Promise.all([getAuthConfig(), getMe()])
  return (
    <PageShell currentPage="login" signedIn={Boolean(me.user)} width="narrow" labelledBy="reset-title">
      <AuthCard
        id="reset-title"
        eyebrow="Members"
        title="Choose a new password"
        lede="After you save it, you’ll be signed in here and signed out on every other device."
      >
        <ResetPasswordForm minLength={config.passwordMinLength} maxLength={config.passwordMaxLength} />
      </AuthCard>
    </PageShell>
  )
}
