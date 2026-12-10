# Drive Equals Balance — Design Document

This describes the site after its migration from Vite to **Next.js 16.5 (App Router) with a Go backend** (branch `migrate-next-16.5`). The pages, URLs, markup and styles are unchanged from the Vite version. Only the way the pages are built and served has changed. Every claim points to a file. For planned work, see `docs/specs/members-platform.md`, a draft spec for a Cloudflare-hosted members area that is not built yet.

---

## 1. Overview

**What it is.** The marketing and content site for *Drive Equals Balance*, the motorcycle training brand of instructor **Dan Norford**. The site pushes visitors to his YouTube lessons, the *Project R1* video series, lesson bookings (an external link to Pass Masters Motorcycle Training) and brand partnerships.

**Audience.** UK learner motorcyclists working through CBT, A1, A2, DAS, Mod 1 and Mod 2. Also prospective sponsors, partners and fellow creators.

**Stack.** Next.js 16.5 App Router with React 19, in JavaScript/JSX. Each page is a React Server Component that is prerendered to static HTML; the nav, hero video and feedback tool are Client Components. A minimal Go HTTP server in `backend/` serves `/api/*`, which Next proxies to it. See §4.

### Pages

| URL | Route file | Main component | Contents |
|---|---|---|---|
| `/` | `src/app/(site)/page.jsx` | (inline) | Video hero with "Book a Lesson" and "Watch Free Lessons" CTAs and social icons. Then the **Project R1 teaser** (`#project-r1`): copy plus a cover image linking to the R1 page. **My Mission** (`#mission`): Dan's intro and an embedded mission video. **Lessons** (`#lessons`): lede, value bullets, a "Watch all videos" button, a featured video, and two horizontal galleries, "More lessons" (4 videos) and "Test routes" (3 videos plus a "Watch more on YouTube" card). Then the shared **Partner** section and the footer. |
| `/r1-series.html` (rewrite) | `src/app/(site)/r1-series/page.jsx` | (inline) | Photo hero (R1 cover) with "Where to watch" and "More free lessons" CTAs. **What is Project R1?** (`#overview`): copy plus a fact card (format, tests, bike, schedule). **Collaboration** (`#collab`): Dan and Francis Noakes of Driving School TV, with an embedded intro video. **Where to watch** (`#watch`): channel links, or an embed if `r1SeriesYoutubeVideoId` is set. **Sponsors** (`#sponsors`): four logos. Then Partner and the footer. |
| `/test-plan/` | `src/app/(tools)/test-plan/page.jsx` | `src/components/TestPlanner.jsx` | **Test feedback** tool (beta, `noindex`) on a dark full-page layout with a solid dark nav. The user picks Mod 1 or Mod 2, can add a photo of their DVSA test report (only previewed locally), enters riding, serious and dangerous faults per report item, can add a free-text note, and gets a practice plan sorted by severity with drills and a video per item. They can print it or copy it as text. No Partner section. Shared footer. |

---

## 2. Visual design system

All styles live in one global stylesheet, `src/style.css` (about 2,270 lines). Both root layouts import it (`src/app/(site)/layout.jsx`, `src/app/(tools)/layout.jsx`). It uses native CSS nesting (`&`, nested `@media`).

### 2.1 Colour

**CSS custom properties** (`src/style.css:1-50`):

| Token | Light (default) | `prefers-color-scheme: dark` | Notes |
|---|---|---|---|
| `--accent` | `#FF6600` | `#FF8533` | Brand orange. Used for h2s, eyebrows, primary buttons, focus rings and bullets. |
| `--accent-hover` | `#e65c00` | `#ff9a4d` | |
| `--accent-bg` | `rgba(255,102,0,0.1)` | `rgba(255,133,51,0.15)` | Only used on footer collab-link hover. |
| `--accent-border` | `rgba(255,102,0,0.5)` | `rgba(255,133,51,0.5)` | Same. |
| `--text` | `#ffffff` | `#9ca3af` | The root text colour is **white** in light mode (see §6). |
| `--text-h` | `#ffffff` | `#f3f4f6` | Colour of h1 and the footer collab link. |
| `--bg` | `#ffffff` | `#16171d` | Root background. Only visible outside the 1126px content column. |
| `--border` | `rgba(255,255,255,0.14)` | `#2e303a` | |
| `--code-bg`, `--social-bg`, `--shadow`, `--mono` | — | — | Left over from the Vite template and unused by the site. |

**Hard-coded palette.** Most colours are literals rather than tokens:

- **Light content sections** use Tailwind-style grays: background `#fff`, alternate `#f9fafb`, border and divider `#e5e7eb`, body text `#000` and `#111827`, secondary `#1f2937`, `#374151` and `#4b5563`, muted `#6b7280`, CTA tile `#f8f9fb` / `#e8eaef`, hover border `#d1d5db`.
- **Dark surfaces**: the footer is `#000`; the hero fallback is `#0a0a0c`; the mobile nav menu is `rgba(8,8,10,0.97)`; the feedback page is `#151515` with an orange radial glow `rgba(255,102,0,0.17)`; feedback inputs are `#101010`. On the feedback page, focus rings and the text button use a lighter orange, `#ff9a58`.
- **Third-party brand accents** on partner CTAs: Instagram `#c13584`, YouTube `#cc0000` (`style.css:1200-1210`).
- **White-alpha text on dark**: 0.92 (nav and footer links), 0.78 (footer body), 0.76, 0.68, 0.62 and 0.48 (feedback copy, from strongest to weakest), 0.45 (footer meta).

### 2.2 Typography

- **Font stacks** (`style.css:15-17`): `--sans` and `--heading` are both `system-ui, 'Segoe UI', Roboto, sans-serif`. No web fonts are loaded.
- **Root**: `font: 18px/145%`, `letter-spacing: 0.18px`, dropping to **16px at ≤1024px** (`style.css:19-31`). Antialiasing is on and `font-synthesis` is off.

| Role | Selector | Size / weight / tracking |
|---|---|---|
| Display (hero) | `h1` | 56px / 500 / −1.68px, line-height 1.12 in the hero; 36px at ≤1024px (`style.css:69-80`, `1297-1304`) |
| Display (feedback) | `.feedback-hero h1` | `clamp(2rem, 6vw, 3.4rem)` / lh 1.08 / −0.04em |
| Section title | `h2`, `.mission__title`, `.lessons__title` | 24px / 500 / −0.24px, **orange**; 20px at ≤1024px |
| Sub-section | `.lessons-gallery__title` (h3), `.site-footer h2` | 1.35rem / 600 / −0.03em |
| Eyebrow | `.hero-eyebrow`, `.mission__eyebrow` | 0.8rem / 600 / 0.14em / uppercase / orange |
| Eyebrow variants | `.feedback-eyebrow` (0.78rem / 700 / 0.12em), `.r1-series__fact-label` (0.7rem / 700 / 0.12em), `.partner__aside-title` (1.05rem / 600 / 0.04em) | |
| Lede | `.hero-lede`, `.free-lesson-lede`, `.partner__lede` | 1.05rem / lh 1.55 |
| Body | `.mission__body p`, `.partner__body p` | 0.98rem / lh 1.62–1.65 |
| Small / meta | captions 0.9rem, footer meta 0.8125rem, disclaimer 0.78rem | |

The feedback page uses `font-weight: 650` (`style.css:2004`, `2170`). Many system fonts are not variable, so this renders as either 600 or 700.

### 2.3 Spacing, layout and containers

- **Content column**: every light section (`.mission`, `.featured`, `#lessons`, `.partner`) and the footer inner area is `max-width: 1126px; margin-inline: auto`, with a 1px `#e5e7eb` top border between sections. The column is not full-bleed, so on wide screens `--bg` shows on either side.
- **Section padding**: 32px desktop and 24px/20px at ≤1024px (`.mission`/`.featured`). `#lessons` uses 40/32/44px and `.partner` uses 44/32/48px.
- **Two-column grid**: `.mission__grid` and `.lessons__grid` are `minmax(0,1fr) minmax(0,1fr)` with `column-gap: clamp(2rem, 5vw, 3rem)`, stacking at ≤900px. Lessons puts the video on the left and the copy on the right (via `order`), so it alternates with Mission's copy-left layout. `.partner__layout` is 1.15fr / 0.85fr.
- **Readable measure**: copy blocks are capped at `38rem`, titles at `40rem`, and stacked media at `36rem`.
- **Feedback page**: a centred `min(100%, 760px)` column.
- **Gaps** mostly fall between 0.55rem and 1rem in lists. Responsive gutters use `clamp(16px, 3vw, 28px)`.
- **Radii**: 6px (footer links), 8px (buttons, nav links, inputs, CTA tiles), 10px (video frames, cards, cover image), 12px (partner aside, upload box), 16px (feedback panel), 999px (pills: nav CTA, footer collab link, module radio chips, social icons).
- **Elevation**: one recurring "media shadow", `0 4px 6px -1px rgba(0,0,0,.08), 0 12px 24px -4px rgba(0,0,0,.12)`, with a stronger hover variant.

### 2.4 Breakpoints

| Width | Effect |
|---|---|
| ≤520px | Hides `.site-nav__brand-text`, a class no markup uses. |
| ≤600px | Tighter feedback-page padding and a shorter upload box. |
| ≥640px | The lesson gallery shows 2 items per view. |
| ≤768px / ≥769px | Nav switches between hamburger and inline. The logo is 44px on mobile and 100px on desktop. `--site-nav-offset` is 52px on mobile and 100px + 0.85rem on desktop. Hero social icons are hidden on mobile. JS nav fade applies only on mobile. |
| ≤900px / ≥901px | Two-column grids stack. The R1 caption is centred on mobile and left-aligned on desktop. |
| ≤1024px / ≥1025px (and ≥1024px) | Root font drops to 16px and h1/h2 shrink. Section padding shrinks. The footer goes to one column, or three on desktop when `PARTNER_EMAIL` is set. The gallery shows 4 per view at ≥1024px. |

