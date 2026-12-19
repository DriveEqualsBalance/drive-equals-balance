/**
 * Heading block + panel for the single-form auth pages (sign up, sign in, verify, forgot, reset).
 * @param {{ id: string, title: React.ReactNode, lede?: React.ReactNode, children: React.ReactNode }} props
 */
export default function AuthCard({ id, title, lede, children }) {
  return (
    <>
      <header className="member-hero">
        <h1 id={id}>{title}</h1>
        {lede ? <p className="member-hero__lede">{lede}</p> : null}
      </header>
      <section className="panel" aria-labelledby={id}>
        {children}
      </section>
    </>
  )
}
