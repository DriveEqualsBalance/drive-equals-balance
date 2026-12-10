# Drive Equals Balance — Design Document

This describes the site as it exists on the `design-review-updates` branch, including the accessibility and polish pass from the design review (contrast tokens, light-only content pages, landmarks and skip link, hero video controls, compact nav). Every claim points to a file; line numbers in §6 refer to the tree before that pass. For planned work, see `docs/specs/members-platform.md`, a draft spec for a Cloudflare-hosted members area that is not built yet.

---

## 1. Overview

**What it is.** The marketing and content site for *Drive Equals Balance*, the motorcycle training brand of instructor **Dan Norford**. The site pushes visitors to his YouTube lessons, the *Project R1* video series, lesson bookings (an external link to Pass Masters Motorcycle Training) and brand partnerships.

**Audience.** UK learner motorcyclists working through CBT, A1, A2, DAS, Mod 1 and Mod 2. Also prospective sponsors, partners and fellow creators.

**Stack.** Vanilla JS with Vite 8, as a multi-page app with no framework. Each page's HTML is a near-empty shell (`<div id="app">`). A page module renders the whole page with a template string into `innerHTML`.

### Pages

| URL | Entry HTML | Module | Contents |
|---|---|---|---|
| `/` | `index.html` | `src/main.js` | Video hero with "Book a Lesson" and "Watch Free Lessons" CTAs, social icons and a pause/play toggle for the background video. Then the **Project R1 teaser** (`#project-r1`): copy plus a cover image linking to the R1 page. **My Mission** (`#mission`): Dan's intro and an embedded mission video. **Lessons** (`#lessons`): lede, value bullets, a "Watch all videos" button, a featured video, and two horizontal galleries, "More lessons" (4 videos) and "Test routes" (3 videos plus a "Watch more on YouTube" card). Then the shared **Partner** section and the footer. |
| `/r1-series.html` | `r1-series.html` | `src/r1-series.js` | Photo hero (R1 cover) with "Where to watch" and "More free lessons" CTAs. **What is Project R1?** (`#overview`): copy plus a fact card (format, tests, bike, schedule). **Collaboration** (`#collab`): Dan and Francis Noakes of Driving School TV, with an embedded intro video. **Where to watch** (`#watch`): channel links, or an embed if `r1SeriesYoutubeVideoId` is set. **Sponsors** (`#sponsors`): four logos. Then Partner and the footer. |
| `/test-plan/` | `test-plan/index.html` | `src/test-plan.js` + `src/test-feedback-data.js` | **Test feedback** tool (beta), on a dark full-page layout with a solid dark nav (`<body data-nav-theme="dark">`). Linked from the nav as **Test plan** (`aria-current` on this page); still `noindex`. The user picks Module 1 or Module 2, can optionally add a photo of their DVSA report as a local reference (never uploaded or saved), and copies the faults into a checklist that mirrors the report: per item, a riding-fault stepper (0–20) and S (serious) / D (dangerous) checkboxes, only for the boxes that item has on the real report. Common items show by default; "Show all items" reveals the rest. An optional note (max 500 chars) can be added. "Build my practice plan" lists marked items, serious/dangerous first, then by riding-fault count, each with what the examiner looks for, drills and a channel video. The plan can be printed or copied as text. Entries, notes and the module choice persist in `localStorage` (`deb.testFeedback.v1`), kept separately per module. No Partner section. Shared footer. |

---

## 2. Visual design system

All styles live in one global stylesheet, `src/style.css` (about 3,000 lines). Every page module imports it. It uses native CSS nesting (`&`, nested `@media`).

### 2.1 Colour

The content pages (home, Project R1) are **light-only**: `:root` sets `color-scheme: light`, and there is no `prefers-color-scheme: dark` token block, so the pages look the same whatever the OS setting. The dark test-plan page opts in with `body[data-nav-theme='dark'] { color-scheme: dark; }` and its own tokens (below).

**Root tokens** (`:root` in `src/style.css`):

| Token | Value | Use |
|---|---|---|
| `--accent` | `#FF6600` | Brand orange. Fills (primary buttons, `.watch-all-videos`, gallery CTA card, nav CTA, beta tag), decoration (bullets, borders) and **orange text on dark surfaces** (hero eyebrow, footer headings and partner links, feedback eyebrow and h2s). |
| `--accent-hover` | `#e65c00` | Hover fill for orange buttons. |
| `--accent-strong` | `#C2410C` | **Orange text on light surfaces**: h2, `.mission__eyebrow`, `.r1-series__fact-label`, `.featured__inline-link`, `.featured__collab-link`, current nav item on the light bar. Also the light-surface focus ring and the "Serious" badge fill. 5.18:1 on `#fff`, 4.96:1 on `#f9fafb`. |
| `--accent-strong-hover` | `#9A3412` | Hover for orange text links on light (7.31:1). |
| `--on-accent` | `#111111` | Text on orange fills (6.43:1 on `--accent`, 5.30:1 on `--accent-hover`). Icons on orange fills are made black with `filter: brightness(0)`. |
| `--focus-ring` | `var(--accent-strong)` | Focus outline colour. Overridden to `var(--accent)` on dark surfaces: `.site-nav` (except `.site-nav--on-light`), `#center` (hero) and `.site-footer`; and to `var(--accent-on-dark)` on the feedback page. |
| `--text`, `--text-h` | `#111827` | Root text and h1 colour default. Dark surfaces pin their own colours (hero h1, nav brand/toggle, footer, feedback page are white). |
| `--bg` | `#ffffff` | Root background. |
| `--accent-bg`, `--accent-border` | `rgba(255,102,0,0.1)`, `rgba(255,102,0,0.5)` | Footer collab-link hover only. |
| `--border` | `rgba(255,255,255,0.14)` | Footer collab-link border; `.ticks` markers (invisible on white). |
| `--code-bg`, `--social-bg`, `--shadow`, `--mono` | — | Left over from the Vite template and unused by the site. |