### 2.5 Imagery and video

- **Home hero**: `public/hero-background.mov` (about 54 MB), a muted, looping, autoplaying `<video class="hero-background">`, `object-fit: cover`. `src/components/HeroVideo.jsx` forces `muted`/`playsinline` and logs a warning suggesting an H.264 MP4 for Chrome and Firefox.
- **R1 hero**: `src/assets/r1-cover.jpg` as `<img class="hero-background hero-background--cover">` with `fetchpriority="high"`. The same image is the 16:9 teaser cover on the home page.
- **Scrim**: `.hero-bg-overlay` stacks two radial gradients and a linear gradient of black (0.22 to 0.52 alpha). The R1 page uses a lighter version (`.hero-container--r1-cover`).
- **Hero band height**: `min-height: min(52svh, 520px)`.
- **YouTube embeds** use one of three wrappers that behave the same way: `.mission__video`, `#lessons .video-container` and `.lessons-gallery__embed`. Each gives a 16:9 iframe with a 10px radius, the media shadow and `min-height` 200px or 160px. Only the first gallery item loads eagerly.
- **Icons**: an SVG sprite at `public/icons.svg`, used through `<Icon name="…">` (`src/components/Icon.jsx`). The site uses `youtube-icon`, `instagram-icon`, `subscribe-icon` and `email-icon`. The sprite also contains unused template icons (bluesky, discord, github, x, documentation, social). Icons on dark or orange backgrounds are made white with `filter: brightness(0) invert(1)`.
- **Logo**: `src/assets/logo.png`, shown only in the nav.
- **Sponsor logos**: `src/assets/PassmastersMC.webp`, `rnc-logo.png`, `macna-logo.svg` and `chigee-logo.webp`, capped at `max-height: 72px; max-width: min(280px, 42vw)`.

### 2.6 Components

**Site nav**: `.site-nav` (`src/components/SiteNav.jsx`, `src/hooks/useSiteNav.js`, `style.css:163-557`)
- A fixed header (`z-index: 200`). `.site-nav__bar` contains `.site-nav__brand` (the logo), `.site-nav__toggle` (a hamburger with three `.site-nav__toggle-bar` that animate into an X) and `.site-nav__menu` > `.site-nav__list`.
- Links: Mission, Lessons, Project R1, Test plan, and **Partner** as a pill CTA (`.site-nav__link--cta`, orange, `border-radius: 999px`). The current page gets `aria-current="page"`, styled orange and 600 weight.
- States:
  - `.site-nav--menu-open` opens the mobile menu, which drops down via a `max-height` animation.
  - `.site-nav--on-light` gives a white 0.96–0.97 bar with dark text. JS adds it once the hero (`#center`) has scrolled under the nav and the nav is not over the footer.
  - `.site-nav--solid-dark` gives a solid dark bar on pages without a hero (`/test-plan/`), with `<body data-nav-theme="dark">` for the offset.
  - Over the hero the bar is transparent. On mobile, JS fades the custom properties `--site-nav-bg-alpha` (0.72 to 0.22) and `--site-nav-blur` (14px to 6px) over the first 420px of scroll.
- Behaviour: the menu closes on link click, outside click or Escape. `aria-expanded` and `aria-label` are kept in sync.

**Hero**: `#center.hero-container`, with `.hero-bg`, `.hero-background`, `.hero-bg-overlay`, `.hero-main` (`.hero-eyebrow`, `h1`, `.hero-lede`), `.hero-ctas` and `.hero-social` (40px round icon links at 0.45 opacity, absolutely positioned bottom-right, hidden at ≤768px).

**Buttons**: `.btn` with `.btn--primary` or `.btn--secondary` (`style.css:1325-1381`)
- `.btn`: 600 weight, 1rem, `padding: .7rem 1.4rem`, 8px radius, 2px border, focus ring `2px solid var(--accent)` offset 3px.
- `--primary`: orange fill with white text.
- `--secondary`: a glass button for dark backgrounds: `rgba(255,255,255,.1)` fill, `rgba(255,255,255,.5)` border, `backdrop-filter: blur(8px)`.
- Button-like variants with their own styles: `.watch-all-videos` (an orange button with a YouTube icon), `.lessons-gallery__cta-card` (an orange 16:9 tile), `.feedback-submit` (a modifier for `<button>`s), `.text-button` (a link-style button) and `.site-nav__link--cta`.

