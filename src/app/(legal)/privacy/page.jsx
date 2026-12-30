import PageShell from '@/components/members/PageShell'
import TextLink from '@/components/TextLink'
import { LEGAL_UPDATED, OPERATOR, PARTNER_EMAIL, SIGN_IN_LINK_MINUTES } from '@/lib/site-constants'
import { accountUrl, termsUrl } from '@/lib/site-urls'

export const metadata = {
  title: 'Privacy — Drive Equals Balance',
  description: 'How Drive Equals Balance handles your personal data.',
}

const mail = <TextLink href={`mailto:${PARTNER_EMAIL}`}>{PARTNER_EMAIL}</TextLink>

/**
 * The privacy notice (UK GDPR Articles 13 and 14, PECR). Every fact here is checked against the
 * code: what the Go API stores (backend/ent/schema), how long (backend/internal/server Cleanup),
 * what loads before and after consent (src/lib/consent.js), and what the browser keeps.
 * Change this page when any of those change.
 */
export default function PrivacyPage() {
  return (
    <PageShell currentPage="privacy" width="narrow" labelledBy="privacy-title">
      <h1 id="privacy-title">Privacy policy</h1>
      <div className="legal-body">
        <p>Last updated {LEGAL_UPDATED}.</p>

        <h2>Who we are</h2>
        <p>
          Drive Equals Balance (“we”, “us”) makes free motorcycle training videos and runs a free members area, called My ride, on this
          website. It’s run by {OPERATOR.name}, a motorcycle instructor and sole trader in the UK, trading as Drive
          Equals Balance. He decides how your personal data is used here, which makes him its controller under UK data
          protection law.{OPERATOR.address ? <> Our postal address is {OPERATOR.address}.</> : null} You can contact us
          about anything in this policy at {mail}.
        </p>

        <h2>What we collect and why</h2>

        <h3>If you create a member account</h3>
        <ul>
          <li>
            <strong>Your email address</strong>, to create your account and send you sign-in links. Signing in for the
            first time creates the account.
          </li>
          <li>
            <strong>Your first name</strong>, which we ask for after your first sign-in and use to greet you. You can
            change it on your account page.
          </li>
          <li>
            <strong>If you sign in with Google</strong>, Google tells us your name, email address, whether Google has
            verified that address, your Google account ID and a link to your profile picture. Our sign-in service also
            stores the tokens Google issues for that sign-in. We don’t use them to read anything else from your Google
            account, and we never see your Google password.
          </li>
          <li>
            <strong>Your sign-in sessions</strong>: one record per device you’re signed in on, with the IP address and
            browser it signed in from. A session lasts 7 days from when you last used the site, or until you sign out. A
            cookie on your device keeps you signed in.
          </li>
          <li>
            <strong>Your progress</strong>: which lessons and guides you’ve marked as complete.
          </li>
          <li>
            <strong>Your Pass Plan</strong>: once you’re signed in, the answers you gave in the Pass Plan (your test
            module, the faults from your report or the skills you find hard, and your notes), the plan they make, and
            your progress through it: how far into each of its videos you’ve watched, which videos you’ve watched to the
            end, which guidance pages you’ve opened, and your test date if you add one. We save it so you can open your
            plan on any device and carry on where you left off.
          </li>
          <li>
            <strong>Your CBT practice</strong>: which controls you’ve explored in the CBT course’s interactive lesson, the
            questions you were asked, your answers and when you gave them. We use them to choose what to show you next.
          </li>
          <li>
            <strong>Your theory test practice</strong>: each practice test and topic quiz you take, with the questions
            you were asked, the answers you chose, any questions you flagged, your score, and when you started and
            finished. We save it so you can carry on with a test, look back at your results and see how you’re doing in
            each topic.
          </li>
          <li>
            <strong>What you can access</strong>: a record that you’re a member, and when that started.
          </li>
        </ul>
        <p>
          We use this to provide the members area you asked for, so our lawful basis is that it’s necessary for our
          agreement with you (our <TextLink href={termsUrl}>terms of use</TextLink>). You need to give us an email
          address to have an account; without one we can’t sign you in. There are no passwords: you sign in with an
          emailed link or with Google.
        </p>

        <h3>To keep accounts secure</h3>
        <ul>
          <li>
            <strong>A security log</strong> of a few account events: when an account is created, when access to a page
            is refused, and when an account is deleted. Each entry records the time, your browser’s description of
            itself (its user agent) and a scrambled code made from your IP address with a secret key, not the address
            itself. We keep entries for 12 months.
          </li>
          <li>
            <strong>Sign-in email limits</strong>: to stop people flooding an inbox, we count how many emails we send to
            an address in an hour. We store a scrambled code made from the address, not the address, and delete it after
            an hour.
          </li>
          <li>
            <strong>Server logs</strong>: our hosting provider records requests to the site (such as the IP address, the
            page asked for and the time) and keeps them for a short time, to run the site and investigate problems.
          </li>
        </ul>
        <p>
          Our lawful basis is our legitimate interest in keeping the site and members’ accounts secure. We’ve weighed
          this against your privacy and kept what we store to the minimum the job needs.
        </p>

        <h3>Emails we send</h3>
        <p>
          We only send emails about your account: sign-in links (each works once and expires after{' '}
          {SIGN_IN_LINK_MINUTES} minutes), and a confirmation when an account is deleted. We don’t send newsletters or
          marketing, and we don’t track whether you open our emails.
        </p>

        <h3>If you email us</h3>
        <p>
          We use what you send us, and your email address, to reply. Our lawful basis is our legitimate interest in
          answering you. We delete the conversation when it’s no longer needed.
        </p>

        <h3>Website analytics, only if you allow them</h3>
        <p>
          On our public pages (the home page and the Project R1 page) we ask before loading Google Analytics and
          Contentsquare, which tell us how people find and use those pages. Google Analytics counts visits and where
          they came from. Contentsquare can also record how you scroll, click and move around a page, so we can see
          where a page is confusing. They load only if you choose “Allow”, and they set their own cookies. Our lawful
          basis is your consent, which you can withdraw at any time with “Cookie settings” at the bottom of those pages;
          we then remove their cookies from your browser. We ask again after 12 months. The members area, these legal
          pages and the Pass Plan never load them.
        </p>

        <h3>YouTube videos</h3>
        <p>
          Our videos, here and in the members area, show a preview picture that your browser loads from YouTube (owned by Google), which means YouTube
          can see your IP address. The YouTube player itself loads only when you press play, and it uses YouTube’s
          privacy-enhanced mode. In the Pass Plan, pressing play also loads YouTube’s player script, which lets the page
          see how far through the video you are, so it can save your progress; we don’t send YouTube anything about
          you. What happens after that is covered by Google’s privacy policy.
        </p>

        <h3>The Pass Plan</h3>
        <p>
          You can fill in the Pass Plan without an account; until you sign in, what you enter is saved only in your own
          browser. To see your finished plan you sign up or sign in, and from then on your plan and your progress
          through it are saved to your account as well (see “If you create a member account” above). The plan’s official guidance
          links open a summary of the gov.uk page, which our server fetches from gov.uk, so gov.uk doesn’t see your
          IP address. “Clear saved plan” in the tool clears both copies.
        </p>

        <h2>Cookies and browser storage</h2>
        <ul>
          <li>
            <strong>Sign-in cookies</strong> (names starting <code>__Secure-neon-auth</code>): keep you signed in and
            protect sign-in links and Google sign-in. Strictly necessary, so they need no consent. They last until you
            sign out or the session expires.
          </li>
          <li>
            <strong>Your cookie choice</strong> (<code>deb-consent</code>, kept in your browser’s local storage):
            remembers whether you allowed analytics, for 12 months. Strictly necessary.
          </li>
          <li>
            <strong>Pass Plan</strong> (local storage): your answers and your progress through the plan, until you clear them.
          </li>
          <li>
            <strong>Theory test</strong>: your progress in each topic, so the menu can show it straight away (session
            storage, until you close the tab), and whether you left the menu’s list of topics open (local storage, until
            you clear it).
          </li>
          <li>
            <strong>Analytics cookies</strong> (<code>_ga</code>, <code>_gid</code>, <code>_cs_</code>…): set by Google
            Analytics and Contentsquare, only after you choose “Allow”.
          </li>
        </ul>

        <h2>Who we share it with</h2>
        <p>
          We don’t sell your data or use it for advertising. These companies process it for us, under contracts that
          only let them use it to provide their service:
        </p>
        <ul>
          <li>
            <strong>Neon</strong>: our database and sign-in service. It holds your account, sessions, progress, Pass Plan,
            CBT and theory test practice and the security log, on servers in London.
          </li>
          <li>
            <strong>Vercel</strong>: hosts the website and keeps the server logs.
          </li>
          <li>
            <strong>Resend</strong>: sends our emails, so it handles your email address and the message.
          </li>
          <li>
            <strong>Google</strong> and <strong>Contentsquare</strong>: analytics, only if you allow it.
          </li>
        </ul>
        <p>
          If you choose to sign in with Google, Google handles that sign-in under its own privacy policy. We may also
          share data if the law requires it, or to protect people or the site from harm.
        </p>
        <p>
          Some of these companies are based in the United States or may process data there. When data leaves the UK, we
          rely on the protections UK law requires, such as the UK–US data bridge or the UK International Data Transfer
          Addendum. Ask us for details.
        </p>

        <h2>How long we keep it</h2>
        <ul>
          <li>Your account, name, progress, Pass Plan, and CBT and theory test practice: until you delete your account.</li>
          <li>
            Security log: 12 months. If you delete your account sooner, we remove your user ID and browser details from
            your entries, so the entries that remain no longer identify you.
          </li>
          <li>Sign-in email limits: 1 hour. Records that stop a sign-in email being sent twice: 24 hours.</li>
          <li>Sign-in links: {SIGN_IN_LINK_MINUTES} minutes, and they work once.</li>
          <li>
            Our database’s restore history: deleted data can be recovered for up to 6 hours, to undo a fault, and is
            then gone.
          </li>
        </ul>

        <h2>Your rights</h2>
        <p>Under UK data protection law you can ask us to:</p>
        <ul>
          <li>give you a copy of the personal data we hold about you;</li>
          <li>correct anything that’s wrong;</li>
          <li>delete your data;</li>
          <li>limit how we use it, or stop using it where we rely on legitimate interests;</li>
          <li>send the data you gave us to you or another organisation in a common format.</li>
        </ul>
        <p>
          You can delete your account yourself at any time from your <TextLink href={accountUrl}>account page</TextLink>
          , which deletes your account, sessions, progress, Pass Plan, and CBT and theory test practice straight away. For anything
          else, email {mail}. We’ll reply within one month (or tell you within that month if we need longer, as the law
          allows) and won’t charge you.
        </p>
        <p>
          If you’re unhappy with how we’ve handled your data, please tell us first. You can also complain to the
          Information Commissioner’s Office at{' '}
          <TextLink href="https://ico.org.uk/make-a-complaint/" external>
            ico.org.uk
          </TextLink>{' '}
          or on 0303 123 1113.
        </p>

        <h2>Children</h2>
        <p>
          The members area is for people aged 16 or over. If you think a child under 16 has made an account, email us
          and we’ll delete it.
        </p>

        <h2>Decisions made automatically</h2>
        <p>We don’t make decisions about you by automated means that have legal or similarly significant effects.</p>

        <h2>Changes to this policy</h2>
        <p>
          If we change this policy we’ll update the date at the top. If a change matters to members, we’ll also tell you
          by email or when you next sign in.
        </p>
      </div>
    </PageShell>
  )
}
