# Drive Equals Balance — Design Document

This describes the site as it exists in the working tree, uncommitted changes included: the new `test-plan/index.html` / `src/test-plan.js` "Test feedback" page and the nav and Vite config updates that come with it. Every claim points to a file. For planned work, see `docs/specs/members-platform.md`, a draft spec for a Cloudflare-hosted members area that is not built yet.

---

## 1. Overview

**What it is.** The marketing and content site for *Drive Equals Balance*, the motorcycle training brand of instructor **Dan Norford**. The site pushes visitors to his YouTube lessons, the *Project R1* video series, lesson bookings (an external link to Pass Masters Motorcycle Training) and brand partnerships.

**Audience.** UK learner motorcyclists working through CBT, A1, A2, DAS, Mod 1 and Mod 2. Also prospective sponsors, partners and fellow creators.

**Stack.** Vanilla JS with Vite 8, as a multi-page app with no framework. Each page's HTML is a near-empty shell (`<div id="app">`). A page module renders the whole page with a template string into `innerHTML`.

### Pages

| URL | Entry HTML | Module | Contents |
|---|---|---|---|
| `/` | `index.html` | `src/main.js` | Video hero with "Book a Lesson" and "Watch Free Lessons" CTAs and social icons. Then the **Project R1 teaser** (`#project-r1`): copy plus a cover image linking to the R1 page. **My Mission** (`#mission`): Dan's intro and an embedded mission video. **Lessons** (`#lessons`): lede, value bullets, a "Watch all videos" button, a featured video, and two horizontal galleries, "More lessons" (4 videos) and "Test routes" (3 videos plus a "Watch more on YouTube" card). Then the shared **Partner** section and the footer. |
| `/r1-series.html` | `r1-series.html` | `src/r1-series.js` | Photo hero (R1 cover) with "Where to watch" and "More free lessons" CTAs. **What is Project R1?** (`#overview`): copy plus a fact card (format, tests, bike, schedule). **Collaboration** (`#collab`): Dan and Francis Noakes of Driving School TV, with an embedded intro video. **Where to watch** (`#watch`): channel links, or an embed if `r1SeriesYoutubeVideoId` is set. **Sponsors** (`#sponsors`): four logos. Then Partner and the footer. |
| `/test-plan/` | `test-plan/index.html` | `src/test-plan.js` | **Test feedback** tool (new, uncommitted), on a dark full-page layout. The user picks Mod 1 or Mod 2, chooses a photo of their DVSA test report (it is only previewed locally), ticks the fault areas from a fixed list, can add one free-text note, and gets a practice list with one tip per area. No Partner section. Shared footer. |

---

## 2. Visual design system

All styles live in one global stylesheet, `src/style.css` (about 2,270 lines). Every page module imports it. It uses native CSS nesting (`&`, nested `@media`).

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

- **Home hero**: `public/hero-background.mov` (about 54 MB), a muted, looping, autoplaying `<video class="hero-background">`, `object-fit: cover`. `main.js:251-264` forces `muted`/`playsinline` and logs a warning suggesting an H.264 MP4 for Chrome and Firefox.
- **R1 hero**: `src/assets/r1-cover.JPG` as `<img class="hero-background hero-background--cover">` with `fetchpriority="high"`. The same image is the 16:9 teaser cover on the home page.
- **Scrim**: `.hero-bg-overlay` stacks two radial gradients and a linear gradient of black (0.22 to 0.52 alpha). The R1 page uses a lighter version (`.hero-container--r1-cover`).
- **Hero band height**: `min-height: min(52svh, 520px)`.
- **YouTube embeds** use one of three wrappers that behave the same way: `.mission__video`, `#lessons .video-container` and `.lessons-gallery__embed`. Each gives a 16:9 iframe with a 10px radius, the media shadow and `min-height` 200px or 160px. Only the first gallery item loads eagerly.
- **Icons**: an SVG sprite at `public/icons.svg`, used through `<svg><use href="${assetBase}icons.svg#…">`. The site uses `youtube-icon`, `instagram-icon`, `subscribe-icon` and `email-icon`. The sprite also contains unused template icons (bluesky, discord, github, x, documentation, social). Icons on dark or orange backgrounds are made white with `filter: brightness(0) invert(1)`.
- **Logo**: `src/assets/logo.png`, shown only in the nav.
- **Sponsor logos**: `src/assets/PassmastersMC.webp`, `rnc-logo.png`, `macna-logo.svg` and `chigee-logo.webp`, capped at `max-height: 72px; max-width: min(280px, 42vw)`.