**Feedback-page tokens** (`body[data-nav-theme='dark']`):

| Token | Value | Use |
|---|---|---|
| `--surface-dark` | `#151515` | Page background (under an orange radial glow `rgba(255,102,0,0.17)`). |
| `--field-bg-dark` | `#101010` | Stepper input and notes textarea. |
| `--accent-on-dark` | `#FF9A58` | Links and `.text-button` on the panel (7.59:1). |
| `--accent-on-dark-hover` | `#FFB788` | Their hover. |
| `--danger` | `#B91C1C` | "Dangerous" badge fill (white text 6.47:1). |
| `--danger-accent` | `#EF4444` | `accent-color` of the D checkbox. |
| `--danger-text` | `#FFB4A1` | Error status text (9.32:1). |
| `--danger-border` | `#FF8F70` | Checklist header rule when the form is invalid. |
| `--focus-ring` | `var(--accent-on-dark)` | Focus outlines on the page (the nav and footer keep `--accent`). |

**Hard-coded palette.** Neutral greys are still literals:

- **Light content sections** use Tailwind-style grays: background `#fff`, alternate `#f9fafb`, border and divider `#e5e7eb`, body text `#000` and `#111827` (also the h3 colour), secondary `#1f2937`, `#374151` and `#4b5563`, muted `#6b7280`, CTA tile `#f8f9fb` / `#e8eaef`, hover border `#9ca3af`.
- **Dark surfaces**: the footer is `#000`; the home hero falls back to a dark gradient (`#1c1410` to `#0a0a0c` under an orange glow) behind the video; the mobile nav menu is `rgba(8,8,10,0.97)`; the solid dark nav is `rgba(17,17,17,0.94)`.
- **Third-party brand accents** on partner CTAs: Instagram `#c13584`, YouTube `#cc0000`.
- **White-alpha text on dark**: 0.92 (nav and footer links), 0.78 (footer body), 0.76, 0.68, 0.62 and 0.55 (feedback copy, from strongest to weakest), 0.6 (footer meta, 7.37:1 on `#000`).

### 2.2 Typography

- **Font stacks** (`style.css:15-17`): `--sans` and `--heading` are both `system-ui, 'Segoe UI', Roboto, sans-serif`. No web fonts are loaded.
- **Root**: `font: 18px/145%`, `letter-spacing: 0.18px`, dropping to **16px at ≤1024px** (`style.css:19-31`). Antialiasing is on and `font-synthesis` is off.

| Role | Selector | Size / weight / tracking |
|---|---|---|
| Display (hero) | `h1` | 56px / 500 / −1.68px, line-height 1.12 in the hero; 36px at ≤1024px (`style.css:69-80`, `1297-1304`) |
| Display (feedback) | `.feedback-hero h1` | `clamp(2rem, 6vw, 3.4rem)` / lh 1.08 / −0.04em |
| Section title | `h2`, `.mission__title`, `.lessons__title` | `clamp(1.5rem, 1.2rem + 1vw, 2rem)` / 600 / −0.02em / lh 1.15 (24px at 375px, 36px at ≥1440px). `--accent-strong` on light; `--accent` on dark (`:where(.feedback-page) h2`, `.site-footer h2`) |
| Sub-section (h3) | `.lessons-gallery__title`, `.partner__aside-title` | 1.15rem / 600 / −0.01em, `#111827`. Always smaller than h2. |
| Footer heading | `.site-footer h2` | 1.35rem / 600 / −0.03em, `--accent` |
| Eyebrow | `.hero-eyebrow` (`--accent`), `.mission__eyebrow` (`--accent-strong`) | 0.8rem / 600 / 0.14em / uppercase |
| Eyebrow variants | `.feedback-eyebrow` (0.78rem / 700 / 0.12em), `.r1-series__fact-label` (0.7rem / 700 / 0.12em) | |
| Lede | `.hero-lede`, `.free-lesson-lede`, `.partner__lede` | 1.05rem / lh 1.55 |
| Body | `.mission__body p`, `.partner__body p` | 0.98rem / lh 1.62–1.65 |
| Small / meta | captions 0.9rem, footer meta 0.8125rem, disclaimer 0.78rem | |

### 2.3 Spacing, layout and containers

- **Full-bleed bands, centred content**: the light sections (`.mission`, `.featured`, `#lessons`, `.partner`) span the full viewport, so their white or `#f9fafb` background and 1px `#e5e7eb` top divider run edge to edge. The content width lives on the inner wrappers (`.mission__inner`, `.featured__inner`, `.lessons__inner`, `.partner__layout`): `max-width: 1062px; margin-inline: auto` (the old 1126px band minus its 32px padding). The footer inner area is `max-width: 1126px` inside a full-bleed black footer.
- **Landmarks**: on home and Project R1, everything between the nav and the footer (hero included) is wrapped in `<main id="main" class="site-main" tabindex="-1">`. `.site-main` is a flex column (`flex: 1 0 auto`) so the hero's `flex-grow` still works. The test-plan page's `<main class="feedback-page" id="main" tabindex="-1">` is the same target.
- **Section padding**: 32px desktop and 24px/20px at ≤1024px (`.mission`/`.featured`). `#lessons` uses 40/32/44px and `.partner` uses 44/32/48px.
- **Two-column grid**: `.mission__grid` and `.lessons__grid` are `minmax(0,1fr) minmax(0,1fr)` with `column-gap: clamp(2rem, 5vw, 3rem)` and `align-items: start` (copy stays under its heading), stacking at ≤900px. Lessons puts the video on the left and the copy on the right (via `order`), so it alternates with Mission's copy-left layout. `.partner__layout` is 1.15fr / 0.85fr.
- **Readable measure**: copy blocks are capped at `38rem`, titles at `40rem`, and stacked media at `36rem`.
- **Feedback page**: a centred `min(100%, 760px)` hero column and a `min(100%, 1040px)` panel. At ≥900px the photo aside (220–300px, sticky) sits beside the checklist.
- **Gaps** mostly fall between 0.55rem and 1rem in lists. Responsive gutters use `clamp(16px, 3vw, 28px)`.
- **Radii**: 6px (footer links), 8px (buttons, nav links, inputs, CTA tiles), 10px (video frames, cards, cover image), 12px (partner aside, upload box), 16px (feedback panel), 999px (pills: nav CTA, footer collab link, module radio chips, social icons).
- **Elevation**: one recurring "media shadow", `0 4px 6px -1px rgba(0,0,0,.08), 0 12px 24px -4px rgba(0,0,0,.12)`, with a stronger hover variant.

