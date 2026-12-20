/** "Watched" or "Read" with a tick, once it counts: shown, not a control (ticks come from watching and reading). */
export default function DoneMark({ label }) {
  return (
    <span className="plan-done">
      <svg aria-hidden="true" viewBox="0 0 16 16" focusable="false">
        <path d="M6.2 11.4 2.9 8.1l-1 1 4.3 4.3 8-8-1-1z" />
      </svg>
      {label}
    </span>
  )
}
