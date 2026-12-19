import PageShell from '@/components/members/PageShell'
import TextLink from '@/components/TextLink'
import { LEGAL_UPDATED, OPERATOR, PARTNER_EMAIL } from '@/lib/site-constants'
import { accountUrl, privacyUrl } from '@/lib/site-urls'

export const metadata = {
  title: 'Terms — Drive Equals Balance',
  description: 'Terms of use for the Drive Equals Balance website and member accounts.',
  // A draft until the postal address is filled in: keep it out of search results until then.
  robots: OPERATOR.address ? undefined : { index: false },
}

const mail = <TextLink href={`mailto:${PARTNER_EMAIL}`}>{PARTNER_EMAIL}</TextLink>

/** Terms of use for the site and the free members area, written for UK consumers. */
export default function TermsPage() {
  return (
    <PageShell currentPage="terms" width="narrow" labelledBy="terms-title">
      <h1 id="terms-title">Terms of use</h1>
      <div className="legal-body">
        {OPERATOR.address ? null : (
          <p className="notice">Draft for review. Before it’s final we’ll add our postal address.</p>
        )}
        <p>Last updated {LEGAL_UPDATED}.</p>

        <h2>About these terms</h2>
        <p>
          These terms cover your use of the Drive Equals Balance website, including the free members area. The site is
          run by {OPERATOR.name}, a sole trader in the UK, trading as Drive Equals Balance (“we”, “us”).
          {OPERATOR.address ? <> Our postal address is {OPERATOR.address}.</> : null} By using the site, or by creating
          an account, you agree to these terms. Our <TextLink href={privacyUrl}>privacy policy</TextLink> explains how we use
          your personal data. Questions? Email {mail}.
        </p>

        <h2>Riding safely: please read this</h2>
        <p>
          Riding a motorcycle carries a real risk of serious injury. Our videos, lessons, guides and the test feedback
          tool are general information to help you learn and practise. They’re not a substitute for training with a
          qualified, DVSA-approved instructor, and they can’t assess your own riding. Always follow the law and the
          Highway Code, wear the right protective gear, and ride within your ability and your licence.
        </p>
        <p>
          The test feedback tool turns a test report into a practice list. It doesn’t predict whether you’ll pass; only
          the examiner on the day decides that.
        </p>

        <h2>Member accounts</h2>
        <ul>
          <li>Membership is free. You need to be 16 or over to create an account.</li>
          <li>One account per person. Use an email address that’s yours and that you can read.</li>
          <li>
            You sign in with a link we email you, or with Google. Sign-in links are personal: don’t forward them. Keep
            your email and Google accounts secure, because anyone who can read your email can sign in as you.
          </li>
          <li>
            If you think someone else has used your account, use “Sign out everywhere” on your{' '}
            <TextLink href={accountUrl}>account page</TextLink> and tell us.
          </li>
          <li>You can delete your account at any time from your account page.</li>
        </ul>
        <p>
          If we ever offer paid membership, we’ll show you its price and terms before you pay, and nothing changes for
          free members unless they choose to upgrade.
        </p>

        <h2>Our content</h2>
        <p>
          The videos, lessons, guides, text and design on this site belong to us or the people who licensed them to us.
          You may view and use them for your own learning. Please don’t copy, republish, sell or share them, or share
          access to the members area, without our written permission. Sharing a link to a public page or video is always
          fine.
        </p>

        <h2>Using the site fairly</h2>
        <p>Please don’t:</p>
        <ul>
          <li>use the site for anything unlawful, or to harass or deceive anyone;</li>
          <li>request sign-in emails for addresses that aren’t yours;</li>
          <li>
            try to get into accounts or parts of the site you’re not allowed into, or test our security without our
            permission;
          </li>
          <li>copy the site’s content with automated tools, or put the site under unreasonable load.</li>
        </ul>
        <p>
          If an account breaks these terms, we may suspend or close it. Unless there’s a security risk or a legal reason
          not to, we’ll tell you why first and give you a chance to respond.
        </p>

        <h2>Changes and availability</h2>
        <p>
          We keep the site free and we’re always improving it, so we may change, add or remove content and features. We
          can’t promise it will always be available or free from errors. If we ever close the members area, we’ll give
          members reasonable notice by email.
        </p>

        <h2>Other websites</h2>
        <p>
          We link to other websites, such as YouTube and our partners. We’re not responsible for their content, and
          their own terms and privacy policies apply there.
        </p>

        <h2>Our responsibility to you</h2>
        <p>
          We provide the site with reasonable care and skill. If we don’t, and that causes you loss we could both have
          foreseen when you started using the site, we’re responsible for it. We’re not responsible for loss that wasn’t
          foreseeable, for business losses (the site is for personal use), or for how you choose to apply what you learn
          here.
        </p>
        <p>
          Nothing in these terms limits our liability for death or personal injury caused by our negligence, for fraud,
          or for anything else the law doesn’t allow us to limit. Nothing in these terms affects your legal rights as a
          consumer.
        </p>

        <h2>Changes to these terms</h2>
        <p>
          We may update these terms. If a change matters to members, we’ll tell you by email or when you next sign in,
          before it applies. If you don’t agree, you can delete your account.
        </p>

        <h2>If part of these terms doesn’t apply</h2>
        <p>If a court decides part of these terms can’t be enforced, the rest still applies.</p>

        <h2>The law that applies</h2>
        <p>
          These terms are governed by the law of England and Wales. You can bring a claim in the courts of England and
          Wales, or, if you live in Scotland or Northern Ireland, in the courts where you live.
        </p>
      </div>
    </PageShell>
  )
}
