# Design system and frontend standards plan

Status: Phase 0 done (`145bff2`), Phase 1 in progress · updated 2026-12-11
Scope: originally the Vite site (`index.html`, `r1-series.html`, `test-plan/index.html`, `src/style.css` at 2,819 lines, `src/*-html.js`, `src/main.js`, `src/r1-series.js`, `src/test-plan.js`) and `DESIGN.md`. The site has since moved to Next.js 16.5 on the `migrate-next-16.5` branch; see "Next.js update" below for where everything lives now.
Method: read every file above, rendered all three pages with `npm run dev` at 1440×900 and 375×812, measured contrast and computed styles in the browser, and counted raw values in `style.css` with `grep`.

## Next.js update

The findings in §3 were written against the Vite build, so their file and line references point at the old files. The CSS findings still hold, because `src/style.css` moved across almost unchanged. Use this table to find each file now:

| Vite file (cited in §3) | Next.js equivalent |
|---|---|
| `index.html`, `src/main.js` | `src/app/(site)/page.jsx`, `src/components/HeroVideo.jsx`, `src/components/HeroSocial.jsx` |
| `r1-series.html`, `src/r1-series.js` | `src/app/(site)/r1-series/page.jsx` |
| `test-plan/index.html`, `src/test-plan.js` | `src/app/(tools)/test-plan/page.jsx`, `src/components/TestPlanner.jsx` |
| `src/site-nav-html.js`, `src/init-site-nav.js` | `src/components/SiteNav.jsx`, `src/hooks/useSiteNav.js` |
| `src/site-footer-html.js` | `src/components/SiteFooter.jsx` |
| `src/partner-section-html.js` | `src/components/PartnerSection.jsx` |
| `<head>` tags and analytics | `src/lib/page-metadata.js`, each page's `metadata` export, `src/app/(site)/layout.jsx` |
| `src/style.css` | `src/style.css`, plus `src/members.css` for the members and legal pages |

What the migration changed:
- **Already fixed by server rendering:** S2 (content only after JS) and the "JS-injected" half of P3, because every page now ships its HTML. §5.3, the build-time HTML step, is no longer needed.
- **New pages in scope:** the members area (`/signup/`, `/login/`, `/verify-email/`, `/forgot-password/`, `/reset-password/`, `/account/`, `/members/`) and the legal pages (`/privacy/`, `/terms/`) use `style.css` and `members.css` with a dark theme. They already have `<main id="main">`. Every Phase 1+ change has to be checked on them too.
- **CSS entry points:** each route group's root layout (`src/app/(site|tools|members|legal)/layout.jsx`) imports `@/style.css`, and members and legal also import `@/members.css`. The §5.1 layer structure replaces those imports with one `@/styles/index.css`. Check that Turbopack keeps `@import … layer()` order before relying on it; if not, use one file per layer with an `@layer` block inside it.

---

## 1. Summary

Drive Equals Balance is a UK motorcycle instructor's site. Learners working through CBT to DAS come for lessons and test routes, sponsors and creators come for partnerships, and the `/test-plan/` beta turns a DVSA report into a practice plan. The footage (helmet-cam, hi-vis, an R1 with L-plates) is strongly on-brand. The CSS around it reads like a Vite starter with Tailwind greys added, though. `style.css` has 12 root tokens, four of them unused, against **39 unique hex values, 66 unique `rgba()` values, 27 font sizes, 11 radii and 14 breakpoint widths**. The colour system is half-built: the default text colour is white on a white background, and a `prefers-color-scheme: dark` block recolours the tokens but not the hard-coded white sections. In dark mode, which is how the review browser ran, every `h2` renders `#FF8533` on white at **2.43:1** and the page gutters turn `#16171d`. Brand orange fails AA everywhere it sits on white (2.94:1 as text, and 2.94:1 for white text on orange buttons). The home hero is a **54.5 MB, 1080p HEVC `.mov` with an audio track**, autoplaying with `preload="auto"`, no poster and no pause control. Everything is rendered from JS strings, so crawlers, link previews and no-JS visitors get an empty `<div id="app">`. I recommend **committing to a single dark "tarmac" theme**. `/test-plan/` already does this and is the most coherent page. Use orange as a *signal* (the primary action, the current page, focus), never as heading colour. Add a condensed signage-style display face and a real token layer. Spend the boldness on one place, the hero, and keep everything else quiet.

---

## 2. What's working (keep)

- **Subject matter and voice.** First-person copy from Dan, British spelling, real UK licence vocabulary (CBT, A2, DAS, Mod 1/2, DVSA). The helmet-cam hero footage and the R1 cover photo are original and specific. Nothing about them is stock.
- **BEM naming** (`site-nav__toggle`, `partner__cta--youtube`) is consistent enough to migrate block by block.
- **`:focus-visible` is used everywhere** (28 outline rules), not `:focus`, and it isn't suppressed.
- **Target sizes.** Footer links, steppers, flags and nav links are ≥44px (measured mobile menu links: 47px; CTA: 44px).
- **ARIA basics are right:** `aria-expanded`/`aria-controls` on the menu toggle (`site-nav-html.js:22-27`), `aria-current="page"`, `aria-labelledby` on sections, `aria-hidden` on decorative video and SVGs, `role="status"` on the feedback status line (`test-plan.js:150`).
- **`/test-plan/` is the strongest page:** fieldsets and legends, a print stylesheet (`style.css:2748-2814`), state saved to `localStorage`, `scrollIntoView` that respects reduced motion (`test-plan.js:86-88`), tabular stepper inputs and honest privacy copy.
- **Modern bits already in place:** native CSS nesting, `svh` units, `env(safe-area-inset-*)`, `text-wrap: balance` on the hero h1, `:has()` for checked states, scroll-snap gallery, intrinsic `width`/`height` on sponsor logos, `import.meta.env.BASE_URL` portability.
- **The orange itself.** It's the logo's colour and the hi-vis colour in the footage. Keep the hue and fix how it's used.

---

## 3. Findings

Severity: **High** = fails WCAG 2.2 AA, breaks on a major browser, or costs >1s of load time. **Med** = visible inconsistency or maintainability debt. **Low** = polish.

### 3.1 Design system

| # | Sev | Finding | Evidence | Fix |
|---|---|---|---|---|
| D1 | High | **Tokens cover a fraction of the values.** 12 custom properties are defined, and `--code-bg`, `--social-bg`, `--shadow` and `--mono` are unused. The stylesheet contains 118 hex literals (39 unique), 134 `rgba()` (66 unique), 63 `font-size` declarations (27 unique), 11 radii (`0, 1, 2, 4, 6, 8, 10, 12, 16, 999px`, plus `0 10px 10px 0`), 12 letter-spacings, 19 `box-shadow`s, 4 durations (`.12s .15s .2s .28s`) and z-indices `0,1,2,3,200`. | `style.css:1-50`; counts from `grep` | §4 token set; Phase 1 maps every literal to a token. |
| D2 | High | **The colour scheme contradicts itself.** `--text: #ffffff` and `--bg: #ffffff` (`:2-4`) plus `color-scheme: light dark` (`:21`). The dark block (`:34-50`) changes tokens, but the sections hard-code `#fff` (`:762`, `:1064`, `:1083`). Measured in dark mode: `h2` = `rgb(255,133,51)` on white = **2.43:1**, and gutters at 1440px are `#16171d` beside a white 1126px column (screenshot). | `style.css:1-50, 760-774` | Choose one theme (dark, §4) and set `color-scheme: dark` once. Delete the media-query block. |
| D3 | Med | **Feedback page has its own orange.** `#ff9a58` appears 14 times and `#ffb788` for hover, alongside `--accent`, `--accent-hover`, `#ff6600` (`.beta-tag :1973`), `#c2410c` and `#b91c1c` badges. There are four orange tones with no names. | `style.css:2047, 2153, 2233, 2658…` | One `--signal` plus one `--signal-ink`. The focus ring becomes a token. |
| D4 | Med | **Duplicate components.** There are 3 identical 16:9 video wrappers (`.mission__video :1040`, `#lessons .video-container :1460`, `.lessons-gallery__embed :1534`), and the media shadow is copied 6 times. There are 5 button implementations: `.btn`, `.watch-all-videos :1422`, `.lessons-gallery__cta-card :1552`, `.site-nav__link--cta :348` and `.text-button :2228`. There are 5 uppercase eyebrow variants (`:907, 1007, 1151, 1295, 2021`). Footer `--social`/`--contact` blocks are byte-identical (`:1784-1810`). | as cited | §4.9 component inventory: `.button`, `.media`, `.section`, `.tile`. |
| D5 | Med | **Layout classes are borrowed by meaning.** R1 sections use `.mission`, `.mission__grid` and `.mission__eyebrow` (`r1-series.js:100-176`). `.featured` and `.mission` share one rule. | `r1-series.js`, `style.css:760` | Neutral layout primitives: `.section`, `.split`, `.stack`. |
| D6 | Med | **14 breakpoint widths**, with off-by-one pairs: 520, 600, 640, 768/769, 899/900/901, 1024/1025. The gallery uses `min-width:1024px` (`:1527`), but the footer and type switch at `max-width:1024px`, so at exactly 1024px both rules apply. | `grep @media` | 3 breakpoints (40/48/64rem). Use container queries for components (§4.7). |
| D7 | Med | **Dead code** carried from the Vite template and an abandoned OCR approach: `.hero .base/.framework/.vite` (`:113-150`), `code/.counter` (`:98-111`), `#docs` (`:1275`), `#spacer` (`:1604`), `.site-nav__brand-text` (`:237-247`), `.site-footer__text` (`:1686`). Unused files: `src/assets/hero.png`, `logo-white.png`, `javascript.svg`, `vite.svg`, `public/favicon-1.svg` (the Vite logo), and 6 unused sprite symbols in `public/icons.svg`. | as cited | Delete in Phase 0. |
| D8 | Low | `#app { text-align: center }` (`:156`), then nearly every block resets to `left`. | `style.css:156, 172, 768, 1065…` | Remove. Centre only the hero. |

