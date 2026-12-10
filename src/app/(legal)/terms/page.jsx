import PageShell from '@/components/members/PageShell'

export const metadata = {
  title: 'Terms — Drive Equals Balance',
  description: 'Terms of use for Drive Equals Balance member accounts.',
  // Placeholder text: keep it out of search results until the real terms are approved.
  robots: { index: false },
}

export default function TermsPage() {
  return (
    <PageShell currentPage="legal" width="narrow" labelledBy="terms-title">
      <p className="member-eyebrow">Draft</p>
      <h1 id="terms-title">Terms of use</h1>
      <div className="legal-body">
        <p className="member-notice">
          This is a placeholder. The final terms will be published before member accounts open to the public.
        </p>
        <h2>Membership</h2>
        <p>Membership is free. You need a verified email address to sign in.</p>
        <h2>Your account</h2>
        <p>
          Keep your password to yourself and use one you don’t use anywhere else. You can delete your account at any
          time from your account page.
        </p>
        <h2>Member content</h2>
        <p>
          Member lessons and guides are for your own learning. They don’t replace professional training with a
          qualified instructor.
        </p>
      </div>
    </PageShell>
  )
}