### 2.6 Components

**Site nav**: `.site-nav` (`src/site-nav-html.js`, `src/init-site-nav.js`, `style.css:163-557`)
- A fixed header (`z-index: 200`). `.site-nav__bar` contains `.site-nav__brand` (the logo), `.site-nav__toggle` (a hamburger with three `.site-nav__toggle-bar` that animate into an X) and `.site-nav__menu` > `.site-nav__list`.
- Links: Mission, Lessons, Project R1, Test feedback, and **Partner** as a pill CTA (`.site-nav__link--cta`, orange, `border-radius: 999px`). The current page gets `aria-current="page"`, styled orange and 600 weight.
- States:
  - `.site-nav--menu-open` opens the mobile menu, which drops down via a `max-height` animation.
  - `.site-nav--on-light` gives a white 0.96–0.97 bar with dark text. JS adds it once the hero (`#center`) has scrolled under the nav and the nav is not over the footer.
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

**Partner section**: `#partner.partner`, rendered by `src/partner-section-html.js`. It has a `#f9fafb`-to-white gradient background, a main column (h2, `.partner__lede`, `.partner__body`) and an aside ("Get in touch") with Instagram, YouTube and an Email CTA (shown only if `PARTNER_EMAIL` is set).

**Footer**: `.site-footer`, rendered by `src/site-footer-html.js` (`style.css:1631-1935`)
- Black background. `.site-footer__inner` is a 2-column grid, or 3 columns (`--three-cols`, ratio 1 / 1 / 1.35) when an email is configured.
- Blocks:
  - **Partners**: `.site-footer__partner-link`, orange links with a CSS chevron drawn by `::after`, plus `.site-footer__collab-link`, a pill linking to `#partner`.
  - **Social**: `.site-footer__social-link`, icon plus label.
  - **Contact**: `.site-footer__contact-link`.
- Columns are divided by `rgba(255,255,255,.12)` lines. All links have a 44px minimum height.
- `.site-footer__meta` holds the © line, plus a Home link on sub-pages.

**Decorative**: `.ticks` (`main.js:184`) draws small triangle markers in `var(--border)`.

### 2.7 Focus and motion

- Focus uses `:focus-visible` with a `2px solid var(--accent)` outline and a 2–4px offset almost everywhere. The nav CTA uses a white outline. The feedback page uses `#ff9a58`.
- `prefers-reduced-motion: reduce` turns off smooth scrolling and the nav bar transition. It does **not** pause the hero video.
- Hover transitions run 0.15–0.2s with `ease`.

---

## 3. Content and tone

- **Voice**: first person, from Dan ("I'm Dan, a motorcycle training instructor…", "I'd love to hear from you"). The tone is warm, practical and encouraging, and keeps coming back to *real* confidence, *proper* control and safety beyond the test: "not just pass a test".
- **Locale**: British English: *licence*, *manoeuvres*, *practise* as a verb, *judgement*. It uses UK licensing terms (CBT, A1, A2, DAS, Mod 1, Mod 2, DVSA, Category A, "Show Me Tell Me"). There is one US spelling, "leveling" (`main.js:96`).
- **Typography in copy**: curly apostrophes via `&rsquo;`, and em dashes in titles ("Drive Equals Balance — Mod 1").
- **Feedback tool copy** is plainer, instructional second person ("Tick each area with a fault…"), with a safety disclaimer.

**Recurring content types**