### 3.2 Visual identity

| # | Sev | Finding | Evidence | Fix |
|---|---|---|---|---|
| V1 | High | **The site reads as a template, not a riding brand.** The type is system-ui at weight 500 with orange h2s and Tailwind greys (`#111827 #1f2937 #374151 #4b5563 #6b7280 #e5e7eb #f9fafb`). The cards are 10–12px rounded with the same grey shadow. Nothing in the type, shape or spacing comes from roads, signage or kit. The footage carries all the identity. | Desktop screenshots, home and R1 | §4: tarmac surfaces, signage-derived condensed display face, hard 4–8px corners, road-line motif used once. |
| V2 | Med | **Generic AI-design tells present:** (a) **ALL-CAPS tracked eyebrows** over headings: "DRIVE EQUALS BALANCE" repeats the logo directly above the h1 (`main.js:92`), "PROJECT R1" sits above "Full A licence…" (`main.js:123`), "PEOPLE" above "Collaboration" (`r1-series.js:130`), "GET IN TOUCH" (`partner-section-html.js:35`), "YOUR NEXT STEP" (`test-plan.js:100`). (b) **Identical rounded cards with one grey shadow** (6 copies of the media shadow). (c) **Gradient washes**: the partner section `#f9fafb→#fff` (`:1083`), an orange radial glow on `/test-plan/` (`:1995`), and three stacked gradients in the hero scrim (`:606-622`). (d) **A chevron appended to every footer partner link** (`:1723-1733`), which wraps onto its own line beside "Pass Masters Motorcycle Training" at 1440px. (e) **"A · B" meta strings** (`site-footer-html.js:30`, `test-plan.js:114`). (f) The `/test-plan/` page is near-black with a single orange glow. It's a legitimate brand colour, but the glow makes it read like the "dark + acid accent" template. Absent: 01/02/03 markers and fade-slide-up animations. | as cited | Delete eyebrows that repeat the heading or the logo, and keep a label only where it adds information (e.g. "Beta"). Replace shadows with surface steps on dark. Remove washes. Use plain underlined links and an external-link icon only on links that leave the site. |
| V3 | Med | **Orange is overused, so nothing is emphasised.** Every h2, eyebrow, inline link, bullet, primary button, footer link, nav CTA and focus ring is orange. On the home page at 1440px, 7 different element types are orange above the fold. | screenshots | Orange marks **one primary action per view**, plus the current nav item and focus. Headings use `--chalk`. |
| V4 | Med | **No type scale.** Sizes run 56/36px (h1), `clamp(2rem,6vw,3.4rem)` (feedback h1), 24/20px (h2), and then 1.6, 1.35, 1.05, 0.98, 0.95, 0.92, 0.9, 0.88, 0.85, 0.84, 0.8, 0.8125, 0.78, 0.75, 0.7, 0.68rem. Weights include a synthetic 650 (feedback page), and `font-synthesis: none` stops faux bold. | `style.css:69-93, 2028`, `grep font-size` | 7-step fluid scale (§4.3). |
| V5 | Med | **The hero is crowded, and the brand sits under the copy.** On the home page the orange eyebrow sits over the black-and-red helmet and is illegible (screenshot, 1440px). On R1 the h1 and eyebrow sit across the riders' chests and faces. The R1 hero is plain black until the 432 KB JPG arrives, because the image is injected by JS (screenshot taken right after navigation). The desktop nav logo is 100×100px, which makes the bar 108px tall, 12% of a 900px viewport. When the bar turns white it hides section headings: "Test routes" was under the bar at scroll 2300. | screenshots; `style.css:390-401` | Hero copy goes bottom-left over a single directional scrim. Logo becomes an SVG at 40–48px. Nav height ≤64px. |
| V6 | Low | **Partner logos need a light surface.** PassmastersMC and RNC are raster logos on white. This is why a dark theme still needs one light "concrete" strip. | `r1-series.js:179-236` | A sponsor strip on `--chalk`. |
| V7 | Low | **Big gap under the Project R1 teaser title.** The grid uses `align-items: center`, so on desktop the body copy floats about 80px below the h2 (screenshot). | `style.css:994` | `align-items: start`. |

### 3.3 Accessibility (WCAG 2.2 AA)

Measured ratios use the WCAG relative-luminance formula, run in the page.

| # | Sev | Finding | Evidence | Fix |
|---|---|---|---|---|
| A1 | High | **Orange text on white fails.** `#FF6600`/`#fff` = **2.94:1**. It's used for every h2 (24px/500, which needs 3:1 as large text, so it fails), eyebrows at 0.7–0.8rem (need 4.5:1), `.featured__inline-link` and the footer home-link hover. In dark mode `#FF8533` = **2.43:1**. | `style.css:85, 815, 908, 1008, 1296` | On dark surfaces orange text is 6.20:1. On the one light strip use `--signal-ink #B34700` (5.50:1). |
| A2 | High | **White on orange buttons fails:** 2.94:1. This affects `.btn--primary`, `.watch-all-videos`, `.lessons-gallery__cta-card` and the nav "Partner" pill. | `style.css:349-351, 1349-1352, 1428-1429, 1564-1565` | Tarmac text on orange = **6.20:1** (§4.2). |
| A3 | High | **Hero video: no pause control and ignores reduced motion.** It's a 53.7s loop that autoplays, which falls under 2.2.2 (Pause, Stop, Hide: motion over 5s). `prefers-reduced-motion` is only used for scroll behaviour and the nav transition. | `main.js:85-90, 249-262` | Don't autoplay under `prefers-reduced-motion: reduce` (show the poster). Add a visible pause/play toggle (≥24px, labelled). |
| A4 | High | **No `<main>` landmark and no skip link** on `/` and `/r1-series.html`. Measured: `main: 0`. `/test-plan/` has `<main id="main">` but still no skip link. | `main.js:83-247`, `r1-series.js:53-247` | Wrap content in `<main id="main">`. Make `<a class="skip-link" href="#main">` the first focusable element. |
| A5 | Med | **Focus ring is invisible against orange.** The `.btn--primary` focus outline is `--accent`, 3px offset. On white that's 2.94:1, below the 3:1 non-text contrast in 1.4.11, and it's the same colour as the button it surrounds. | `style.css:1373-1376` | One global `:focus-visible` ring in `--chalk` on dark (16.01:1), 2px plus a 2px offset. |
| A6 | Med | **Low-opacity controls.** Hero social icons sit at `opacity: .45` over video (`:698`), so contrast depends on the frame and is visibly faint in the screenshots. Footer meta is `rgba(255,255,255,.45)` on `#000` = **4.43:1** at 13px (`:1930`), just below 4.5. | as cited | Icons at full opacity on a scrim chip. Meta text as `--kerb` (7.50:1). |
| A7 | Med | **Mobile menu focus.** Escape closes the menu but doesn't return focus to the toggle. Focus doesn't move into the menu on open. The label "Open page sections menu" is inaccurate, since the menu also links to other pages. Clicking outside the menu closes it, which is fine. | `init-site-nav.js:41-89` | Return focus on Escape. Label it "Menu" (state is in `aria-expanded`). Consider `<dialog>` or the Popover API for the mobile sheet. |
| A8 | Med | **Vague link text and title-case button labels.** "here" (`r1-series.js:154`) fails 2.4.4 out of context. "About Project R1" is duplicated as both a button and an image-link with `aria-label="About Project R1 (opens Project R1 page)"` (`main.js:132-140`), so screen readers hear two adjacent links to the same place. | as cited | Make the image `aria-hidden`/`tabindex="-1"`, or make the whole card one link. Rewrite "here". |
| A9 | Med | **`aria-labelledby` on a plain `<div>`** (`main.js:217, 227`) does nothing without a role. | as cited | Use `<section>`. |
| A10 | Low | `role="presentation"` on the R1 fact card's wrapper (`r1-series.js:115`) is harmless but noise. The fact "list" is really a description list. | as cited | `<dl>` with `<dt>`/`<dd>`. |
| A11 | Low | The root font is set in px (`font: 18px/145%`, `16px` ≤1024px, `style.css:19-31`), which overrides the user's default font-size setting. | as cited | `font-size: 100%`, with fluid steps in rem (§4.3). |

