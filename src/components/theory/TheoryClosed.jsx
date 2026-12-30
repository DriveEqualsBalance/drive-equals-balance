import { NotOpen } from '@/components/Course'
import { loginRedirectUrl } from '@/lib/api'
import { THEORY_STAGE } from '@/lib/course-list'
import { hasSignedInHint } from '@/lib/pass-plan-account'

/**
 * A theory test page for someone who can't use it: signed out, the buttons to sign up or in, which
 * come back to this page. While the theory test is Alpha, it says it isn't open yet instead.
 * @param {{ title: string, next: string }} props next: this page's URL
 */
export default function TheoryClosed({ title, next }) {
  if (THEORY_STAGE === 'alpha') return <NotOpen signedIn={hasSignedInHint()} title="The theory test isn’t open yet" />
  const href = loginRedirectUrl(next)
  return (
    <main className="feedback-page plan-step" id="main" tabIndex={-1} aria-labelledby="step-title">
      <div className="plan-step__inner">
        <div className="plan-gate course-gate">
          <h1 id="step-title">{title}</h1>
          <p className="plan-gate__lede">
            This is part of our theory test practice, free for members. Sign up free or sign in to carry on.
          </p>
          <div className="results-actions">
            <a className="button button--primary" href={href}>
              Sign up free
            </a>
            <a className="button button--secondary" href={href}>
              Sign in
            </a>
          </div>
        </div>
      </div>
    </main>
  )
}
