# Alpha group: Mod 2 and CBT for testers only

## Why

The CBT and Module 2 courses aren't ready for every member. Craig and Dan want a few riders to try
them first, while Module 1 and the Pass Plan stay open to all members as Beta.

## What changes

- CBT and Module 2 are tagged **Alpha** (in place of Beta). Module 1 and the Pass Plan stay Beta.
- A member is in the **alpha group** when their Neon Auth role includes `alpha`
  (`neon_auth."user".role`, e.g. `alpha` or `user,alpha`; Better Auth keeps several roles
  comma-separated). Testers are added in the Neon console's SQL Editor:
  `update neon_auth."user" set role = 'alpha' where email = '…';`
- **Out of sight** for everyone else: Alpha courses are left out of the member nav and the members
  page. Opening one by its link (signed in or out) shows "This course isn't open yet" with a link
  to the members page. Alpha course pages are `noindex`.
- Testers see them as now, with the Alpha tag.
- Anything later marked Alpha follows the same rule (`stage: 'alpha'` in `src/lib/course-list.js`).
- Progress is unchanged: areas done in the Pass Plan or Module 1 still count in an Alpha course
  once its tester opens it.

## How (decided)

- Go reads `role` alongside the user it already loads on each request (`neonUser`) and `/api/me`
  returns `user.alpha: true|false`. The role is a display label only: nothing in Go allows or
  refuses an action by it.
- Member pages (rendered per request) take `alpha` from `getMe()`. Static pages (course pages, and
  the member nav on them) ask `/api/me` from the browser once a page, with the member's token, and
  remember the answer for the tab (sessionStorage) so the nav doesn't flicker between pages.
  Until the answer arrives, Alpha items stay hidden.
- No admin page and nobody gets Neon's `admin` role: managing testers stays in the Neon console,
  behind the Neon login (see the security discussion: an admin role can change any account, and the
  site signs in with emailed links and Google only).

## Non-goals

- Hiding the course data from the static JavaScript. The lessons are the site's public videos and
  guidance; "out of sight" is enough for a trial.
- An admin page or a Vercel Flags setup.

## Approaches considered

- **Neon role (chosen):** the group lives with the member, Go already reads that table, no new
  service. Adding a tester is one SQL line.
- **Vercel Flags with an email list:** a dashboard to edit the list, but a new dependency, a
  server-side evaluation the static pages don't have, and the list sits apart from the members.
- **Admin page in the site:** rejected on security grounds (above).
