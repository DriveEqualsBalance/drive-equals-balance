import SiteFooter from '@/components/SiteFooter'
import SiteNav from '@/components/SiteNav'

/**
 * Nav + `<main>` + footer for member, auth and legal pages (no hero, so the nav is solid dark).
 * @param {object} props
 * @param {string} props.currentPage passed to SiteNav for aria-current
 * @param {boolean} [props.signedIn] known on the server for member pages; omit on static pages
 * @param {{ name?: string | null, email?: string } | null} [props.user] the signed-in member, for the nav's account menu
 * @param {'narrow' | 'wide'} [props.width] narrow for single forms
 * @param {string} props.labelledBy id of the page's `<h1>`
 */
export default function PageShell({ currentPage, signedIn, user, width = 'wide', labelledBy, children }) {
  return (
    <>
      <SiteNav currentPage={currentPage} theme="dark" signedIn={signedIn} user={user} />
      <main className="member-page" id="main" tabIndex={-1} aria-labelledby={labelledBy}>
        <div className={`member-page__inner member-page__inner--${width}`}>{children}</div>
      </main>
      <SiteFooter currentPage={currentPage} />
    </>
  )
}
