# Welcome step: ask a new member's first name

**Why:** a new member who signs in by emailed link has no name on file (Neon creates the user with an empty name), and some Google sign-ups arrive without one too. The site greets members by first name, so it should ask once.

**Approaches considered**
- **Ask after the first sign-in (chosen).** One page, `/welcome/`, for any signed-in member with no name. Works for emailed links and Google alike; returning members never see it.
- An optional "First name" field on the sign-in form. No extra step, but every returning member sees a field they don't need, and the sign-in page can't tell new from returning members.

**Design**
- The member-page gate (`requireMember`) sends a signed-in member whose name is empty or blank to `/welcome/?next=<page they asked for>`. `/welcome/` itself is the only member page exempt.
- `/welcome/`: heading "What should we call you?", one required "First name" field (trimmed, 1 to 80 characters, the account page's limit), a "Continue" button. Saved with Neon Auth `updateUser({ name })`, as the account page does; then on to `next` (default `/members/`).
- Signed out → sign-in page with `next` back to `/welcome/…`. Already has a name → straight on to `next`.
- Existing members with no name see it once, on their next visit to a member page.
- Account page: the field becomes "First name", required (it can be changed, not cleared), so clearing it can't send the member back through the welcome step.
- Required, not skippable (my call): a skip would mean asking again on every visit.

**Not in scope:** surname or any other sign-up questions.
