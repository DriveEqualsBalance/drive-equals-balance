/** Partnership / contact inbox (footer, partner section). */
export const PARTNER_EMAIL = 'contact@driveequalsbalance.com'

/** How long an emailed sign-in link works (Neon Auth's magic-link setting; 10 minutes on every branch). */
export const SIGN_IN_LINK_MINUTES = 10

/** The sign-in page waits this long before it offers "Send another link". */
export const RESEND_WAIT_SECONDS = 60

/** The "Last updated" date on /privacy/ and /terms/. Change it whenever either page's meaning changes. */
export const LEGAL_UPDATED = '19 December 2026'

/**
 * Who runs the site, as /privacy/ and /terms/ state it (UK GDPR Art. 13; E-Commerce Regulations 2002
 * need a name and a geographic postal address, not a PO box). While `address` is null both pages
 * show a draft notice and ask search engines not to index them.
 */
export const OPERATOR = { name: 'Dan Norford', address: null }
