/**
 * Heading block + panel for the single-form auth pages (sign up, sign in, verify, forgot, reset).
 * @param {{ id: string, eyebrow: string, title: string, lede?: React.ReactNode, children: React.ReactNode }} props
 */
export default function AuthCard({ id, eyebrow, title, lede, children }) {
  return (
    <>
      <header className="member-hero">
        <p className="member-eyebrow">{eyebrow}</p>
        <h1 id={id}>{title}</h1>
        {lede ? <p className="member-hero__lede">{lede}</p> : null}
      </header>
      <section className="member-panel" aria-labelledby={id}>
        {children}
      </section>
    </>
  )
}