### 2.4 Breakpoints

| Width | Effect |
|---|---|
| ≤480px | Hero CTAs stack at equal width (`min(100%, 20rem)`, 48px tall). |
| ≤520px | Checklist rows put the label on its own line, with the stepper and S/D below under their headers (`grid-template-columns: minmax(0,1fr) var(--stepper-col) 48px 48px`); headers shorten to S / D with a "What do S and D mean?" toggle. Also hides `.site-nav__brand-text`, a class no markup uses. |
| ≤600px | Tighter feedback-page padding. |
| ≥640px | The lesson gallery shows 2 items per view. |
| ≤768px / ≥769px | Nav switches between hamburger and inline. The logo is 44px on mobile; on desktop it is 100px over the hero and 48px once compact (see §2.6). `--site-nav-offset` is 52px on mobile and 100px + 0.85rem on desktop (the tall over-hero bar); `scroll-padding-top` is 4.5rem on mobile and 5rem on desktop (clears the compact bar). Hero social icons are hidden on mobile, and the video hero gets 76px bottom padding for the pause toggle. JS nav fade applies only on mobile. |
| ≤899px / ≥900px | Feedback page: photo aside stacks above the checklist; the upload box becomes a ~56px single row and its hint is hidden. |
| ≤900px / ≥901px | Two-column grids stack. The R1 caption is centred on mobile and left-aligned on desktop. |
| ≤1024px / ≥1025px (and ≥1024px) | Root font drops to 16px and h1 shrinks (h2 scales fluidly). The hero keeps nav-aware top padding (`calc(var(--site-nav-offset) + 16px)`) with `min-height: max(min(52svh, 520px), calc(var(--site-nav-offset) + 340px))`. Section padding shrinks. The footer goes to one column, or three on desktop when `PARTNER_EMAIL` is set. The gallery shows 4 per view at ≥1024px. |

### 2.5 Imagery and video

- **Home hero**: `public/hero-background.mov` (about 54 MB) in a muted, looping `<video class="hero-background" playsinline>` with `object-fit: cover`. It has **no `autoplay` attribute**: `main.js` calls `play()` only when `prefers-reduced-motion` is not `reduce`, and follows changes to that media query (pausing when it turns on, resuming when it turns off unless the user paused). `preload` is `none` under reduced motion, otherwise `metadata`. A `.hero-video-toggle` button (44×44, bottom-left of the hero, inline SVG pause/play icons) toggles playback; its `aria-label` ("Pause background video" / "Play background video") and icon follow the video's real `play`/`pause` events. If the source fails (an `error` on the `<video>` or its last `<source>`, or `play()` rejecting with `NotSupportedError`), the toggle hides and the existing console warning suggesting an H.264 MP4 is logged. The video itself is transparent over a dark brand gradient on `.hero-bg` (`.hero-container--video`), so a paused-before-first-frame or undecodable video shows the gradient, not a black box. There is no poster image or MP4/WebM source yet.
- **R1 hero**: `src/assets/r1-cover.JPG` as `<img class="hero-background hero-background--cover">` with `fetchpriority="high"`. The same image is the 16:9 teaser cover on the home page.
- **Scrim**: `.hero-bg-overlay` stacks two radial gradients and a linear gradient of black (0.22 to 0.52 alpha). The R1 page uses a lighter version (`.hero-container--r1-cover`).
- **Hero band height**: `min-height: min(52svh, 520px)`, raised at ≤1024px so the copy clears the nav (§2.4).
- **YouTube embeds** use one of three wrappers that behave the same way: `.mission__video`, `#lessons .video-container` and `.lessons-gallery__embed`. Each gives a 16:9 iframe with a 10px radius, the media shadow and `min-height` 200px or 160px. Only the first gallery item loads eagerly.
- **Icons**: an SVG sprite at `public/icons.svg`, used through `<svg><use href="${assetBase}icons.svg#…">`. The site uses `youtube-icon`, `instagram-icon`, `subscribe-icon` and `email-icon`. The sprite also contains unused template icons (bluesky, discord, github, x, documentation, social). Icons on dark backgrounds are made white with `filter: brightness(0) invert(1)`; icons on orange fills are made black with `filter: brightness(0)`.
- **Logo**: `src/assets/logo.png`, shown only in the nav.
- **Sponsor logos**: `src/assets/PassmastersMC.webp`, `rnc-logo.png`, `macna-logo.svg` and `chigee-logo.webp`, capped at `max-height: 72px; max-width: min(280px, 42vw)`.

### 2.6 Components

**Skip link**: `<a class="skip-link" href="#main">Skip to content</a>` is the first child of the header on every page (`src/site-nav-html.js`). It sits off-screen (`top: -3rem`) and drops to `top: .5rem` on focus: `#111` pill, white text.

