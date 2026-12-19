/** Longest first name we keep, counted in characters (not UTF-16 units). */
export const MAX_NAME = 80

export const SAVE_FAILED = 'We couldn’t save your name. Please try again.'

/**
 * What's wrong with a first name typed into the welcome step or the account page, else ''.
 * A name is required: a member with none is asked for it again (requireMember → /welcome/).
 * @param {string} value already trimmed
 */
export function firstNameProblem(value) {
  if (!value) return 'Enter your first name.'
  if ([...value].length > MAX_NAME) return `Use ${MAX_NAME} characters or fewer.`
  return ''
}
