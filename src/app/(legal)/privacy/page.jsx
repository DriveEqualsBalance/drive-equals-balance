import PageShell from '@/components/members/PageShell'
import { PARTNER_EMAIL } from '@/lib/site-constants'
import TextLink from '@/components/TextLink'

export const metadata = {
  title: 'Privacy — Drive Equals Balance',
  description: 'How Drive Equals Balance handles your personal data.',
  // Placeholder text: keep it out of search results until the real policy is approved.
  robots: { index: false },
}

export default function PrivacyPage() {
  return (
    <PageShell currentPage="legal" width="narrow" labelledBy="privacy-title">
      <p className="member-eyebrow">Draft</p>
      <h1 id="privacy-title">Privacy policy</h1>
      <div className="legal-body">
        <p className="member-notice">
          This is a placeholder. The final policy will be published before member accounts open to the public.
        </p>
        <h2>What we hold for a member account</h2>
        <ul>
          <li>Your email address and, if you add one, a display name.</li>
          <li>Your password, stored only as a salted one-way hash (argon2id). We can never see it.</li>
          <li>Your active sign-in sessions and which lessons you have marked complete.</li>
          <li>A security log of sign-ins and account changes, kept for 12 months.</li>
        </ul>
        <h2>What we don’t do</h2>
        <ul>
          <li>Member pages load no analytics or session-recording scripts.</li>
          <li>We don’t sell or share your data for advertising.</li>
        </ul>
        <h2>Your rights</h2>
        <p>
          You can delete your account at any time from your account page. To ask about your data
          {PARTNER_EMAIL ? (
            <>
              , email <TextLink href={`mailto:${PARTNER_EMAIL}`}>{PARTNER_EMAIL}</TextLink>
            </>
          ) : null}
          .
        </p>
      </div>
    </PageShell>
  )
}