**Site nav**: `.site-nav` (`src/site-nav-html.js`, `src/init-site-nav.js`)
- A fixed header (`z-index: 200`). `.site-nav__bar` contains `.site-nav__brand` (the logo), `.site-nav__toggle` (a hamburger with three `.site-nav__toggle-bar` that animate into an X; labelled "Open menu" / "Close menu") and `.site-nav__menu` > `.site-nav__list`.
- Links: Mission, Lessons, Project R1, and **Partner** as a pill CTA (`.site-nav__link--cta`, `--accent` fill, `--on-accent` text, `border-radius: 999px`). The Test feedback page has no nav entry. The current page gets `aria-current="page"`, 600 weight, `--accent` over dark and `--accent-strong` on the light bar.
- States:
  - `.site-nav--menu-open` opens the mobile menu, which drops down via a `max-height` animation.
  - `.site-nav--on-light` gives a white 0.96–0.97 bar with dark text and sets `--focus-ring: var(--accent-strong)`. JS adds it once the hero (`#center`) has scrolled under the nav and the nav is not over the footer.
  - `.site-nav--compact` (desktop CSS only, ≥769px): once the hero has scrolled away, the bar drops to `min-height: 64px` with a 48px logo (about 68px tall), matching the solid dark bar. It stays on over the footer. JS decides "past the hero" against the cached height of the tall over-hero bar, so the threshold doesn't move as the bar shrinks. The logo size transitions over 0.2s, off under reduced motion.
  - Over the hero the bar is transparent (100px logo on desktop). On mobile, JS fades the custom properties `--site-nav-bg-alpha` (0.72 to 0.22) and `--site-nav-blur` (14px to 6px) over the first 420px of scroll.
  - `.site-nav--solid-dark`: pages without a hero opt in with `<body data-nav-theme="dark">` (the test-plan page). The bar is `rgba(17,17,17,0.94)` with blur, 64px tall and a 48px logo on desktop; `--site-nav-offset` is 63px mobile / 68px desktop. JS skips the scroll fade and theme switching.
- Behaviour: the menu closes on link click, outside click or Escape. `aria-expanded` and `aria-label` are kept in sync.

**Hero**: `#center.hero-container` (`--focus-ring: var(--accent)`), with `.hero-bg`, `.hero-background`, `.hero-bg-overlay`, `.hero-main` (`.hero-eyebrow`, white `h1`, `.hero-lede`), `.hero-ctas`, `.hero-social` and, on home, `.hero-video-toggle` (§2.5). `.hero-social` (shared `getHeroSocialHtml()` in `src/hero-social-html.js`) is three 44×44 round icon links at 0.85 opacity on a `rgba(0,0,0,.35)` disc, bottom-right, hidden at ≤768px. Their `aria-label`s include "(opens in a new tab)".