| Type | Where | Shape |
|---|---|---|
| Lesson videos | `main.js:15-20` `lessonGalleryVideos` | `{ id, title }` YouTube IDs |
| Test-route videos | `main.js:26-39` `testRouteGalleryVideos` + `MOD2_TEST_ROUTES_PLAYLIST` | `{ id, title }` |
| Single featured embeds | mission (`dsiLphjd0XM`), lessons (`42WVzo9OBtU`), R1 intro (`vMC5i_98EAI`) | inline iframes |
| Project R1 series | `r1-series.js`: fact card ("Seven episodes, London-based", schedule "May and June 2026"), `r1SeriesYoutubeVideoId` (currently `''`) | There is **no episode list**. Episodes live on YouTube. |
| Sponsors / partners | `r1-series.js:178-240` logo list; `site-footer-html.js:37-69` text links | Pass Masters, RNC Motorcycles, MACNA, Chigee |
| Practice areas | `test-plan.js:12-34` `practiceAreas` | `[id, name, tip]` tuples: 7 for Mod 1, 10 for Mod 2 |
| Social / contact | YouTube `@driveequalsbalance`, Instagram `drive.equals.balance`, `PARTNER_EMAIL` in `src/site-constants.js` | |
| Collaborator | Francis Noakes, Driving School TV (`@drivingschooltv`) | |

---

## 4. Architecture

### 4.1 Build

- `package.json` scripts: `npm run dev` (`vite`), `npm run build` (`vite build` to `dist/`), `npm run preview`. The only dependency is `vite ^8.0.1` (dev).
- `vite.config.js` declares a multi-page `build.rollupOptions.input` with entries `main` (`index.html`), `r1Series` (`r1-series.html`) and `now` (`test-plan/index.html`).
- **Base path**: every module computes URLs from `import.meta.env.BASE_URL` (`assetBase`, `homeUrl`, `r1SeriesPageUrl`, `nowPageUrl`). The site can therefore be served from a sub-path. This boilerplate is repeated at the top of each page module.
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
| `src/site-nav-html.js` | `getSiteNavHtml({ heroImg, homeUrl, r1SeriesPageUrl, nowPageUrl, currentPage })` | Header markup. `currentPage` is `'home' \| 'project-r1' \| 'now'` and sets `aria-current`. |
| `src/init-site-nav.js` | `initSiteNav()` | Scroll fade (mobile), light/dark theme switch based on `#center` and `.site-footer` positions, mobile menu toggling. It depends on the page having `#center`. |
| `src/site-footer-html.js` | `getSiteFooterHtml({ assetBase, homeUrl, currentPage })` | Footer. Non-home pages get a Home link. |
| `src/partner-section-html.js` | `getPartnerSectionHtml({ assetBase })` | `#partner` section (home and R1). |
| `src/site-constants.js` | `PARTNER_EMAIL` | `contact@driveequalsbalance.com`. When it is blank, the email CTA and the footer contact column disappear. |
| `src/main.js` | — | Home page, gallery builder `buildLessonsGalleryHtml()`, hero video autoplay. |
| `src/r1-series.js` | — | R1 page, conditional `watchSectionMediaHtml`. |
| `src/test-plan.js` | — | Feedback tool. The state is the form plus an object URL for the preview. `renderSkillOptions()` builds the checkboxes from `practiceAreas`. On submit it builds the results list, escaping the free-text note by hand. The photo is never uploaded or read; it is only previewed. |

### 4.3 Data sources

There is no backend and no fetch calls. All content is hard-coded in the JS modules: arrays at the top of `main.js` and `test-plan.js`, inline markup elsewhere.

### 4.4 Third-party scripts and embeds

- **Google Analytics** (`gtag.js`, `G-BYXXKSFK7M`) in `index.html` and `r1-series.html`, not `test-plan/index.html`.
- **Contentsquare** (`t.contentsquare.net/uxa/c73a54caab0bd.js`), loaded synchronously in `<head>` of `index.html` and `r1-series.html`, not `test-plan/index.html`.
- **YouTube** iframes from `youtube.com/embed/…`, not `youtube-nocookie.com`.
- There is no cookie-consent mechanism. The members spec §8.7 flags this.