### 3.4 Responsive and CSS architecture

| # | Sev | Finding | Evidence | Fix |
|---|---|---|---|---|
| R1 | Med | **Specificity escalation.** Examples: `.site-nav.site-nav--on-light .site-nav__list a:not(.site-nav__link--cta):hover` (`:523`), ID-scoped rules `#lessons p { color:#000 }` (`:1068`), `#lessons .value-bullets li` (`:1403`), `#center .hero-main h1` (`:1300`), `:visited` patches `a.btn.btn--primary:visited` (`:1378-1384`), and 4 `!important`s (`:2059, 2695, 2754, 2811`). Two `aria-current` rules say the same thing (`:376-382`). | as cited | Cascade layers plus `:where()` in base and reset (§5). Remove the IDs from selectors. |
| R2 | Med | **Nav theming runs on scroll in JS**, using `getBoundingClientRect` on every scroll event (`init-site-nav.js:25-39`). It also sets inline custom properties per scroll tick on mobile (`:10-23`). | as cited | With one dark theme there's no light/dark swap to compute. Keep a single `IntersectionObserver` on the hero to toggle "solid". Drop the per-frame alpha fade. |
| R3 | Med | **Fluid type is used once** (feedback h1). Everything else snaps at 1024px. | `style.css:76, 90` | `clamp()` scale (§4.3). |
| R4 | Low | **No container queries or logical properties.** The media/copy splits (`.mission__grid`, `.lessons__grid`, `.partner__layout`) all switch at the viewport's 900px, whatever their container width. There are 28 physical `left/right/padding-left/margin-left` declarations. | `grep` | `@container` for `.split` and the gallery. Use `inset-inline`, `padding-inline-start`. |
| R5 | Low | **Content column vs full-bleed.** The white sections are capped at 1126px, but the footer is full-bleed black. On wide screens the page has ragged edges (screenshot at 1440px). | `style.css:764, 1634` | Full-bleed sections with an inner `.wrap`. |

### 3.5 Performance

| # | Sev | Finding | Evidence | Fix |
|---|---|---|---|---|
| P1 | High | **Hero video is 54.5 MB.** `public/hero-background.mov`: HEVC, 1920×1080, 53.7s, ~8.1 Mbps, **with an AAC audio track** that is always muted. `preload="auto"`, no `poster`, one source (sent twice, `main.js:86-87`). In the review browser `canPlayType('video/quicktime')` and `canPlayType('video/mp4; codecs="hvc1"')` both returned `""` (it still played, because the browser on macOS used the platform decoder). Firefox and Chrome on Windows/Linux without HEVC support get the `#0a0a0c` fallback: a black hero. | `ls -la public`, `mdls` | Cut an 8–12s loop. Export 1280×720 **AV1 WebM (~1.5 MB) + H.264 MP4 (~3 MB)**, strip audio (`-an`). Add an AVIF/JPEG poster (≤80 KB). `preload="none"`, then start playback from JS only when the hero is visible, motion is allowed and `navigator.connection.saveData` is not set. |
| P2 | High | **9 YouTube iframes on the home page.** The mission and lessons embeds have no `loading="lazy"` (`main.js:168, 206`). Each iframe pulls roughly 0.5–1 MB of YouTube JS when it loads. | `document.querySelectorAll('iframe').length === 9` | Use a facade (a thumbnail plus a play button that swaps in `youtube-nocookie.com/embed/...?autoplay=1` on click), as in `lite-youtube`. Until then, add `loading="lazy"` to every embed. |
| P3 | High | **LCP image injected by JS.** The R1 hero `<img>` only exists after `r1-series.js` runs, so the preload scanner can't find it, and the hero was black when the screenshot was taken. `r1-cover.JPG` is 1522×702, 432 KB, with no `srcset` and no modern format. The same file is the home teaser, displayed at 468×263. | `r1-series.js:62-67`, `main.js:141-148` | Put the hero markup in the HTML (§5.3). Use `<picture>` with AVIF/WebP and a `srcset` at 640/1024/1600w, plus `<link rel="preload" as="image" imagesrcset>`. |
| P4 | Med | **Logo and favicon.** `logo.png` is 400×400 and 97 KB, displayed at 44–100px. `public/favicon.svg` is **664 KB** because it wraps an embedded raster (`data:image` inside an SVG). | `sips`, `grep data:image` | Redraw the D=B mark as true vector SVG (<5 KB). Add a favicon set: 32px `.ico`, `apple-touch-icon` 180px, and a 512px maskable icon in `site.webmanifest`. |
| P5 | Med | **Render-blocking third parties.** Contentsquare loads synchronously in `<head>` (`index.html:7`, `r1-series.html:11`). gtag sits between `</head>` and `<body>` (`index.html:10-18`), which is invalid HTML. Neither waits for consent. | as cited | `async`/`defer`, placed inside `<head>`. Load both after consent (PECR). |
| P6 | Low | **No web fonts today** (good for performance). If the display face in §4.3 is added, self-host a woff2 latin subset of one weight (~20 KB), use `font-display: swap`, and add a metric-matched fallback (`size-adjust`) to avoid CLS. | — | — |

### 3.6 SEO and meta

| # | Sev | Finding | Evidence | Fix |
|---|---|---|---|---|
| S1 | High | **Home `<title>` is the package slug** `drive-equals-balance` and there's no meta description. | `index.html:8` | "Motorcycle lessons and test-route videos — Drive Equals Balance" plus a ~150-character description. |
| S2 | High | **Content only exists after JS runs.** Every page ships `<div id="app"></div>`. Social scrapers (WhatsApp, Facebook, LinkedIn, iMessage) don't run JS, so shares get no preview. Google has to render to index anything. | all HTML files | Build-time HTML (§5.3). |
| S3 | Med | **No Open Graph/Twitter cards, no `link rel=canonical`, no `theme-color`, no `apple-touch-icon`, no manifest.** | HTML heads | Add per page. The OG image is a 1200×630 crop of the hero/R1 cover. `theme-color: #16181B`. |
| S4 | Med | **Facts contradict each other.** The R1 meta says "five-part" (`r1-series.html:9`), but the fact card says "Seven episodes" (`r1-series.js:117`). The "Episodes rolling through May and June 2026" schedule (`:120`) and "New episodes land on YouTube through 2026" (`:167`) are stale as of December 2026. | as cited | Fix the copy. Keep series facts in one data object. |
| S5 | Low | YouTube embeds use `youtube.com` rather than `youtube-nocookie.com`. There's no structured data (`Person`/`Organization`, `VideoObject` for the featured lessons). | `main.js:49` | Switch the domain. Add JSON-LD when the HTML is static. |

### 3.7 Content and UX copy