**Buttons**: `.btn` with `.btn--primary` or `.btn--secondary` (`style.css:1325-1381`)
- `.btn`: 600 weight, 1rem, `padding: .7rem 1.4rem`, 8px radius, 2px border, focus ring `2px solid var(--focus-ring)` offset 3px. Presses down 1px on `:active` (also `.watch-all-videos`, `.partner__cta`, `.lessons-gallery__cta-card`), only without reduced motion.
- `--primary`: `--accent` fill with `--on-accent` (#111) text. "Book a Lesson" adds an `aria-hidden` ↗ (`.btn__ext`).
- `--secondary`: a glass button for dark backgrounds: `rgba(255,255,255,.1)` fill, `rgba(255,255,255,.5)` border, `backdrop-filter: blur(8px)`.
- Button-like variants with their own styles: `.watch-all-videos` (an orange button with a black YouTube icon), `.lessons-gallery__cta-card` (an orange 16:9 tile), `.feedback-submit` (a modifier for `<button>`s), `.text-button` (a link-style button, `--accent-on-dark`; `.text-button--muted` is white 0.62, used for "Clear saved plan") and `.site-nav__link--cta`.

**Cards and panels**
- `.featured__teaser-link` / `.featured__teaser-cover`: clickable 16:9 cover with the media shadow.
- `.r1-series__fact-card`: `#f9fafb` background, `#e5e7eb` border, 10px radius, holding `.r1-series__fact-list` with `.r1-series__fact-label` eyebrows.
- `.partner__aside`: white card with a 12px radius containing `.partner__cta` tiles. Each tile has a 3px coloured left border: `--instagram`, `--youtube` or `--email`. On hover the other three borders darken to `#9ca3af`; the brand left border stays.
- `.feedback-panel`: translucent white (0.055) panel with a 16px radius, holding:
  - `.module-choice`: Module 1 / Module 2 radio pills.
  - `.feedback-photo` > `.upload-box`: an optional dashed drop zone with an invisible full-size file input over it, plus `.image-preview` (object URL, opens full size) and `.upload-note` (privacy line).
  - `.report-checklist`: a `fieldset` with `.report-checklist__head` and `.report-row`s grouped by `.report-group` (as on the DVSA report). Header and rows share `grid-template-columns: minmax(0,1fr) var(--stepper-col) 84px 84px`, where `--stepper-col: calc(80px + 2.75rem + 4px)` is the stepper's own width, so the "Riding faults" header, each `.stepper` (− / number / +) and the `.report-row__none` "–" for items without that box share one column centre. `.report-row__flag` holds the S / D checkboxes. Marked rows get `.report-row--marked` (orange tint).
  - `.feedback-actions`: "Build my practice plan" and "Clear saved plan" (`.text-button--muted`, rendered `hidden` unless a fault in either module or a note is saved; confirm text "Clear all saved faults and notes for Module 1 and Module 2?").
  - `.skill-results`: the plan. `.plan-item` cards (3px orange left border) with `.fault-badge` pills (`--danger` for Dangerous, `--accent-strong` for Serious), drills and a `.plan-item__video` link; `.plan-notes`; `.results-actions` (print, copy as text, edit). `.skill-results--stale` dims the plan after edits. `@media print` prints only the plan.

**Lists**: `#lessons .value-bullets` uses orange square bullets drawn with `::before`. `.r1-sponsors__list` is a centred, wrapping logo row.

**Galleries**: `section.lessons-gallery` (labelled by its h3) > `.lessons-gallery__scroller` (`position: relative`, so off-screen `.visually-hidden` cues don't widen the page) is a horizontal `scroll-snap-type: x mandatory` scroller (`tabindex="0"`, `role="list"`) holding `.lessons-gallery__item` children: 85vw/320px wide, 2 per view at ≥640px and 4 per view at ≥1024px.

**Partner section**: `#partner.partner`, rendered by `src/partner-section-html.js`. It has a `#f9fafb`-to-white gradient background, a main column (h2, `.partner__lede`, `.partner__body`) and an aside ("Get in touch") with Instagram, YouTube and an Email CTA (shown only if `PARTNER_EMAIL` is set).

**Footer**: `.site-footer`, rendered by `src/site-footer-html.js` (`style.css:1631-1935`)
- Black background. `.site-footer__inner` is a 2-column grid, or 3 columns (`--three-cols`, ratio 1 / 1 / 1.35) when an email is configured.
- Blocks:
  - **Partners**: `.site-footer__partner-link`, orange links with a CSS chevron drawn by `::after`, plus `.site-footer__collab-link`, a pill linking to `#partner`.
  - **Social**: `.site-footer__social-link`, icon plus label.
  - **Contact**: `.site-footer__contact-link`.
- Columns are divided by `rgba(255,255,255,.12)` lines. All links have a 44px minimum height.
- `.site-footer__meta` holds the © line (white 0.6), plus a Home link on sub-pages.
- The footer sets `--focus-ring: var(--accent)`.

**Decorative**: `.ticks` (`main.js:184`) draws small triangle markers in `var(--border)`.

### 2.7 Focus and motion

- Focus uses `:focus-visible` with a `2px solid var(--focus-ring)` outline and a 2–4px offset everywhere. `--focus-ring` is `--accent-strong` on light surfaces (5.18:1 on white), `--accent` on the hero, transparent/dark nav and footer (7.15:1 on black), and `--accent-on-dark` on the feedback page. The nav CTA keeps a white outline over dark and uses `--focus-ring` on the light bar.
- `prefers-reduced-motion: reduce`: no smooth scrolling; the hero video doesn't autoplay (`preload="none"`); no nav bar, logo-size, mobile-menu or hamburger transitions; no `:active` press transforms; no footer chevron nudge; scroll-into-view on the feedback page is instant.
- Hover transitions run 0.15–0.2s with `ease`.
- **New-tab cue**: every `target="_blank"` link with visible text contains `<span class="visually-hidden"> (opens in a new tab)</span>` (`NEW_TAB_HTML` in `src/site-constants.js`; `.visually-hidden` is in the shared styles). Icon-only links put the cue in their `aria-label`.

---

## 3. Content and tone

- **Voice**: first person, from Dan ("I'm Dan, a motorcycle training instructor…", "I'd love to hear from you"). The tone is warm, practical and encouraging, and keeps coming back to *real* confidence, *proper* control and safety beyond the test: "not just pass a test".
- **Locale**: British English: *licence*, *manoeuvres*, *practise* as a verb, *judgement*. It uses UK licensing terms (CBT, A1, A2, DAS, Mod 1, Mod 2, DVSA, Category A, "Show Me Tell Me"). ("levelling up" in the home hero).
- **Typography in copy**: curly apostrophes via `&rsquo;`, and em dashes in titles ("Drive Equals Balance — Mod 1").
- **Feedback tool copy** is plainer, instructional second person ("Copy the faults from your report"), with a beta note and a disclaimer that it doesn't replace advice from an instructor or the DVSA.

**Recurring content types**

| Type | Where | Shape |
|---|---|---|
| Lesson videos | `main.js:15-20` `lessonGalleryVideos` | `{ id, title }` YouTube IDs |
| Test-route videos | `main.js:26-39` `testRouteGalleryVideos` + `MOD2_TEST_ROUTES_PLAYLIST` | `{ id, title }` |
| Single featured embeds | mission (`dsiLphjd0XM`), lessons (`42WVzo9OBtU`), R1 intro (`vMC5i_98EAI`) | inline iframes |
| Project R1 series | `r1-series.js`: fact card ("Seven episodes, London-based", schedule "May and June 2026"), `r1SeriesYoutubeVideoId` (currently `''`) | There is **no episode list**. Episodes live on YouTube. |
| Sponsors / partners | `r1-series.js:178-240` logo list; `site-footer-html.js:37-69` text links | Pass Masters, RNC Motorcycles, MACNA, Chigee |
| Test report items | `src/test-feedback-data.js` `reportItems.mod1` / `.mod2` | `{ id, label, group?, lookingFor, drills[], common?, marks?, video? }`, mirroring the DVSA report (16 Mod 1 items, still a draft; 43 Mod 2 items). Also `videos`, `defaultVideo`, `passRules`, `moduleNames`, `CHANNEL_URL`. |
| Social / contact | YouTube `@driveequalsbalance`, Instagram `drive.equals.balance`, `PARTNER_EMAIL` in `src/site-constants.js` | |
| Collaborator | Francis Noakes, Driving School TV (`@drivingschooltv`) | |

---

## 4. Architecture

### 4.1 Build

- `package.json` scripts: `npm run dev` (`vite`), `npm run build` (`vite build` to `dist/`), `npm run preview`. The only dependency is `vite ^8.0.1` (dev).
- `vite.config.js` declares a multi-page `build.rollupOptions.input` with entries `main` (`index.html`), `r1Series` (`r1-series.html`) and `testPlan` (`test-plan/index.html`). A small plugin redirects `/test-plan` to `/test-plan/` in dev and preview.
- **Base path**: every module computes URLs from `import.meta.env.BASE_URL` (`assetBase`, `homeUrl`, `r1SeriesPageUrl`, and `testPlanUrl` in `test-plan.js`). The site can therefore be served from a sub-path. This boilerplate is repeated at the top of each page module.
- Assets imported in JS (`src/assets/*`) are hashed by Vite. `public/*` (the video, icon sprite and favicons) is served as-is and referenced through `${assetBase}…`.
- Hosting today is Vercel as a static site, according to `docs/specs/members-platform.md` §2. The repo has no hosting config.

### 4.2 Rendering model

Each page module:
1. imports `./style.css` and the logo or other assets;
2. builds the nav, content and footer HTML as one template literal and assigns it to `document.querySelector('#app').innerHTML`;
3. wires up behaviour (the hero video in `main.js`, the form in `test-plan.js`);
4. calls `initSiteNav()`.

Shared fragments are plain functions that return HTML strings:

| Module | Export | Role |
|---|---|---|
| `src/site-nav-html.js` | `getSiteNavHtml({ heroImg, homeUrl, r1SeriesPageUrl, currentPage })` | Header markup including the skip link. `currentPage` is `'home' \| 'project-r1' \| 'test-plan'`; `'project-r1'` and `'test-plan'` set `aria-current` on their links. The Test plan link is built from `homeUrl` (`${homeUrl}test-plan/`). |
| `src/init-site-nav.js` | `initSiteNav()` | Scroll fade (mobile), `--on-light` / `--compact` switching based on `#center` and `.site-footer` positions, mobile menu toggling. Pages with `<body data-nav-theme="dark">` get `.site-nav--solid-dark` and skip the scroll logic; other pages need `#center`. |
| `src/hero-social-html.js` | `getHeroSocialHtml(assetBase)` | Hero social icon links (home and R1). |
| `src/site-footer-html.js` | `getSiteFooterHtml({ assetBase, homeUrl, currentPage })` | Footer. Non-home pages get a Home link. |
| `src/partner-section-html.js` | `getPartnerSectionHtml({ assetBase })` | `#partner` section (home and R1). |
| `src/site-constants.js` | `PARTNER_EMAIL`, `NEW_TAB_HTML` | `contact@driveequalsbalance.com`; when blank, the email CTA and the footer contact column disappear. `NEW_TAB_HTML` is the hidden "(opens in a new tab)" span. |
| `src/main.js` | — | Home page, gallery builder `buildLessonsGalleryHtml()`, hero video playback and pause toggle (§2.5). |
| `src/r1-series.js` | — | R1 page, conditional `watchSectionMediaHtml`. |
| `src/test-plan.js` | — | Feedback tool. State `{ module, entries: { mod1, mod2 }, notes, showAll }` is loaded from and saved to `localStorage` (`deb.testFeedback.v1`), with entries normalised against each item's `marks`. `renderChecklist()` builds the rows from `reportItems`; `renderResults()` builds the plan, escaping text with `escapeHtml()`. Also print, copy-as-text and clear. The photo is only previewed through an object URL, never uploaded, read or saved. |
| `src/test-feedback-data.js` | `reportItems`, `videos`, `passRules`, … | Feedback tool content (§3). |

### 4.3 Data sources

There is no backend and no fetch calls. All content is hard-coded in the JS modules: arrays at the top of `main.js`, `src/test-feedback-data.js`, and inline markup elsewhere. The only persisted state is the feedback tool's `localStorage` entry.

### 4.4 Third-party scripts and embeds

- **Google Analytics** (`gtag.js`, `G-BYXXKSFK7M`) in `index.html` and `r1-series.html`, not `test-plan/index.html`.
- **Contentsquare** (`t.contentsquare.net/uxa/c73a54caab0bd.js`), loaded synchronously in `<head>` of `index.html` and `r1-series.html`, not `test-plan/index.html`.
- **YouTube** iframes from `youtube.com/embed/…`, not `youtube-nocookie.com`.
- There is no cookie-consent mechanism. The members spec §8.7 flags this.

---

## 5. Conventions

- **CSS naming**: BEM-ish. Blocks are `site-nav`, `site-footer`, `mission`, `featured`, `lessons`, `lessons-gallery`, `partner`, `r1-series`, `r1-sponsors`, `feedback-*`, `report-checklist`, `report-row`, `stepper`, `skill-results` and `plan-item`. Elements use `__` and modifiers use `--`, e.g. `.btn--primary`, `.partner__cta--youtube`, `.site-nav--on-light`. Page-specific blocks are prefixed (`r1-series__`, `r1-sponsors__`). Section *layout* classes are reused across pages: R1 sections use `.mission`, `.mission__grid`, `.mission__title` and `.mission__eyebrow` even when they aren't about the mission.
- **IDs**: section anchors are short lowercase (`#mission`, `#lessons`, `#partner`, `#watch`). Each section uses `aria-labelledby="<id>-heading"`. The hero is always `#center`, because the nav theme logic needs it. The skip-link target is always `<main id="main" tabindex="-1">`.
- **Colour**: orange text on light surfaces uses `--accent-strong`; orange text on dark uses `--accent`; text on orange fills uses `--on-accent`; focus outlines use `var(--focus-ring)` and dark containers override the token rather than the outline.
- **JS**: camelCase consts. `get…Html()` returns a markup string and `init…()` attaches behaviour. One module per page.
- **External links** always use `target="_blank" rel="noopener noreferrer"` and include `${NEW_TAB_HTML}` (or "(opens in a new tab)" in the `aria-label` for icon-only links).
- **Strings** are escaped with `.replace(/"/g,'&quot;')` for iframe titles (`main.js:51`) and a small entity map in `test-plan.js:166`.

### How to add things, following existing patterns

**A new page**
1. Create `<page>.html` at the repo root. Copy `r1-series.html`: meta description, favicon, analytics snippets and `<div id="app">` plus `<script type="module" src="/src/<page>.js">`.
2. Add it to `build.rollupOptions.input` in `vite.config.js`.
3. Create `src/<page>.js`. Import `./style.css`, `./assets/logo.png`, `getSiteNavHtml`, `getSiteFooterHtml` and `initSiteNav`, and recompute `assetBase`, `homeUrl` and the page URLs. Render the nav, then `<main id="main" class="site-main" tabindex="-1">` containing a hero with **`id="center"`** (needed by `init-site-nav.js`) and the content, then the footer. A page without a hero instead sets `<body data-nav-theme="dark">` for the solid dark bar (as `test-plan/index.html` does). Call `initSiteNav()` at the end.
4. To list it in the nav, add a `<page>PageUrl` option, a `currentPage` value and an `<li>` in `src/site-nav-html.js`, then pass the new URL from **every** page module (`main.js`, `r1-series.js`, `test-plan.js`).
5. Optionally extend the `currentPage` JSDoc in `site-footer-html.js`.

**A new lesson or test-route video**: append `{ id, title }` to `lessonGalleryVideos` or `testRouteGalleryVideos` in `src/main.js`. The gallery sizes itself (4 per view on desktop).

**A Project R1 episode or trailer**: set `r1SeriesYoutubeVideoId` in `src/r1-series.js:19`. The "Where to watch" section then swaps the channel links for an embed. Update the fact card (`r1-series.js:117-124`) and the meta description in `r1-series.html` if the episode count or schedule changes (see commit `234997c`).

**A new sponsor** (pattern from commits `65742d1` and `a38578d`):
1. Add the logo to `src/assets/`.
2. In `src/r1-series.js`, import it and add an `<li class="r1-sponsors__item">` with an `a.r1-sponsors__link` and an `img.r1-sponsors__logo`, with intrinsic `width`/`height` and descriptive `alt`.
3. Add a matching `a.site-footer__partner-link` in `src/site-footer-html.js`, above the collab link.

**A new report item** (feedback tool): add a `ReportItem` to `reportItems.mod1` or `.mod2` in `src/test-feedback-data.js`, in report order, with a stable kebab-case `id` (saved plans use it), and `marks` if the report doesn't have all three boxes for it. Follow `docs/specs/test-feedback-fix.md`.

**A new icon**: add a `<symbol id="…-icon">` to `public/icons.svg` and reference it with `<use href="${assetBase}icons.svg#…-icon">`, with `aria-hidden="true"` on the `<svg>`.

---

## 6. Observations and recommendations

These are in priority order. Line numbers refer to the tree before the design-review pass.

**Status after the design-review pass** (`design-review-updates`): item 1 (contrast) and item 2 (dark-token leak) are fixed (§2.1). Item 3 is fixed by `.site-nav--solid-dark`. Item 5 is partly fixed: reduced-motion handling, a pause toggle, lighter preload and a CSS fallback; compressed sources and a poster are still to do. Item 6: home title/meta, R1 "seven-part", "levelling", "Show Me Tell Me" are fixed; the schedule copy and the "Where to watch" target are not. Item 7: the hero social markup is shared. Item 10 is fixed (landmarks, gallery `<section>`s, fact card role, hero icon contrast, stale comments). Item 11 is superseded: the photo is optional and the checklist mirrors the report. Item 12: the feedback page's orange/red literals are now tokens; neutral greys are still literals.

### High

1. **The brand orange fails WCAG contrast on white.** `#FF6600` on `#fff` is about **2.9:1**.
   - It is used for every `h2` (`style.css:85`): 24px at weight 500 counts as large text, which needs 3:1, so it narrowly fails.
   - Eyebrows at 0.8rem (`style.css:1005`, `1293`), fact labels at 0.7rem (`style.css:905`), inline links (`.featured__inline-link`, `style.css:812`) and `.featured__collab-link` all need 4.5:1, so they fail clearly.
   - White text on orange buttons (`.btn--primary`, `.watch-all-videos`, `.lessons-gallery__cta-card`, the nav CTA) is the same 2.9:1.
   - Fix: add a darker text-on-light token, e.g. `#C2410C` at about 5.2:1 or `#B34700`. Use it for orange text on white, and either darken button fills or use dark text on them.
2. **Dark-mode tokens leak into hard-coded light sections.**
   - Under `prefers-color-scheme: dark`, `--accent` becomes `#FF8533`, about 2.4:1 on the white sections, which makes item 1 worse. `--bg` turns the side gutters `#16171d` while the sections stay `#fff` (`style.css:34-50` vs `759`, `1061`).
   - In light mode the root `--text` is `#ffffff` on `--bg #ffffff` (`style.css:2-4`). Any text without an explicit colour is invisible on white.
   - Fix: either commit to a light-only theme (`color-scheme: light`, a dark text default) or theme the sections through tokens.
3. **The nav is transparent over the whole `/test-plan/` page.** `init-site-nav.js:22-36` only adds `site-nav--on-light` once `#center` scrolls past. On `test-plan.js:38`, `#center` is the entire `<main>`, so the bar stays transparent: no fill on desktop (`style.css:390-396`) and none on mobile (`style.css:432-437`). The form scrolls underneath a 100px logo and white links. Fix: add a dark solid variant, e.g. `.site-nav--on-dark`, or give the feedback page a short hero band as `#center`.
4. **Analytics without consent, loaded in invalid places.**
   - The gtag snippet sits between `</head>` and `<body>` (`index.html:9-17`, `r1-series.html:13-21`).
   - Contentsquare loads synchronously and blocks rendering (`index.html:7`, `r1-series.html:11`).
   - There is no consent banner (UK PECR, also noted in the spec §8.7). YouTube embeds use the cookie-setting domain.
   - `test-plan/index.html` has no analytics at all, which looks unintentional (or intentional for privacy, in which case document it).
   - Fix: move the scripts into `<head>` with `async`, put them behind consent, and switch embeds to `youtube-nocookie.com`.
5. **The autoplay hero video is heavy, browser-fragile and ignores reduced-motion.** `public/hero-background.mov` is about 54 MB. QuickTime-only playback is admitted in the code itself (`main.js:259-262`). There is no `poster`, no pause control (WCAG 2.2.2) and no `prefers-reduced-motion` check (`main.js:87-90`). Fix: compressed H.264/WebM sources, a poster frame, and pausing or skipping the video when the user prefers reduced motion.

### Medium

6. **Content inconsistencies.**
   - The R1 meta description says a "five-part" series (`r1-series.html:8`), but the fact card says "Seven episodes" (`r1-series.js:119`).
   - The schedule "May and June 2026" (`r1-series.js:122`) and "New episodes land … through 2026" (`r1-series.js:169`) are now stale.
   - The "Where to watch" hero CTA leads to a placeholder because `r1SeriesYoutubeVideoId` is `''` (`r1-series.js:19`), even though an intro video exists (`r1-series.js:150`).
   - Smaller issues: "Show Me tell Me" casing (`main.js:19`), "leveling" (`main.js:96`), and the home `<title>` is still the package slug `drive-equals-balance` with no meta description (`index.html:8`).
7. **Duplicated markup and data.**
   - The sponsor list exists twice: logos in `r1-series.js:181-238` and text links in `site-footer-html.js:38-65`. Move it into one array in `site-constants.js`.
   - The hero social `<nav>` is copied between `main.js:102-120` and `r1-series.js:81-99`.
   - The URL boilerplate is repeated in all three page modules (`main.js:9-12`, `r1-series.js:13-16`, `test-plan.js:7-10`).
8. **Duplicated CSS.**
   - Three identical video wrappers: `.mission__video`, `#lessons .video-container` and `.lessons-gallery__embed` (`style.css:1037-1053`, `1457-1474`, `1531-1547`).
   - The media shadow is copied 6 or more times (`style.css:845`, `1041`, `1462`, `1534`, `1569`).
   - Four eyebrow classes have near-identical rules (`.hero-eyebrow`, `.mission__eyebrow`, `.feedback-eyebrow`, `.r1-series__fact-label`).
   - The section wrapper rules are repeated for `.mission/.featured`, `#lessons` and `.partner` (`style.css:757`, `1055`, `1074`).
   - `.site-footer__block--social` and `--contact` are identical (`style.css:1781-1807`), as are the `.site-footer__social-link` and `__contact-link` rules.
   - The two `aria-current` rules (`style.css:376-382`) say the same thing.
   - Fix: extract shared classes such as `.media-frame`, `.eyebrow` and `.section`, and shadow tokens.
9. **Dead code and assets.**
   - Vite-template CSS: `.hero .base/.framework/.vite`, `code`, `.counter`, `#docs` and `#spacer` (`style.css:98-150`, `1272-1279`, `1601-1607`).
   - Unused selectors: `.site-nav__brand-text` (`style.css:237`), `.site-footer__text` (`style.css:1683`), and every `.ocr-review` rule (`style.css:1999`, `2077`, `2120-2124`, `2196-2220`). The last looks left over from an OCR approach that `test-plan.js` doesn't use.
   - Unused tokens: `--code-bg`, `--social-bg`, `--shadow`, `--mono`.
   - Unused files: `src/assets/hero.png`, `logo-white.png`, `javascript.svg` and `vite.svg`; `public/favicon-1.svg`; and the bluesky, discord, github, x, documentation and social symbols in `public/icons.svg`.
   - `public/favicon.svg` is 664 KB, which is large for a favicon.
10. **Semantics.**
    - `index.html` and `r1-series.html` have no `<main>` landmark. Only `test-plan.js:38` has one.
    - `aria-labelledby` on a plain `<div class="lessons-gallery">` (`main.js:219`, `229`) has no effect without a role. Use `<section>`.
    - `role="presentation"` on the fact card (`r1-series.js:117`) is unnecessary.
    - The hero social icons sit at `opacity: 0.45` (`style.css:695`), which is low contrast for interactive controls.
    - Stale comments: `style.css:163` and `493` say the nav logic lives in `main.js`; it is in `init-site-nav.js`.

### Low

11. **Feedback tool UX.** The photo is required (`test-plan.js:57`, `66`) but never processed. It only gates the "Choose fault areas" button. Either make it optional and say it is for side-by-side reference, or drop it. The JSDoc for `currentPage` in `site-footer-html.js:8` doesn't list `'now'`.
12. **Inconsistent tokens.** Spacing and colour are mostly literals: about 15 gray hex values and a separate `#ff9a58` orange on the feedback page (`style.css:2093`, `2192`, `2218`). A small set of tokens (`--gray-*`, `--radius-*`, `--shadow-media`, `--accent-text`) would make the members pages planned in `docs/specs/members-platform.md` easier to keep consistent.
