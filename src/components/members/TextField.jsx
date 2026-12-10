/**
 * Labelled input with an optional hint and error, wired with aria-describedby / aria-invalid.
 * Uncontrolled by default: forms read values with FormData on submit.
 * @param {object} props
 * @param {string} props.id
 * @param {string} props.label
 * @param {string} [props.hint]
 * @param {string} [props.error]
 */
export default function TextField({ id, label, hint, error, className = '', ...inputProps }) {
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ') || undefined
  return (
    <div className={`member-field ${className}`.trim()}>
      <label className="member-field__label" htmlFor={id}>
        {label}
      </label>
      {hint ? (
        <p className="member-field__hint" id={`${id}-hint`}>
          {hint}
        </p>
      ) : null}
      <input
        id={id}
        className="member-field__input"
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={describedBy}
        {...inputProps}
      />
      {error ? (
        <p className="member-field__error" id={`${id}-error`}>
          {error}
        </p>
      ) : null}
    </div>
  )
}