| # | Sev | Finding | Evidence | Fix |
|---|---|---|---|---|
| C1 | Med | **The nav's one CTA targets sponsors, not learners.** The orange pill is "Partner", while "Book a lesson" (the primary learner action) appears only in the hero. | `site-nav-html.js:39` | The nav CTA becomes "Book a lesson". "Partner" becomes a normal link. |
| C2 | Med | **Title Case on CTAs and headings**, where the site's own voice is sentence case: "Book a Lesson", "Watch Free Lessons", "My Mission", "Partner With Drive Equals Balance". | `main.js:97-98, 157`, `partner-section-html.js:26` | Sentence case: "Book a lesson", "Watch free lessons". |
| C3 | Med | **The hero lede is generic.** "Practical coaching for balance, control, and calm riding" could belong to any school, and it uses the US spelling "leveling" (`main.js:94`). The name's idea, that drive equals balance, is never explained. | `main.js:93-94` | Say who it's for and what it gets them, e.g. "Free Mod 1 and Mod 2 lessons from a working instructor, plus real test-route rides around London." Fix the spelling to "levelling". |
| C4 | Low | **Vague or duplicated CTAs.** "Where to watch" (R1 hero) scrolls to a section that just links to YouTube. "Watch on Drive Equals Balance" is unclear. "Show Me tell Me" has inconsistent casing (`main.js:18`). | as cited | "Watch episode 1 on YouTube" (and set `r1SeriesYoutubeVideoId`). "Show me, tell me". |
| C5 | Low | **The sponsor list is maintained twice**: logos in `r1-series.js:179-236` and text links in `site-footer-html.js:38-65`. | as cited | One `SPONSORS` array in `site-constants.js`. |

---

## 4. Proposed design system v2

### 4.1 Direction

**Tarmac, kit and signage.** The site should feel like standing in a test-centre car park: dark asphalt, a hi-vis orange that means "act here", plain white road-sign lettering, and hard edges. The things learners see and use (route videos, the practice plan, booking) sit on quiet surfaces. The boldness is spent on **one element: the hero**. That means full-bleed helmet-cam footage and one large condensed sentence-case headline at the bottom-left, with a single dashed white "centre line" rule under it, the only place that motif appears. Everything below the hero stays calm and plain.

**Generic defaults deliberately avoided:**
- *Cream background + serif + terracotta.* There is no editorial heritage here, and a serif would fight the sport and sign-language register.
- *Near-black + one glowing acid accent with radial glows.* Orange stays, because it's the logo and the hi-vis, but with **no glows, no gradients, and no orange headings**. It is reserved for actions.
- *Tailwind grey ramp and identical rounded shadowed cards.* These are replaced by three named surfaces and borders. Radii top out at 8px.
- *Tracked uppercase eyebrows over every heading.* These are removed. The one uppercase element allowed is the small "Beta" tag.
- *Light/dark auto-switching.* This audience doesn't need it, and the half-built version is the source of A1 and D2. The site ships one theme, `color-scheme: dark`, and print stays light.

### 4.2 Colour (6 core values + 1 derived)

