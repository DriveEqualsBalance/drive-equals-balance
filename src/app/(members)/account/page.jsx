import ChangePasswordForm from '@/components/members/ChangePasswordForm'
import DeleteAccount from '@/components/members/DeleteAccount'
import PageShell from '@/components/members/PageShell'
import ProfileForm from '@/components/members/ProfileForm'
import SignOutButton from '@/components/members/SignOutButton'
import SignOutEverywhere from '@/components/members/SignOutEverywhere'
import { getAuthConfig, requireMember } from '../_lib/server-api'

export const metadata = { title: 'Your account — Drive Equals Balance' }

const memberSince = (iso) => {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return null
  return new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeZone: 'Europe/London' }).format(date)
}

export default async function AccountPage() {
  const [{ user }, config] = await Promise.all([requireMember('/account/'), getAuthConfig()])
  const since = user.createdAt ? memberSince(user.createdAt) : null

  return (
    <PageShell currentPage="account" signedIn width="narrow" labelledBy="account-title">
      <header className="member-hero member-hero--left">
        <p className="member-eyebrow">Account</p>
        <h1 id="account-title">Your account</h1>
        <p className="member-hero__lede">
          Signed in as <strong>{user.email}</strong>
          {since ? (
            <>
              {' '}
              · member since <time dateTime={user.createdAt}>{since}</time>
            </>
          ) : null}
        </p>
        <div className="member-hero__actions">
          <SignOutButton />
        </div>
      </header>

      <section className="member-section" aria-labelledby="profile-heading">
        <h2 id="profile-heading" tabIndex={-1}>
          Profile
        </h2>
        <ProfileForm name={user.name} />
      </section>

      <section className="member-section" aria-labelledby="password-heading">
        <h2 id="password-heading" tabIndex={-1}>
          Password
        </h2>
        <p className="member-section__lede">Changing your password signs you out on every other device.</p>
        <ChangePasswordForm email={user.email} minLength={config.passwordMinLength} maxLength={config.passwordMaxLength} />
      </section>

      <section className="member-section" aria-labelledby="sessions-heading">
        <h2 id="sessions-heading">Devices</h2>
        <p className="member-section__lede">
          Lost a phone or used a shared computer? Sign out everywhere, then sign in again on the devices you use.
        </p>
        <div className="member-form__actions">
          <SignOutEverywhere />
        </div>
      </section>

      <section className="member-section member-section--danger" aria-labelledby="delete-heading">
        <h2 id="delete-heading">Delete account</h2>
        <p className="member-section__lede">Permanently delete your account and your progress. You’ll need your password.</p>
        <div className="member-form__actions">
          <DeleteAccount email={user.email} />
        </div>
      </section>
    </PageShell>
  )
}
