import { cookies } from 'next/headers'
import AuthCard from '@/components/members/AuthCard'
import MagicLinkForm from '@/components/members/MagicLinkForm'
import PageShell from '@/components/members/PageShell'
import { SIGN_IN_LINK_MINUTES } from '@/lib/site-constants'
import TextLink from '@/components/TextLink'
import { loginUrl, membersUrl, privacyUrl, termsUrl } from '@/lib/site-urls'
import { readNext, redirectIfSignedIn } from '../_lib/auth-page'

export const metadata = { title: 'Sign in — Drive Equals Balance' }

/** `?error=` values Neon Auth (Better Auth) sends back, in plain words. */
function errorNotice(error) {
  if (!error) return null
  // `expired` is ours; Neon returns a used or expired link with INVALID_TOKEN.
  if (error === 'expired' || error === 'INVALID_TOKEN') return 'That link has expired. We can send you a new one.'
  if (error === 'access_denied') return 'Google sign-in was cancelled. Try again, or use a sign-in link.'
  return 'That didn’t work. Please try again.'
}

const VERIFIER_PARAM = 'neon_auth_session_verifier'
const CHALLENGE_COOKIES = ['__Secure-neon-auth.session_challenge', '__Secure-neon-auth.session_challange']
const OTHER_BROWSER = 'That link was opened in a different browser. Open it in the browser you asked from, or send a new link here.'

/**
 * A sign-in link or Google return that couldn't finish here: the URL has Neon's session verifier
 * but this browser has no challenge cookie to swap it with (src/proxy.js swaps it when it does),
 * either on this page or passed on by the proxy as `?link=other-browser` from a member page.
 */
async function openedElsewhere(params) {
  if (params.link === 'other-browser') return true
  if (typeof params[VERIFIER_PARAM] !== 'string') return false
  const jar = await cookies()
  return !CHALLENGE_COOKIES.some((name) => jar.has(name))
}

/**
 * The one sign-in page: an emailed link or Google (Neon Auth). Signing in for the first time
 * creates the account, so there is no separate sign-up page (the old ones redirect here).
 */
export default async function LoginPage({ searchParams }) {
  const next = await readNext(searchParams)
  await redirectIfSignedIn(next)
  const params = (await searchParams) || {}

  let notice = null
  const error = errorNotice(typeof params.error === 'string' ? params.error : null)
  if (error) notice = { message: error, kind: 'error' }
  else if (params.deleted === '1') notice = { message: 'Your account has been deleted.', kind: 'info' }
  else if (await openedElsewhere(params)) notice = { message: OTHER_BROWSER, kind: 'info' }
  else if (params.signedOut === 'everywhere') notice = { message: 'You’ve been signed out on every device.', kind: 'info' }
  else if (next) notice = { message: 'Please sign in to continue.', kind: 'info' }

  return (
    <PageShell currentPage="login" signedIn={false} width="narrow" labelledBy="login-title">
      <AuthCard
        id="login-title"
        title={
          <>
            Sign in{' '}
            {/* Its own line on phones: there the heading sits on the wrap point, and wrapping
                one way in the fallback font and the other in Barlow Condensed shifts the page. */}
            <span className="member-hero__line">or create an account</span>
          </>
        }
        lede={`No password needed. We’ll email you a sign-in link that works once and expires after ${SIGN_IN_LINK_MINUTES} minutes.`}
      >
        <MagicLinkForm
          returnPath={next || membersUrl}
          errorPath={next ? `${loginUrl}?next=${encodeURIComponent(next)}` : loginUrl}
          notice={notice}
        />
        <p className="member-form__small member-form__legal">
          By signing in you agree to our <TextLink href={termsUrl}>terms of use</TextLink>. Our{' '}
          <TextLink href={privacyUrl}>privacy policy</TextLink> explains how we use your email address.
        </p>
      </AuthCard>
    </PageShell>
  )
}