| Token | Hex | Role |
|---|---|---|
| `--tarmac` | `#16181B` | Page background, text on orange |
| `--asphalt` | `#24272B` | Raised surfaces: panels, cards, nav menu, inputs |
| `--chalk` | `#F2F3F4` | Primary text on dark, focus ring, the one light strip (sponsors) |
| `--kerb` | `#A3A9B0` | Secondary text, captions, meta, borders at 30% |
| `--signal` | `#FF6A13` | Primary-action fill, current nav item, links on dark |
| `--lplate` | `#C8102E` | Dangerous-fault badge and error state (the red on a learner's L-plate). Fill only. |
| `--signal-ink` *(derived)* | `#B34700` | Orange text on the light sponsor strip only |

**Verified contrast pairs** (WCAG 2.x, computed):

| Foreground / background | Ratio | Use | Passes |
|---|---|---|---|
| `--chalk` / `--tarmac` | 16.01 | body, headings | AAA |
| `--kerb` / `--tarmac` | 7.50 | secondary text | AAA |
| `--kerb` / `--asphalt` | 6.33 | text in panels | AA |
| `--signal` / `--tarmac` | 6.20 | links, current item | AA |
| `--signal` / `--asphalt` | 5.23 | links in panels | AA |
| `--tarmac` / `--signal` | 6.20 | **primary button label** | AA |
| `#FFFFFF` / `--lplate` | 5.88 | danger badge | AA |
| `--signal-ink` / `#FFFFFF` | 5.50 | orange text on light strip | AA |
| `--signal-ink` / `--chalk` | 4.95 | same, on chalk | AA |
| *(rejected)* `#FFFFFF` / `#FF6600` | 2.94 | current buttons | fails |
| *(rejected)* `#FF6600` / `#FFFFFF` | 2.94 | current h2s | fails |

Hover and pressed states use `color-mix(in oklch, var(--signal), var(--chalk) 15%)` and `… var(--tarmac) 15%` instead of new hex values.

### 4.3 Typography

- **Display:** **Barlow Condensed** 600 (OFL, self-hosted woff2, latin subset). It was drawn from highway signage and number plates, so it comes from the same world as the content. Set in **sentence case**, as UK road signs are (Transport is mixed case), with no tracking. Used for h1–h2 only.
- **Body/UI:** keep the system stack (`system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`). It costs nothing and is very legible on phones in bright light. Weights are 400 and 600 only. No 500, no synthetic 650.
- **Numbers:** `font-variant-numeric: tabular-nums` for fault counts, steppers and episode numbers.
- **Measure:** body copy `max-inline-size: 65ch`. The current 38rem is about 70ch at 0.98rem, which is OK but implicit.
- **Line-height:** 1.55 for body, 1.1 for display, 1.3 for UI.

Fluid scale, ratio ≈1.25, interpolated 360→1280px:

| Step | Token | Value | Use |
|---|---|---|---|
| −1 | `--step--1` | `clamp(0.83rem, 0.80rem + 0.15vw, 0.90rem)` | captions, meta, badges |
| 0 | `--step-0` | `clamp(1.00rem, 0.96rem + 0.20vw, 1.125rem)` | body |
| 1 | `--step-1` | `clamp(1.20rem, 1.13rem + 0.35vw, 1.40rem)` | lede, h3 |
| 2 | `--step-2` | `clamp(1.44rem, 1.31rem + 0.60vw, 1.75rem)` | h3 display, card titles |
| 3 | `--step-3` | `clamp(1.73rem, 1.50rem + 1.10vw, 2.25rem)` | h2 |
| 4 | `--step-4` | `clamp(2.07rem, 1.70rem + 1.90vw, 3.10rem)` | page h1 (R1, test-plan) |
| 5 | `--step-5` | `clamp(2.50rem, 1.90rem + 3.00vw, 4.50rem)` | home hero h1 only |

### 4.4 Space, radii, elevation, motion, layers, breakpoints

- **Space** (rem, 4px base): `3xs .25`, `2xs .5`, `xs .75`, `s 1`, `m 1.5`, `l 2`, `xl 3`, `2xl 4`. Sections use `--space-section: clamp(3rem, 2rem + 5vw, 6rem)` and gutters `--gutter: clamp(1rem, 0.5rem + 2.5vw, 2rem)`.
- **Radii:** `--radius-s 4px` (inputs, badges, focus), `--radius-m 8px` (buttons, media, panels), `--radius-pill 999px` (status tags only). Kerbs and signs have hard edges, so the 10/12/16px values go.
- **Elevation:** surface steps, not shadows (`tarmac → asphalt`, plus a 1px `--line` border). One `--shadow-overlay: 0 12px 32px rgb(0 0 0 / .45)` for the mobile menu sheet only.
- **Motion:** `--dur-fast 120ms` (hover colour), `--dur-base 200ms` (menu, toggles), `--dur-slow 320ms` (menu sheet height). `--ease-out: cubic-bezier(.2,.7,.2,1)`. A global reduced-motion rule sets all durations to `0ms` and stops the hero video. No scroll-triggered entrance animations.
- **Z-index:** `--z-raised 1`, `--z-hero-content 2`, `--z-nav 100`, `--z-menu 110`, `--z-skip 1000`.
- **Breakpoints** (media, for page layout only): `40rem` (gallery 2-up), `48rem` (nav inline vs menu), `64rem` (wide layout). Components use **container queries**: `.split` goes two-column at `@container (inline-size > 44rem)`, and the gallery shows 2, 3 or 4 items at 32, 48 or 64rem container width.

### 4.5 Token block

```css
/* src/styles/tokens.css */
@layer tokens {
  :root {
    color-scheme: dark;

    /* Colour: core */
    --tarmac: #16181B;
    --asphalt: #24272B;
    --chalk: #F2F3F4;
    --kerb: #A3A9B0;
    --signal: #FF6A13;
    --lplate: #C8102E;
    --signal-ink: #B34700; /* orange text on light surfaces only */

    /* Colour: roles */
    --surface-0: var(--tarmac);
    --surface-1: var(--asphalt);
    --surface-light: var(--chalk);
    --text: var(--chalk);
    --text-muted: var(--kerb);
    --text-on-signal: var(--tarmac);
    --link: var(--signal);
    --line: color-mix(in oklch, var(--kerb) 30%, transparent);
    --focus-ring: var(--chalk);
    --action: var(--signal);
    --action-hover: color-mix(in oklch, var(--signal), var(--chalk) 15%);
    --action-pressed: color-mix(in oklch, var(--signal), var(--tarmac) 15%);
    --danger: var(--lplate);
    --scrim: linear-gradient(to top, rgb(22 24 27 / .85), rgb(22 24 27 / 0) 60%);

    /* Type */
    --font-display: "Barlow Condensed", "Arial Narrow", system-ui, sans-serif;
    --font-body: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
    --step--1: clamp(0.83rem, 0.80rem + 0.15vw, 0.90rem);
    --step-0:  clamp(1.00rem, 0.96rem + 0.20vw, 1.125rem);
    --step-1:  clamp(1.20rem, 1.13rem + 0.35vw, 1.40rem);
    --step-2:  clamp(1.44rem, 1.31rem + 0.60vw, 1.75rem);
    --step-3:  clamp(1.73rem, 1.50rem + 1.10vw, 2.25rem);
    --step-4:  clamp(2.07rem, 1.70rem + 1.90vw, 3.10rem);
    --step-5:  clamp(2.50rem, 1.90rem + 3.00vw, 4.50rem);
    --leading-body: 1.55;
    --leading-ui: 1.3;
    --leading-display: 1.1;
    --measure: 65ch;

    /* Space */
    --space-3xs: .25rem; --space-2xs: .5rem; --space-xs: .75rem;
    --space-s: 1rem; --space-m: 1.5rem; --space-l: 2rem;
    --space-xl: 3rem; --space-2xl: 4rem;
    --space-section: clamp(3rem, 2rem + 5vw, 6rem);
    --gutter: clamp(1rem, 0.5rem + 2.5vw, 2rem);
    --wrap: 72rem;

    /* Shape and depth */
    --radius-s: 4px; --radius-m: 8px; --radius-pill: 999px;
    --shadow-overlay: 0 12px 32px rgb(0 0 0 / .45);
    --target-min: 44px;

    /* Motion */
    --dur-fast: 120ms; --dur-base: 200ms; --dur-slow: 320ms;
    --ease-out: cubic-bezier(.2, .7, .2, 1);

    /* Layers */
    --z-raised: 1; --z-hero-content: 2; --z-nav: 100; --z-menu: 110; --z-skip: 1000;

    /* Nav */
    --nav-h: calc(56px + env(safe-area-inset-top, 0px));
  }

  @media (prefers-reduced-motion: reduce) {
    :root { --dur-fast: 0ms; --dur-base: 0ms; --dur-slow: 0ms; }
  }
}
```

### 4.6 Component inventory (v2)

| Component | Replaces | Variants | States to design and test |
|---|---|---|---|
| `.skip-link` | none (new) | — | hidden, focus-visible (top-left, `--z-skip`) |
| `.nav` | `.site-nav*` (≈400 lines) | over-hero (transparent with top scrim) / solid (`--surface-0`) | default, scrolled-solid, menu-open (mobile), link hover, `aria-current`, focus. CTA = "Book a lesson". |
| `.hero` | `#center.hero-container` | video / image | poster-only (reduced motion, Save-Data), playing, paused (toggle visible), image loading (poster colour = `--tarmac`) |
| `.button` | `.btn`, `.watch-all-videos`, `.lessons-gallery__cta-card`, `.site-nav__link--cta`, `.feedback-submit` | `--primary` (signal fill, tarmac text), `--secondary` (1px chalk outline), `--quiet` (text button) | default, hover, pressed, focus-visible, disabled, `aria-busy`. Optional leading icon slot. No `:visited` patching. |
| `.link` | `.featured__inline-link`, `.featured__collab-link`, `.text-button` (as link) | inline (underlined), standalone, external (icon + visually hidden "opens in new tab") | default, hover, visited (same colour), focus |
| `.section` + `.wrap` | `.mission`, `.featured`, `#lessons`, `.partner` | default (`--surface-0`), `--raised` (`--surface-1`), `--light` (chalk strip for sponsor logos) | — |
| `.split` | `.mission__grid`, `.lessons__grid`, `.partner__layout` | `--reverse`, `--aside` (1.15/0.85) | container-query collapse |
| `.media` | 3 video wrappers, `.featured__teaser-link` | `--video` (YouTube facade), `--image` | facade idle, loading, playing, focus; fixed 16:9 aspect ratio (no CLS) |
| `.gallery` | `.lessons-gallery*` | — | scroll position start/middle/end (edge fade hint), focus on scroller, prev/next buttons (optional) |
| `.tile` | `.partner__cta`, `.r1-series__fact-card`, `.plan-item`, `.plan-notes` | `--link` (whole tile clickable), `--static` | hover, focus, (plan) severity accent |
| `.logo-strip` | `.r1-sponsors__*` | — | link hover/focus on light surface |
| `.footer` | `.site-footer*` | 2-col / 3-col by container width | link hover/focus |
| Form controls | `.module-choice`, `.stepper`, `.report-row__flag`, `.upload-box`, `.custom-notes` | radio chip, stepper, check flag, drop zone, textarea | default, hover, focus-visible, checked, invalid (`aria-invalid` → `--danger` border + message), disabled |
| `.badge` | `.beta-tag`, `.fault-badge*` | `--beta` (signal), `--serious` (signal-ink fill + white text, 5.50:1), `--dangerous` (lplate) | — |
| `.status` | `.feedback-status` | info / error | live region announcements |

---

## 5. CSS architecture

### 5.1 File and layer structure

```
src/styles/
  index.css          @layer reset, tokens, base, legacy, layout, components, pages, utilities;
                     @import "./reset.css" layer(reset);  …etc.
  reset.css          modern reset, all selectors wrapped in :where()
  tokens.css         §4.5
  fonts.css          @font-face (Barlow Condensed 600, swap, unicode-range latin) + metric fallback
  base.css           :where(html, body, h1…h4, p, a, img, :focus-visible) — element defaults, one focus ring
  legacy.css         today's style.css, unchanged, wrapped in @layer legacy
  layout/            wrap.css, section.css, split.css, stack.css
  components/        button.css, link.css, nav.css, hero.css, media.css, gallery.css, tile.css,
                     logo-strip.css, footer.css, form.css, badge.css, skip-link.css
  pages/             test-plan.css (planner-specific grid only), print.css
  utilities.css      .visually-hidden, .flow > * + *, .measure
```

Rules:
- **Base and reset use `:where()`**, so they have zero specificity and any class beats them.
- **Components are one class deep** (`.button--primary`, never `#lessons .x` or `.a.b .c`). State comes from attributes (`[aria-current]`, `[aria-expanded="true"]`, `:has(:checked)`), not extra modifier classes toggled by JS.
- **Native nesting** only for states and children of the same block. Nest no more than 2 levels.
- **Logical properties** by default (`margin-inline`, `padding-block`, `inset-inline-end`).
- **No raw hex, rgba or px outside `tokens.css`.** The exceptions are 1px hairlines and media-query values. Enforce this with Stylelint (`color-no-hex` with a tokens-file override, `declaration-property-value-disallowed-list`).

### 5.2 Incremental migration

The key point: **layer order beats specificity.** Wrapping today's `style.css` in `@layer legacy`, placed *before* `layout` and `components`, means any new one-class component rule overrides old high-specificity selectors such as `.site-nav.site-nav--on-light .site-nav__list a:not(...)`, with no `!important` battles.

1. Create `src/styles/index.css` with the layer order statement. Move `style.css` to `legacy.css` inside `@layer legacy`. Change the three page imports to `./styles/index.css`. **The visuals don't change**: everything is still legacy, and a single layer keeps its internal cascade intact.
   - Caveat: `!important` inverts layer precedence. The 4 `!important`s in legacy (`[hidden]`, `.visually-hidden` and 2 print rules) would beat later layers. Move them to `utilities` and `pages/print.css` in the same commit.
2. Add `tokens`, `reset` (minimal, so existing layouts aren't shifted) and `base`.
3. Migrate **one block per PR**, in this order: button → link → media → section/split → nav → hero → footer → gallery → tiles → forms. For each block: write `components/x.css`, swap the class names in the JS template, then delete that block's rules from `legacy.css`. A PR is done when the block has no rules left in legacy.
4. When `legacy.css` is empty, delete it and the layer name.

### 5.3 Markup: from JS strings to build-time HTML

**Superseded:** the Next.js migration server-renders every page, so this step is no longer needed. Kept for the record.

Today, `innerHTML` builds the whole page (DESIGN.md §4.2). Keep the string functions, but run them **at build time**: add a ~30-line local Vite plugin using `transformIndexHtml`. It replaces `<!-- @nav -->`, `<!-- @footer -->` and `<!-- @partner -->` in each HTML entry with the output of `getSiteNavHtml()` and the other functions, imported in Node. Static page content (hero, sections) moves into the `.html` files. Page JS then only *enhances*: the nav menu, the video, the planner and the YouTube facades.

What this gets:
- no flash of empty page
- a working page without JS
- OG and SEO content in the HTML
- the LCP image is discoverable by the preload scanner
- markup is reviewable as HTML

`test-plan.js` keeps rendering its dynamic checklist rows.

---

## 6. Phased roadmap

Each phase ships on its own and leaves the live site working. Effort: S ≤ ½ day, M 1–2 days, L 3–5 days.

### Phase 0: Quick wins (≤ 1 day, no visual redesign) — done in `145bff2`

All items shipped, except that the hero video has only an H.264 MP4 source and a 77 KB JPEG poster: no AV1 WebM or AVIF poster yet. The hero video's pause control moved to Phase 1.

| Item | Effort | Acceptance criteria |
|---|---|---|
| Remove the dark-mode token block (`style.css:34-50`) and set `color-scheme: light` for now. Change `--text` to `#111827`. | S | With OS dark mode on, h2s render `#FF6600` and the gutters are white. No invisible default text. |
| Make orange text readable: h2/eyebrow/inline-link colour `#B34700`. Primary button labels `#16181B` on orange. | S | Every orange-text and orange-button pair is ≥4.5:1 (axe / DevTools contrast check). |
| Add `<main id="main">` on home and R1, and a skip link on all 3 pages. | S | Tab from the URL bar: the first stop is "Skip to content", which moves focus to `main`. |
| Hero video: add `poster`, `preload="none"`, and skip `play()` under reduced motion. Re-encode to 720p H.264 MP4 + AV1 WebM, about 10s, no audio. Keep the `.mov` out of `public/`. | M | Home page transfer before interaction is <3 MB (excluding YouTube). Hero shows footage in Firefox. With reduced motion on, only the poster shows. |
| `loading="lazy"` on the mission/lessons iframes. Switch to `youtube-nocookie.com`. | S | Only iframes in the first viewport load on first paint (Network panel). |
| Head hygiene: real home `<title>` and description; move gtag inside `<head>`; `async` on Contentsquare. | S | HTML validator shows no "script between head and body" error. No render-blocking third-party script in Lighthouse. |
| Content fixes: five vs seven episodes, stale 2026 schedule, "leveling", "Show Me tell Me", the "here" link, sentence-case CTAs. | S | `grep -n "five-part\|leveling\|May and June" ` returns nothing. |
| Footer meta alpha `.45 → .7`. Hero social icons at `opacity: 1` on a scrim chip. | S | Meta ≥4.5:1, icons ≥3:1 against the scrim. |
| Delete dead CSS (D7) and unused assets. Replace the 664 KB favicon with a vector or a 32px PNG. | S | `style.css` shrinks by ~150 lines. `public/` + `src/assets/` shrink by ~1.4 MB (excluding the video). The page is visually unchanged (screenshot diff). |

### Phase 1: Tokens and accessibility foundation (≈1 week)

| Item | Effort | Acceptance criteria |
|---|---|---|
| **Done.** Set up the layer structure (§5.2 steps 1–2) with legacy wrapped. `src/styles/order.css` declares the order and is imported first, because Turbopack hoists `@import` and otherwise emits the order statement last. `npm run lint:css` is a small script (`scripts/check-css.mjs`) rather than Stylelint. | M | All 24 screenshot baselines unchanged. `npm run lint:css` passes; there's no CI yet to run it in. |
| **Done.** Add `tokens.css`. Every raw colour in both legacy files moved there as a named legacy palette (119 tokens, values unchanged); §4.5's new theme tokens come in Phase 2. | M | No hex or rgba outside `tokens.css` (enforced by `lint:css`). Screenshots unchanged. |
| **Done.** One global `:focus-visible` ring in base. Delete the 28 per-component outlines. | S | Every interactive element shows a ≥3:1 ring (`e2e/focus.spec.js` tabs through every page). 3 `outline:` declarations remain: the global rule, the upload box (its file input is invisible) and the members content card's stretched link. Colour comes from `--focus-ring`, white on dark surfaces. |
| **Partly done.** Root is `112.5%` (`100%` at ≤1024px) and the h1/h2 sizes are rem, so text follows the browser setting with no change at the default. **The fluid 7-step scale moves to Phase 2**: collapsing today's ~25 sizes into it changes how the site looks, so it belongs with the new display typeface. | S | No px font-size anywhere (`lint:css`). `e2e/typography.spec.js` checks text grows 1.25× when the browser default goes from 16px to 20px. |
| **Done.** Hero video pause/play toggle. Pause automatically when the hero is off-screen (IntersectionObserver). | S | WCAG 2.2.2 met. The toggle is keyboard reachable, has an accessible name, and reflects state with `aria-pressed`. |
| **Done.** Mobile menu: return focus on Escape, rename the label, close on `matchMedia` change. | S | Keyboard-only walkthrough passes. Screen reader reads "Menu, collapsed/expanded". |
| **Done.** Playwright smoke and visual-regression suite (marketing, tool, legal and signed-out members pages × 3 widths) plus axe. Do this **first**, before any CSS refactor. | M | `npm run test:e2e` fails on new serious/critical axe violations or a screenshot diff over 10 pixels without an approved baseline. (A 0.5% ratio proved far too loose: it hid a whole new button. Phase 2 step 3 also lowered the per-pixel colour tolerance to 0.02.) |
| **Done.** Update DESIGN.md (§7). Rewritten as the source of truth for what exists today: rules, CSS architecture, tokens with contrast pairs, components, content style guide, accessibility and performance contract, how-to. The Phase 2 "never" rules (no uppercase eyebrows, max 8px radius, one primary button per view) stay here until the code meets them; open findings stay here too. | S | Every path, class and token in the doc exists in code (checked by script). |

### Phase 2: Component refactor and theme switch (≈2 weeks)

Adjusted for Next.js. The build-time partials item is gone, because server rendering already ships every page's HTML (see "Next.js update"). The fluid type scale came in from Phase 1.

The order keeps the site looking consistent at every commit. Steps 2–11 move one block at a time into `@layer components` (§5.2 step 3) and **keep today's look**. They write against role tokens, so step 12 can restyle the whole site by changing token values and deleting the leftovers. Each component step:
- adds `src/styles/components/<block>.css`, imported in `@layer components` from both entry files;
- switches the JSX to the new classes and deletes the block's rules from `legacy.css` (and `legacy-members.css` where it applies);
- keeps screenshot diffs to a deliberate, reviewed minimum. Where several look-alikes merge into one component, small differences between them are evened out, and the re-recorded baselines are checked image by image.

| Step | Item | Effort | Acceptance criteria |
|---|---|---|---|
| 1 | **Done.** Sponsors and social links from one data list: `src/lib/site-links.js` (channel URLs and `SOCIAL_LINKS`, strings only so the client test-plan tool can import it) and `src/lib/sponsors.js` (`SPONSORS`, with logos). Rendered links, link text and alt text are identical to before on all static pages. | S | Adding a sponsor is one entry, and it shows up in both the R1 logo row and the footer. No channel URL is typed out more than once. Screenshots unchanged. |
| 2 | **Done.** `.button` in `src/styles/components/button.css` replaces `.btn` (both variants), `.watch-all-videos`, `.feedback-submit`, `.text-button` and the members `.member-btn--*`/`.member-submit`. Variants `--primary`, `--secondary`, `--quiet`, `--danger`, `--done`. Adds shape, size and motion tokens. **Moved to later steps:** the nav pill (`.site-nav__link--cta`, step 6) and the gallery tile (`.lessons-gallery__cta-card`, step 9), which aren't buttons in layout terms. Deliberate visual changes: all buttons at least 48px tall (≈2px taller under 1024px), no shadow on the YouTube buttons, test-plan submit at weight 600 not 700, members' outline buttons get the secondary glass fill. The blur behind the mobile hero's "Watch free lessons" now renders; it was declared before but didn't show in the old screenshots. | M | One button implementation, down from 6. States covered: hover, pressed, focus-visible, disabled, `aria-busy`. |
| 3 | **Done.** `.link` (`src/styles/components/link.css`) rendered by `<TextLink>`, with `standalone` and `external` (new tab plus visually hidden "(opens in new tab)"). Colour follows the surface through `--link`. Replaces `.featured__inline-link`, `.featured__collab-link`, the members `.member-page a` rule and the test plan's `.feedback-beta-note a`/`.plan-channel a`. (`.text-button` went to `.button--quiet` in step 2.) Also: the screenshot test now uses a 0.02 per-pixel colour tolerance. The default 0.2 let the members and legal baselines keep a stale dark-orange footer heading for weeks; a planted colour change now fails all 24 screenshots. | S | `.featured__inline-link`, `.featured__collab-link` and `.text-button` are gone. |
| 4 | **Done.** `.media` (`src/styles/components/media.css`) plus `<YouTubeEmbed>`: a link to the video on YouTube with the thumbnail and a play button, swapped for the player on click, with focus moved into it. Replaces `.mission__video`, `#lessons .video-container`, `.lessons-gallery__embed` and `.featured__teaser-link`. Frames are now true 16:9 (the old 200px/160px minimum heights stretched small ones), so pages are 12–23px shorter. The tests serve a local stand-in thumbnail and load lazy images before each screenshot. **Not measured:** Lighthouse TBT; Lighthouse isn't installed here. | M | One media wrapper, down from 4. The home page loads 0 YouTube iframes until a click. Lighthouse mobile TBT <200ms. |
| 5 | **Done.** `.section` (`--spacious`, `--tint`) and `.split` (`--reverse`, `--aside`) in `src/styles/layout/`, in `@layer layout`. Sections are size containers; `.split` stacks at a section width of ≤860px, exactly where the old ≤900px-window rule switched. Replaces the `.mission`/`.featured`/`#lessons`/`.partner` boxes, the three grids and the `__inner` wrappers. Added a 1024px test project, with its baselines recorded from the previous commit: every page except home is pixel-identical at all four widths. Home changes on purpose: Lessons padding matches Partner (+8px), stacked gap 1.75rem everywhere, the R1 teaser text keeps the same 38rem measure as other sections. **Deferred:** `.wrap`, which only matters once sections go full-bleed in step 12. | M | `.mission`/`.featured`/`#lessons`/`.partner` wrappers and the three grids are gone. Layout is correct at 375, 768, 1024 and 1440. |
| 6 | **Done.** Nav styles in `src/styles/components/nav.css` (class names kept as `.site-nav`). `useSiteNav.js` uses one IntersectionObserver on a 1px line under the bar; the mobile scroll fade it also computed was dead (every state overrode its background) and is gone. Bar is `--nav-h`: 56px, 64px from 769px (was ~63px mobile, ~115px desktop over a hero, ~69px on dark pages); desktop logo 100px → 48px. `--site-nav-offset` and `scroll-padding-top` now derive from it. Tests: the light/dark switch with zero window scroll listeners, and every in-page link on home and R1 landing with the heading below the bar. Every screenshot changed (shorter bar); reviewed and re-recorded. | M | No scroll listeners in `useSiteNav.js`. No section heading is hidden under the bar after anchor navigation. |
| 7 | **Done.** `src/styles/components/hero.css`: `.hero` with BEM parts (`__bg`, `__media`, `__scrim`, `__content`, `__eyebrow`, `__title`, `__lede`, `__actions`, `__social`, `__video-toggle`) and a `--photo` variant for R1; `id="center"` stays for the nav and video hooks. Corner positions and chip size are custom properties set once per breakpoint. Every screenshot is pixel-identical at all four widths; the hero video tests pass. | M | `#center.hero-container` rules gone. The hero video tests still pass. |
| 8 | **Done.** `src/styles/components/footer.css` (class names kept as `.site-footer`), imported from both entry files. The footer is a size container: 1 column under 640px, 2 (Partners \| Social, Contact across) to 1024px, 3 above. Pixel-identical at 375 and 1440; at 768 and 1024 the new two-column layout makes the footer 250px shorter. | S | `.site-footer*` rules gone. |
| 9 | **Done.** `src/styles/components/gallery.css`: `.gallery`, `__title`, `__track`, `__item`, `__more`. A size container: 1 item (min(320px, 85%), the next peeking in) under 560px, 2 from 560px, 3 from 760px, 4 from 960px; no viewport media queries. The "Watch more" tile lost its 160px minimum height, so it now matches the 16:9 videos (it stood taller on wide screens after step 4). Tablet screenshot unchanged; mobile, 1024 and 1440 changed on purpose (reviewed, re-recorded); 3 per row checked at a 900px window. | S | `.lessons-gallery*` rules gone. No viewport media queries in the file. |
| 10 | **Done.** `tile.css` (`.tile`, `--white`, `__title`, `__lede`, `__facts`, `__label`, `__links`, and `.tile-link` with `--instagram`/`--youtube`/`--email` stripes) and `logo-strip.css`. The R1 fact card is now a `<dl>` (it was a list inside `role="presentation"`), pixel-identical. The Partner box's corners go from 12px to the shared 10px with the fact card's shadow; tile-link stripes now keep their colour on hover (they turned grey). | S | Partner CTAs, the R1 fact card and the sponsor row use them. |
| 11 | **Done** (with 11b). `field.css` (`.field`, `.input`, textarea, `--code`, password toggle and counter), `status.css` (with `--reserve`), `badge.css`, `choices.css`, `stepper.css`; new tokens `--danger-on-dark`, `--danger-border-on-dark`, `--success-on-dark`. Member forms are pixel-identical; on the test plan the notes box takes the shared input look. New test: an invalid sign-in field gets `aria-invalid`, the coral border token, a linked message and focus. `legacy-members.css` went 575 → 399 lines here; the content card, dialog and notice followed in 11b. | L |
| 11b | **Done.** `e2e/mock-api.mjs` (a stand-in members API) and `members-visual.spec.js`: catalogue, article, locked item, account and the delete dialog, signed in, at four widths; baselines recorded before the move (commit `bdad69e`). Then `panel.css`, `content-card.css`, `dialog.css`, `notice.css` (`.notice`, `.placeholder`), tokens `--radius-card`/`--radius-panel`. Every screenshot pixel-identical. Focus and axe checks now cover the signed-in pages too, with no axe exceptions. `legacy-members.css`: 575 → 234 lines, page layout only. | M | `legacy-members.css` holds page layout only. |
| 12 | **Done.** §4.5 tokens (core colours, roles, fluid 7-step scale, space) with `color-scheme: dark`; the v1 role names now alias them. Root 100% with `--step-0` body copy; h1–h3 600, sentence case, never orange. Sections are full-width bands (content kept to `--wrap` by padding), with `--raised` (Partner) and `--light` (the chalk sponsor strip on R1, with `--signal-ink` links and a dark ring). Hero copy bottom-left with the dashed centre line under the h1; `--scrim` replaces the radial gradients; the video toggle moved to the bottom-right corner. Nav: one solid `--surface-0` look past the hero, `--scrim-top` over it, CTA "Book a lesson" (the Pass Masters course page the hero already linked, now `BOOK_LESSON_URL`). Removed: every eyebrow (the test plan keeps only its Beta badge, the one uppercase label), the page glows, footer chevrons, `.ticks`, shadows except `--shadow-overlay`, radii over 8px, orange on headings, bullets, checked chips, notices and the gallery tile. Locked content cards lost their 72% fade (axe: it took the grey text under 4.5:1). `typography.spec.js` now expects the root 1.25× and fluid text ≥1.1× (the `vw` part follows the window). **Deferred:** Barlow Condensed (Phase 3; `--font-display` is the system stack until then) and moving the last fixed rem UI sizes onto the scale (step 13). All 52 screenshots re-recorded and reviewed; two full runs: 226 passed. | M | All §4.2 contrast pairs pass in axe. Orange appears only on primary actions, the current nav item and links. All baselines re-recorded and reviewed. |
| 13 | **Done.** `legacy.css` split into `base/base.css` (root, headings, skip link, focus ring, `#app`), `pages/home.css`, `pages/test-plan.css` and `utilities/visually-hidden.css`; `legacy-members.css` became `pages/members.css`; the `legacy` layer is gone from `order.css`. Pages now sit above components, as §5.1 planned: the one rule that then reached into a component (`.member-page h2` over the dialog heading) is scoped with `:where(:not(.dialog *))`. The v1 role names are renamed to v2 roles everywhere and removed (15); 80 unused palette tokens pruned. Fixed in passing: `var(--mono)` was never defined (member article code fell back to the body font), now `--font-mono`. Every screenshot pixel-identical to step 12; two full runs: 226 passed. DESIGN.md describes v2 (layers, tokens, components, page files). **Left:** some UI text is fixed rem rather than a step (nav, buttons, form hints, test-plan rows); Barlow Condensed is Phase 3. | S | No `legacy` layer left. `DESIGN.md` describes v2. |

### Phase 3: Polish and performance (≈1 week)

| Item | Effort | Acceptance criteria |
|---|---|---|
| **Done.** Barlow Condensed 600 via `next/font/google` (`src/lib/fonts.js`, on `<html>` in all four root layouts): fetched at build time, served from the site, latin file 14.8 KB, swap, with next/font's size-adjusted Arial fallback. h1 and h2 only; h3 and the test plan's label-size h2 stay on the body face. New test: CLS <0.05 with the font held back 1.5s, on five pages at four widths. It caught one swap shift (0.057 at 1440px): the test-plan h1 fitted one line in the fallback and wrapped in Barlow, so it now uses the full 760px column. | S | ≤25 KB font transfer. CLS <0.05. |
| **Done.** Hero redesign. Bottom-left copy and the dashed centre line came in step 12. New `e2e/hero.spec.js` samples ten frames of the home video (and the R1 photo) at four widths and measures chalk against the 99th-percentile brightest pixel behind the h1. The step 12 scrim failed it on 5 of 10 frames (down to 1.9:1 on mobile, when the clip turns to bright sky). Now `--scrim` runs diagonally from the copy corner (94% → 20%), with a vertical `--scrim-narrow` at ≤1024px where the h1 spans the width; every frame passes at every width. R1's mobile crop moved to `object-position: 30% center` (it showed trees; it now shows Dan). The same spec checks the centre line is the site's only dashed rule. Later, by request: the dashed rule became a thin solid one (2px, 4rem), and the scrim was lightened to the least that passes the frame test (80% diagonal on wide screens; 70/65% vertical on narrow, clear over the rider). | M | The h1 sits over the scrim at ≥4.5:1 in every sampled frame. The rule appears nowhere else on the site. |
| **Done.** Responsive images via `next/image` instead of a hand-written `<picture>`: it serves AVIF/WebP with a `srcset` from the one master and emits the preload. R1 hero: `fill`, `sizes="100vw"`, `preload`, `fetchPriority="high"`; home teaser: `sizes` for the 576px column, lazy. At 1440w the R1 hero is 50 KB AVIF (was the 432 KB JPEG); 15 KB on a phone. It is the LCP element at every width, at 160–200 ms on the local production build. Lighthouse mobile LCP isn't measured yet; that goes with the performance budget item. `e2e/images.spec.js` guards format, size and preload. Also found GPS coordinates in the R1 photo's EXIF: `scripts/strip-exif.mjs` removed them (and the poster's EXIF) without re-encoding. | S | The R1 LCP image is ≤120 KB at 1440w. LCP <2.5s on Lighthouse mobile. |
| **Done.** Meta set. `pageMetadata()` in `src/lib/page-metadata.js` writes canonical, Open Graph and Twitter tags from one title, description and path; `metadataBase` is the live origin (`NEXT_PUBLIC_SITE_ORIGIN` overrides it). `theme-color` and `color-scheme` via `viewport` in all four layouts. `src/app/manifest.js` with 192/512 icons (one maskable). 1200×630 share cards for home and R1 in `public/og/`, built by `scripts/make-meta-images.mjs`. JSON-LD: Organization, Person and WebSite on home, CreativeWorkSeries on R1. No `VideoObject` yet: R1 embeds no episode, and Google needs an upload date the page can't state. `e2e/meta.spec.js` checks the tags, that each share image is a real 1200×630 JPEG, the JSON-LD types, and the manifest. The external validators (Facebook, LinkedIn) can only run against the deployed site. | S | Sharing preview validators show title, description and image for all 3 pages. |
| **Done.** Consent banner. gtag and Contentsquare left the `(site)` layout's `<head>`; `src/lib/consent.js` adds them only after "Allow". `<ConsentBanner>`: a fixed, non-modal panel with equal Allow and No thanks buttons. The choice lives in localStorage and is asked again after 12 months. The footer's Cookie settings (home and R1 only) reopens it; withdrawing clears the GA and Contentsquare cookies and reloads. `e2e/consent.spec.js` proves no analytics request goes out before consent, after declining, or once consent expires. Open: the privacy page is still placeholder text and needs a section on these two tools before launch. | M | No analytics requests before consent (Network panel). |
| **Done.** `e2e/budget.spec.js` (`npm run test:budget`) measures page weight by type with motion allowed, and LCP, CLS and INP under Lighthouse's mobile throttling, on home, R1, test plan and sign-in at phone size. `.github/workflows/budget.yml` runs it on pushes to main and pull requests (only this spec: screenshot baselines are macOS-only). Measuring found the nav logo was a 95 KB PNG shown at 44px; it's now ~2 KB via `next/image`. Results: home 1,486 KB, LCP 1.8 s; R1 238 KB, LCP 0.6 s; CLS 0 and INP ≤112 ms everywhere. The home hero video was 2.5 MB at every width, so home's first load was ~2.8 MB; a 984 KB H.264 re-encode fitted the budget but looked visibly soft, so the page now offers AV1 (1.2 MB, as sharp as the 2.5 MB original), then HEVC (1.1 MB, Safari), then the original H.264. Home is 1,486 KB in Chromium, and the budget counts the video within the 1.5 MB (video ≤1.25 MB). Headline contrast still passes on every sampled frame. | S | Home ≤1.5 MB on first load (excluding YouTube on click). LCP ≤2.5s, CLS ≤0.05, INP ≤200ms. |

---

## 7. DESIGN.md updates

**Done in Phase 1** (see the Phase 1 table). Items 3 and 6 are partly deferred: per-component files in `src/styles/components/` and a single `SPONSORS` list don't exist yet, so `DESIGN.md` describes them as the way to add new work and as open items. Item 6's HTML partials are superseded by the Next.js migration.

`DESIGN.md` is detailed, but it's a snapshot of an earlier working tree, and it describes problems rather than rules. Turn it into the source of truth:

1. **Correct the stale facts.**
   - `style.css` is now 2,819 lines, not "about 2,270".
   - The nav no longer has a Test feedback link. `/test-plan/` is direct-link only and `noindex` (`site-nav-html.js:7`, `test-plan/index.html:7-8`).
   - The planner now uses a riding-fault stepper with S/D flags and `localStorage`, not ticked checkboxes plus a required photo (`test-plan.js`, `test-feedback-data.js`).
   - Finding §6.3 (transparent nav on `/test-plan/`) is fixed by `data-nav-theme="dark"` (`style.css:1940-1965`).
   - The Vite input is `testPlan`, not `now`. `nowPageUrl` no longer exists.
2. **Split description from rules.** Move §6 "Observations" out to this plan, or to issues. Replace §2 "Visual design system" with: principles (§4.1 here), the token tables (colour roles with contrast pairs, type scale, space, radii, motion, z, breakpoints), and a **"never" list**: no raw hex, no orange headings, no uppercase eyebrows, no shadows on dark, no gradients, max radius 8px, one primary button per view.
3. **Add a component section per component** with: purpose, markup snippet, variants, states, accessibility notes (keyboard and ARIA), and the file in `src/styles/components/`.
4. **Add a content style guide section:** sentence case everywhere, British English, verb-first specific CTAs ("Book a lesson", "Watch the Uxbridge route"), no "click here", one idea per heading, and series facts kept in one data object.
5. **Add an accessibility and performance contract:** WCAG 2.2 AA target, reduced-motion behaviour, media budgets (hero video ≤3 MB, images AVIF/WebP with `srcset`, no iframes before interaction), and how to run the axe/Playwright checks.
6. **Update "How to add things"**: new pages use the HTML partials (§5.3), not `innerHTML`. A new sponsor is one entry in `SPONSORS`. A new component is a new file in `components/` inside `@layer components`.
7. **Add a changelog line at the top** ("Last verified against commit …") so drift is visible.