---

## 5. Conventions

- **CSS naming**: BEM-ish. Blocks are `site-nav`, `site-footer`, `mission`, `featured`, `lessons`, `lessons-gallery`, `partner`, `r1-series`, `r1-sponsors`, `feedback-*`, `skill-picker` and `skill-results`. Elements use `__` and modifiers use `--`, e.g. `.btn--primary`, `.partner__cta--youtube`, `.site-nav--on-light`. Page-specific blocks are prefixed (`r1-series__`, `r1-sponsors__`). Section *layout* classes are reused across pages: R1 sections use `.mission`, `.mission__grid`, `.mission__title` and `.mission__eyebrow` even when they aren't about the mission.
- **IDs**: section anchors are short lowercase (`#mission`, `#lessons`, `#partner`, `#watch`). Each section uses `aria-labelledby="<id>-heading"`. The hero is always `#center`, because the nav theme logic needs it.
- **JS**: camelCase consts. `get…Html()` returns a markup string and `init…()` attaches behaviour. One module per page.
- **External links** always use `target="_blank" rel="noopener noreferrer"`.
- **Strings** are escaped with `.replace(/"/g,'&quot;')` for iframe titles (`main.js:51`) and a small entity map in `test-plan.js:166`.

### How to add things, following existing patterns

**A new page**
1. Create `<page>.html` at the repo root. Copy `r1-series.html`: meta description, favicon, analytics snippets and `<div id="app">` plus `<script type="module" src="/src/<page>.js">`.
2. Add it to `build.rollupOptions.input` in `vite.config.js`.
3. Create `src/<page>.js`. Import `./style.css`, `./assets/logo.png`, `getSiteNavHtml`, `getSiteFooterHtml` and `initSiteNav`, and recompute `assetBase`, `homeUrl` and the page URLs. Render the nav, then a hero or main element with **`id="center"`** (needed by `init-site-nav.js`), then the content and footer. Call `initSiteNav()` at the end.
4. In `src/site-nav-html.js`, add a `<page>PageUrl` option, a `currentPage` value and an `<li>`. Then pass the new URL from **every** page module (`main.js`, `r1-series.js`, `test-plan.js`), which is how `nowPageUrl` was added.
5. Optionally extend the `currentPage` JSDoc in `site-footer-html.js`.

**A new lesson or test-route video**: append `{ id, title }` to `lessonGalleryVideos` or `testRouteGalleryVideos` in `src/main.js`. The gallery sizes itself (4 per view on desktop).

**A Project R1 episode or trailer**: set `r1SeriesYoutubeVideoId` in `src/r1-series.js:19`. The "Where to watch" section then swaps the channel links for an embed. Update the fact card (`r1-series.js:117-124`) and the meta description in `r1-series.html` if the episode count or schedule changes (see commit `234997c`).

**A new sponsor** (pattern from commits `65742d1` and `a38578d`):
1. Add the logo to `src/assets/`.
2. In `src/r1-series.js`, import it and add an `<li class="r1-sponsors__item">` with an `a.r1-sponsors__link` and an `img.r1-sponsors__logo`, with intrinsic `width`/`height` and descriptive `alt`.
3. Add a matching `a.site-footer__partner-link` in `src/site-footer-html.js`, above the collab link.

**A new practice area** (feedback tool): append `['kebab-id', 'Name', 'Tip sentence.']` to `practiceAreas.mod1` or `.mod2` in `src/test-plan.js`.

**A new icon**: add a `<symbol id="…-icon">` to `public/icons.svg` and reference it with `<use href="${assetBase}icons.svg#…-icon">`, with `aria-hidden="true"` on the `<svg>`.

---

## 6. Observations and recommendations

These are in priority order. Line numbers refer to the current working tree.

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