**Cards and panels**
- `.featured__teaser-link` / `.featured__teaser-cover`: clickable 16:9 cover with the media shadow.
- `.r1-series__fact-card`: `#f9fafb` background, `#e5e7eb` border, 10px radius, holding `.r1-series__fact-list` with `.r1-series__fact-label` eyebrows.
- `.partner__aside`: white card with a 12px radius containing `.partner__cta` tiles. Each tile has a 3px coloured left border: `--instagram`, `--youtube` or `--email`.
- `.feedback-panel`: translucent white (0.055) panel with a 16px radius. `.upload-box` is a dashed drop zone with an invisible full-size file input over it. `.skill-picker__option` rows are checkboxes. `.skill-results li` uses a 3px orange left border.

**Lists**: `#lessons .value-bullets` uses orange square bullets drawn with `::before`. `.r1-sponsors__list` is a centred, wrapping logo row.

**Galleries**: `.lessons-gallery` > `.lessons-gallery__scroller` is a horizontal `scroll-snap-type: x mandatory` scroller (`tabindex="0"`, `role="list"`) holding `.lessons-gallery__item` children: 85vw/320px wide, 2 per view at ≥640px and 4 per view at ≥1024px.

**Partner section**: `#partner.partner`, rendered by `src/components/PartnerSection.jsx`. It has a `#f9fafb`-to-white gradient background, a main column (h2, `.partner__lede`, `.partner__body`) and an aside ("Get in touch") with Instagram, YouTube and an Email CTA (shown only if `PARTNER_EMAIL` is set).

**Footer**: `.site-footer`, rendered by `src/components/SiteFooter.jsx` (`style.css:1631-1935`)
- Black background. `.site-footer__inner` is a 2-column grid, or 3 columns (`--three-cols`, ratio 1 / 1 / 1.35) when an email is configured.
- Blocks:
  - **Partners**: `.site-footer__partner-link`, orange links with a CSS chevron drawn by `::after`, plus `.site-footer__collab-link`, a pill linking to `#partner`.
  - **Social**: `.site-footer__social-link`, icon plus label.
  - **Contact**: `.site-footer__contact-link`.
- Columns are divided by `rgba(255,255,255,.12)` lines. All links have a 44px minimum height.
- `.site-footer__meta` holds the © line, plus a Home link on sub-pages.

**Decorative**: `.ticks` (home page) draws small triangle markers in `var(--border)`.

### 2.7 Focus and motion

- Focus uses `:focus-visible` with a `2px solid var(--accent)` outline and a 2–4px offset almost everywhere. The nav CTA uses a white outline. The feedback page uses `#ff9a58`.
- `prefers-reduced-motion: reduce` turns off smooth scrolling and the nav bar transition. It does **not** pause the hero video.
- Hover transitions run 0.15–0.2s with `ease`.

---

## 3. Content and tone

- **Voice**: first person, from Dan ("I'm Dan, a motorcycle training instructor…", "I'd love to hear from you"). The tone is warm, practical and encouraging, and keeps coming back to *real* confidence, *proper* control and safety beyond the test: "not just pass a test".
- **Locale**: British English: *licence*, *manoeuvres*, *practise* as a verb, *judgement*. It uses UK licensing terms (CBT, A1, A2, DAS, Mod 1, Mod 2, DVSA, Category A, "Show Me Tell Me"). There is one US spelling, "leveling" (home hero lede).
- **Typography in copy**: curly apostrophes via `&rsquo;`, and em dashes in titles ("Drive Equals Balance — Mod 1").
- **Feedback tool copy** is plainer, instructional second person ("Tick each area with a fault…"), with a safety disclaimer.

**Recurring content types**

| Type | Where | Shape |
|---|---|---|
| Lesson videos | `src/app/(site)/page.jsx` `lessonGalleryVideos` | `{ id, title }` YouTube IDs |
| Test-route videos | `src/app/(site)/page.jsx` `testRouteGalleryVideos` + `MOD2_TEST_ROUTES_PLAYLIST` | `{ id, title }` |
| Single featured embeds | mission (`dsiLphjd0XM`), lessons (`42WVzo9OBtU`), R1 intro (`vMC5i_98EAI`) | inline iframes |
| Project R1 series | `src/app/(site)/r1-series/page.jsx`: fact card ("Seven episodes, London-based", schedule "May and June 2026"), `r1SeriesYoutubeVideoId` (currently `''`) | There is **no episode list**. Episodes live on YouTube. |
| Sponsors / partners | `sponsors` in `src/app/(site)/r1-series/page.jsx`; `partners` in `src/components/SiteFooter.jsx` | Pass Masters, RNC Motorcycles, MACNA, Chigee |
| Report items | `reportItems` in `src/lib/test-feedback-data.js` | `{ id, label, group?, common?, marks?, lookingFor, drills, video? }` per DVSA report line |
| Social / contact | YouTube `@driveequalsbalance`, Instagram `drive.equals.balance`, `PARTNER_EMAIL` in `src/lib/site-constants.js` | |
| Collaborator | Francis Noakes, Driving School TV (`@drivingschooltv`) | |

