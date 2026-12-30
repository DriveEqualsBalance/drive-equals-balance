import DeleteAccount from '@/components/members/DeleteAccount'
import PageShell from '@/components/members/PageShell'
import ProfileForm from '@/components/members/ProfileForm'
import SignOutButton from '@/components/members/SignOutButton'
import SignOutEverywhere from '@/components/members/SignOutEverywhere'
import { requireMember } from '../_lib/server-api'

export const metadata = { title: 'Your account — Drive Equals Balance' }

const memberSince = (iso) => {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return null
  return new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeZone: 'Europe/London' }).format(date)
}

export default async function AccountPage({ searchParams }) {
  const { user } = await requireMember('/account/')
  // Back from signing in again to delete (DeleteAccount's RETURN_PATH): open that step.
  const deleting = (await searchParams)?.delete === '1'
  const since = user.createdAt ? memberSince(user.createdAt) : null

  return (
    <PageShell currentPage="account" signedIn user={user} width="narrow" labelledBy="account-title">
      <header className="member-hero member-hero--left">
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

      <section className="panel member-section" aria-labelledby="profile-heading">
        <h2 id="profile-heading" tabIndex={-1}>
          Profile
        </h2>
        <ProfileForm name={user.name} />
      </section>

      <section className="panel member-section" aria-labelledby="sessions-heading">
        <h2 id="sessions-heading">Devices</h2>
        <p className="panel__lede">
          Lost a phone or used a shared computer? Sign out everywhere, then sign in again on the devices you use.
        </p>
        <div className="member-form__actions">
          <SignOutEverywhere />
        </div>
      </section>

      <section className="panel panel--danger member-section" aria-labelledby="delete-heading">
        <h2 id="delete-heading">Delete account</h2>
        <p className="panel__lede">
          Permanently delete your account, your progress, your Pass Plan and your theory test results. If you signed in more
          than 10 minutes ago, we’ll ask you to sign in again first.
        </p>
        <div className="member-form__actions">
          <DeleteAccount email={user.email} initiallyOpen={deleting} />
        </div>
      </section>
    </PageShell>
  )
}
