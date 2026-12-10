/**
 * The one polite live region per form (like #feedback-status in TestPlanner.jsx).
 * Always rendered, so screen readers pick up changes to its text.
 * @param {{ id: string, status: { message: string, kind: 'info' | 'error' | 'success' } }} props
 */
export default function FormStatus({ id, status }) {
  const kind = status.message ? status.kind : 'info'
  return (
    <p id={id} className={`member-status member-status--${kind}`} role="status" aria-live="polite">
      {status.message}
    </p>
  )
}

export const EMPTY_STATUS = { message: '', kind: 'info' }