---

## 4. Architecture

### 4.1 Build and run

- **Stack**: Next.js 16.5 (App Router, Turbopack) with React 19, in plain JavaScript/JSX (no TypeScript), plus a Go HTTP server in `backend/`. `jsconfig.json` maps `@/*` to `src/*`.
- `package.json` scripts:

  | Script | Runs |
  |---|---|
  | `npm run dev` | `next dev` (port 3000) and `go run .` in `backend/` (port 8080) together, through `concurrently`. Output is prefixed `[web]` / `[api]`. |
  | `npm run dev:web` / `npm run dev:api` | Either half on its own. |
  | `npm run build` | `next build` to `.next/`. All three pages are prerendered as static HTML. |
  | `npm start` | `next start`, serving the production build. Run the Go server next to it for `/api/*`. |
  | `npm run build:api` | `go build` to `backend/bin/server`. |
  | `npm run test:api` | `go test ./...` in `backend/`. |

- `next.config.mjs`:
  - `trailingSlash: true` so page URLs end in `/` (`/test-plan/`), as the Vite build's folder pages did. `skipTrailingSlashRedirect: true` turns Next's own slash redirect off, so `/api/*` reaches the Go server untouched. `src/proxy.js` (Next 16's name for middleware) adds the 308 redirect back for pages only, e.g. `/test-plan` → `/test-plan/`. Its matcher skips `/api`, `/_next` and any path with a file extension.
  - A `beforeFiles` rewrite serves the R1 route at its historic URL, `/r1-series.html` → `/r1-series/`. Every link on the site points at `/r1-series.html`.
  - An `afterFiles` rewrite proxies `/api/:path*` to `API_ORIGIN`, which defaults to `http://localhost:8080`.
  - `basePath` comes from `NEXT_PUBLIC_BASE_PATH`, which is unset by default. Set it for **both** `next build` and `next start`, because `next start` re-reads the config.
- **Base path**: `src/lib/site-urls.js` derives `assetBase`, `homeUrl`, `r1SeriesPageUrl`, `testPlanUrl` and `iconHref()` from `NEXT_PUBLIC_BASE_PATH`. This replaces the `import.meta.env.BASE_URL` boilerplate the Vite page modules used to repeat. Next prefixes its own routes and imported images, but not hand-written `<a href>` or `public/` paths, so those always come from `site-urls.js`.
- **Assets**: files imported from `src/assets/` are hashed into `/_next/static/media/`. Components use plain `<img src={asset.src}>` rather than `next/image`, to keep the markup the same as the Vite site. `public/*` (the video, the icon sprite and the favicons) is served as-is. `src/assets/r1-cover.JPG` was renamed to `r1-cover.jpg`, because Turbopack does not recognise an upper-case extension.
- Hosting is Vercel, according to `docs/specs/members-platform.md` §2. The repo has no hosting config. The Go server needs a host of its own: see 4.5.

### 4.2 Routes and layouts

```
src/app/
  (site)/layout.jsx          root layout: <html>, analytics in <head>, <body>, <div id="app">
  (site)/page.jsx            /                (served as /)
  (site)/r1-series/page.jsx  /r1-series/      (served as /r1-series.html via rewrite)
  (tools)/layout.jsx         root layout: <body data-nav-theme="dark">, no analytics
  (tools)/test-plan/page.jsx /test-plan/
```

- The two route groups have **separate root layouts**. That gives each page its own `<body>` attributes and scripts. Moving between groups is a full page load, which makes no difference here because the nav uses plain `<a>` links.
- Both layouts import `src/style.css` and wrap the page in `<div id="app">`, because the stylesheet's `#app` rules depend on it.
- **Per-page metadata** uses the `metadata` export:
  - `/`: title `drive-equals-balance`, no description.
  - R1: title and description.
  - test-plan: title, description and `robots: noindex`.
  - The favicon comes from `src/lib/page-metadata.js`.
- **Third-party scripts**: `(site)/layout.jsx` renders Contentsquare (synchronous) and the gtag snippet in `<head>`. The tools layout has neither.

### 4.3 Components

Pages are Server Components: they render to static HTML with no client JavaScript of their own. Interactive pieces are Client Components (`'use client'`), and they hydrate.

| File | Kind | Role |
|---|---|---|
| `src/components/SiteNav.jsx` | client | Header markup. Props: `currentPage` (`'home' \| 'project-r1' \| 'test-plan'`), which sets `aria-current` on Project R1 or Test plan, and an optional `theme="dark"`, which renders `.site-nav--solid-dark` on the server for pages without a hero. |
| `src/hooks/useSiteNav.js` | hook | Replaces `init-site-nav.js`. It handles the scroll fade on mobile (CSS variables on the header), sets `onLight` state from the `#center` and `.site-footer` positions, and manages the menu (`menuOpen`, toggle, link click, outside click, Escape). It skips the scroll logic when the nav is solid dark. |
| `src/components/SiteFooter.jsx` | server | Footer. Props: `currentPage`. Non-home pages get a Home link. Partner and social links are arrays at the top of the file. |
| `src/components/PartnerSection.jsx` | server | `#partner` section (home and R1). |
| `src/components/HeroSocial.jsx` | server | The hero social icon row, shared by home and R1 (it used to be copied between them). |
| `src/components/HeroVideo.jsx` | client | The home hero `<video>`. React sets `muted` only as a DOM property, so on mount the component re-applies `muted`, `defaultMuted` and `playsinline`, calls `play()`, and logs the `.mov` warning on error, as `main.js` did. |
| `src/components/Icon.jsx` | server | `<svg role="presentation" aria-hidden><use href=…icons.svg#name>`. |
| `src/components/TestPlanner.jsx` | client | The feedback tool (see 4.4). |
| `src/lib/site-constants.js` | — | `PARTNER_EMAIL` (`contact@driveequalsbalance.com`). When it is blank, the email CTA and the footer contact column disappear. |
| `src/lib/test-feedback-data.js` | — | Report items, pass rules, videos and helpers (`marksFor`, `videoFor`, `fullLabel`). Unchanged from the Vite version. |
| `src/app/(site)/page.jsx` | page | Home. Gallery data (`lessonGalleryVideos`, `testRouteGalleryVideos`) is at the top, and `GalleryVideos` renders it. |
| `src/app/(site)/r1-series/page.jsx` | page | R1. `sponsors` array, `r1SeriesYoutubeVideoId`, `WatchSectionMedia`. |

### 4.4 Test feedback tool state

`TestPlanner.jsx` is a port of `test-plan.js` to React state, keeping the same DOM, ids, messages and focus handling:

- `state` (`module`, `entries`, `notes`, `showAll`) is saved to `localStorage['deb.testFeedback.v1']` on every change, in the same format as before, so saved plans carry over. It can only be read in the browser, so the server renders an empty Module 1 checklist and a mount effect loads the saved state.
- `revealed` holds the uncommon items that were marked when the checklist was last laid out (on load, module switch, "Show all" toggle and clear). Without it, unticking a row in "common items only" mode would hide that row under the cursor. The Vite version only re-rendered at those moments.
- `drafts` keeps what the user types in a riding-fault field until blur, when the value is normalised, as the old `change` handler did.
- `plan` is a snapshot taken on submit. Later edits mark it stale (`.skill-results--stale` plus a status message) but don't change its content.
- `focusRequest` runs focus and scroll moves after React has committed the DOM. These are: the results heading on submit, the first visible input on a validation error, and the toggle after "Show all".
- The report photo is only ever an object URL. It is never uploaded or saved, and it is revoked on remove, on replace and on unmount.

### 4.5 Go backend and the members area

- **Go owns all of `/api/*`, auth included** (decided 2026-12-10). Next.js is UI only: there is no `src/app/api/**` and no Server Actions (`npm run check:members` enforces this). The v1 contract is frozen in `docs/specs/members-api.md`; `backend/README.md` covers configuration, stub mode and seeding.
- `backend/` is Go 1.27 (`toolchain go1.27.5`) with SQLite (`modernc.org/sqlite`), argon2id (`x/crypto`), goldmark + bluemonday for article HTML. Packages live in `backend/internal/{config,db,auth,api,server,content,mail,stub}`.
- **Deny by default:** every route is registered through one route table (`internal/server/router.go`) that also lists the exact public allowlist. Anonymous requests to any other path, including unknown ones, get 401; paths containing `%` or dot segments get 400. The route-walk test covers every registered route.
- **Sign-in v1:** email + password (min 15, max 128 code points, common-password blocklist, no composition rules), email verified by a 6-digit code before any session exists, 30-day sliding / 90-day absolute sessions, throttling from 5 failures and a 15-minute account lock after 10, password reset by single-use link (revokes all sessions), password step-up for account deletion. Unsafe methods need `Origin` = `PUBLIC_ORIGIN`.
- **Dev:** `npm run dev` runs Next on :3000 and the real Go server on :8080; emails (codes, reset links) print to the API console as `[dev-mail]`. `npm run dev:api:stub` serves fixtures on :8090. `npm run test:api` runs `go vet` and `go test -race`.
- **Member pages** live in `src/app/(members)/` (`/signup/`, `/login/`, `/verify-email/`, `/forgot-password/`, `/reset-password/`, `/members/`, `/members/[slug]/`, `/account/`): their own root layout with no analytics and `noindex`, rendered per request. Server components call Go through `src/app/(members)/_lib/server-api.js`; browser mutations use `src/lib/api.js`. Forms and dialogs are in `src/components/members/`, styles in `src/members.css`. `/privacy/` and `/terms/` are static placeholders in `src/app/(legal)/`.
- **`src/proxy.js`** also redirects `/members/` and `/account/` to `/login/?next=` when no session cookie is present (UX only; Go is the real check), and gives member pages a per-request nonce CSP plus security headers.
- **Nav state:** Go sets a display-only `deb_signed_in=1` cookie next to the session cookie. `SiteNav` reads it with a small inline script before first paint, so static pages show "Members" or "Sign in" without a flash; member pages pass `signedIn` from the server.
- Not in v1: real email, HIBP, Turnstile, Stream/R2 media (items report `media.available: false`), passkeys, Google, Stripe, data export, sessions list. An external security review is required before public sign-up.

### 4.6 Data sources

Marketing content is hard-coded in the page components and `src/lib/`. Member content comes from the Go API (SQLite, seeded from `backend/internal/content`).

### 4.7 Third-party scripts and embeds

- **Google Analytics** (`gtag.js`, `G-BYXXKSFK7M`) in `<head>` of `(site)/layout.jsx`, so on `/` and `/r1-series.html` only.
- **Contentsquare** (`t.contentsquare.net/uxa/c73a54caab0bd.js`), loaded synchronously in the same `<head>`, and not on `/test-plan/`.
- **YouTube** iframes from `youtube.com/embed/…`, not `youtube-nocookie.com`.
- There is no cookie-consent mechanism. The members spec §8.7 flags this.

---

## 5. Conventions

- **CSS naming**: BEM-ish. Blocks are `site-nav`, `site-footer`, `mission`, `featured`, `lessons`, `lessons-gallery`, `partner`, `r1-series`, `r1-sponsors`, `feedback-*`, `report-*`, `plan-*` and `skill-results`. Elements use `__` and modifiers use `--`, e.g. `.btn--primary`, `.partner__cta--youtube`, `.site-nav--on-light`. Page-specific blocks are prefixed (`r1-series__`, `r1-sponsors__`). Section *layout* classes are reused across pages: R1 sections use `.mission`, `.mission__grid`, `.mission__title` and `.mission__eyebrow` even when they aren't about the mission. All styles stay in the one global `src/style.css`. There are no CSS Modules.
- **IDs**: section anchors are short lowercase (`#mission`, `#lessons`, `#partner`, `#watch`). Each section uses `aria-labelledby="<id>-heading"`. Hero pages always use `#center` for the hero, because `useSiteNav` needs it. Pages without a hero use `theme="dark"` instead.
- **Components**: one PascalCase `.jsx` file per component in `src/components/`, hooks named `use…` in `src/hooks/`, and data and helpers in `src/lib/`. A file gets `'use client'` only when it needs state, effects or event handlers.
- **External links** always use `target="_blank" rel="noopener noreferrer"`. The feedback tool's result links use `rel="noopener"`.
- **Escaping**: React escapes text and attributes, so there is no hand-written escaping. Never use `dangerouslySetInnerHTML` for content. The only uses are fixed strings: the gtag snippet, the nav's sign-in hint script in `SiteNav.jsx`, and article HTML that Go has already sanitised with bluemonday (`SanitizedHtml`).

### How to add things, following existing patterns

**A new page**
1. Create `src/app/(site)/<page>/page.jsx` for a marketing page with analytics, or `src/app/(tools)/<page>/page.jsx` for a tool page without them. Export `metadata` with `title` and `description`.
2. Render `<SiteNav currentPage="…" />`, then a hero with **`id="center"`** (or pass `theme="dark"` to `SiteNav` and use a `(tools)` page), then the content and `<SiteFooter currentPage="…" />`.
3. Add the URL to `src/lib/site-urls.js`, then add an `<li>` and a `currentPage` value in `SiteNav.jsx`.
4. To keep a `.html` URL, add a `beforeFiles` rewrite in `next.config.mjs`, like `/r1-series.html`.

**A new lesson or test-route video**: append `{ id, title }` to `lessonGalleryVideos` or `testRouteGalleryVideos` in `src/app/(site)/page.jsx`. The gallery sizes itself (4 per view on desktop).

**A Project R1 episode or trailer**: set `r1SeriesYoutubeVideoId` in `src/app/(site)/r1-series/page.jsx`. The "Where to watch" section then swaps the channel links for an embed. If the episode count or schedule changes, update the fact card and the `metadata.description` in the same file (see commit `234997c`).

**A new sponsor** (pattern from commits `65742d1` and `a38578d`):
1. Add the logo to `src/assets/`, with a lower-case extension.
2. In `src/app/(site)/r1-series/page.jsx`, import it and add `{ href, logo, width, height, alt }` to `sponsors`.
3. Add `{ href, name }` to `partners` in `src/components/SiteFooter.jsx`.

**A new report item** (feedback tool): add it to `reportItems.mod1` or `.mod2` in `src/lib/test-feedback-data.js` (`id`, `label`, optional `group`, `common`, `marks`, `lookingFor`, `drills`, `video`).

**A new icon**: add a `<symbol id="…-icon">` to `public/icons.svg` and render `<Icon name="…-icon" className="…" />`.

**A new API endpoint**: add a handler in `backend/routes.go` under `/api/…`, with a test in `routes_test.go`. Call it from the browser as `${assetBase}api/…`.

---

## 6. Observations and recommendations

These are in priority order. `style.css` line numbers refer to the current tree. Items marked *(migration)* were changed by the Next.js move.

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
3. ~~**The nav is transparent over the whole `/test-plan/` page.**~~ Resolved: `/test-plan/` renders `.site-nav--solid-dark` (`SiteNav theme="dark"`, `style.css:1940-1965`).
4. **Analytics without consent, loaded in invalid places.**
   - *(migration)* The gtag snippet now sits inside `<head>` (`src/app/(site)/layout.jsx`); it used to sit between `</head>` and `<body>`.
   - Contentsquare still loads synchronously and blocks rendering (`src/app/(site)/layout.jsx`).
   - There is no consent banner (UK PECR, also noted in the spec §8.7). YouTube embeds use the cookie-setting domain.
   - `/test-plan/` has no analytics at all; its `(tools)` root layout leaves them out on purpose (kept from the Vite site).
   - Fix: move the scripts into `<head>` with `async`, put them behind consent, and switch embeds to `youtube-nocookie.com`.
5. **The autoplay hero video is heavy, browser-fragile and ignores reduced-motion.** `public/hero-background.mov` is about 54 MB. QuickTime-only playback is admitted in the code itself (`src/components/HeroVideo.jsx`). There is no `poster`, no pause control (WCAG 2.2.2) and no `prefers-reduced-motion` check. Fix: compressed H.264/WebM sources, a poster frame, and pausing or skipping the video when the user prefers reduced motion.

### Medium

6. **Content inconsistencies.**
   - The R1 meta description says a "five-part" series (`metadata` in `src/app/(site)/r1-series/page.jsx`), but the fact card says "Seven episodes".
   - The schedule "May and June 2026" and "New episodes land … through 2026" (R1 page) are now stale.
   - The "Where to watch" hero CTA leads to a placeholder because `r1SeriesYoutubeVideoId` is `''`, even though an intro video exists (`vMC5i_98EAI`, Collaboration section).
   - Smaller issues: "Show Me tell Me" casing and "leveling" (`src/app/(site)/page.jsx`), and the home `<title>` is still the package slug `drive-equals-balance` with no meta description (`metadata` in the same file).
7. **Duplicated markup and data.**
   - The sponsor list still exists twice: `sponsors` in the R1 page and `partners` in `SiteFooter.jsx`. Move it into one array in `src/lib/site-constants.js`.
   - *(migration)* Resolved: the hero social `<nav>` is one component (`HeroSocial.jsx`), and the URL boilerplate lives once in `src/lib/site-urls.js`.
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
   - Unused selectors: `.site-nav__brand-text` (`style.css:237`), `.site-footer__text` (`style.css:1683`), and every `.ocr-review` rule (`style.css:1999`, `2077`, `2120-2124`, `2196-2220`). The last looks left over from an OCR approach that `TestPlanner.jsx` doesn't use.
   - Unused tokens: `--code-bg`, `--social-bg`, `--shadow`, `--mono`.
   - Unused files: `src/assets/hero.png`, `logo-white.png`, `javascript.svg` and `vite.svg`; `public/favicon-1.svg`; and the bluesky, discord, github, x, documentation and social symbols in `public/icons.svg`.
   - `public/favicon.svg` is 664 KB, which is large for a favicon.
10. **Semantics.**
    - The home and R1 pages have no `<main>` landmark. Only `TestPlanner.jsx` has one.
    - `aria-labelledby` on a plain `<div class="lessons-gallery">` (home page) has no effect without a role. Use `<section>`.
    - `role="presentation"` on the R1 fact card is unnecessary.
    - The hero social icons sit at `opacity: 0.45` (`style.css:695`), which is low contrast for interactive controls.
    - Stale comments: `style.css:163` and `493` say the nav logic lives in `main.js`; it is in `src/hooks/useSiteNav.js`.

### Low

11. ~~**Feedback tool UX.**~~ Resolved: the report photo is optional and labelled as a side-by-side reference.
12. **Inconsistent tokens.** Spacing and colour are mostly literals: about 15 gray hex values and a separate `#ff9a58` orange on the feedback page (`style.css:2093`, `2192`, `2218`). A small set of tokens (`--gray-*`, `--radius-*`, `--shadow-media`, `--accent-text`) would make the members pages planned in `docs/specs/members-platform.md` easier to keep consistent.
