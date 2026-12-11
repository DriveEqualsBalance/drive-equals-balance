'use client'

import SiteNav from '@/components/SiteNav'
import { membersUrl } from '@/lib/site-urls'

/** Error boundary for the member pages (e.g. the API is down). Inside the (members) root layout. */
export default function MembersError({ reset }) {
  return (
    <>
      <SiteNav currentPage="members" theme="dark" signedIn={null} />
      <main className="member-page" id="main" tabIndex={-1} aria-labelledby="error-title">
        <div className="member-page__inner member-page__inner--narrow">
          <header className="member-hero">
            <p className="member-eyebrow">Members</p>
            <h1 id="error-title">Something went wrong</h1>
            <p className="member-hero__lede">We couldn’t load this page. Please try again in a moment.</p>
          </header>
          <div className="member-form__actions member-form__actions--center">
            <button type="button" className="btn btn--primary member-submit" onClick={() => reset()}>
              Try again
            </button>
            <a className="btn member-btn--quiet" href={membersUrl}>
              Members home
            </a>
          </div>
        </div>
      </main>
    </>
  )
}
