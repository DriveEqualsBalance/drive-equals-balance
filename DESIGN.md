# Drive Equals Balance: design document

Last verified against commit `ece8140` on `migrate-next-16.5` (2026-12-11). If the code and this document disagree, the code is right and this document needs fixing in the same change.

This is the source of truth for how the site looks and is built **today**: the tokens, components, rules and checks that exist in code. Where the design is going (the dark "tarmac" theme, the new display face, component files) is in `docs/design-system-plan.md`; open findings live there too. Planned member features are in `docs/specs/`.

---

## 1. Overview

**What it is.** The marketing site and members area for *Drive Equals Balance*, the motorcycle training brand of instructor **Dan Norford**. It sends visitors to his YouTube lessons, the *Project R1* series, lesson bookings (an external link to Pass Masters Motorcycle Training) and brand partnerships, and gives signed-up members a content area.

**Audience.** UK learner motorcyclists working through CBT, A1, A2, DAS, Mod 1 and Mod 2. Also prospective sponsors, partners and fellow creators.

**Stack.** Next.js 16.5 App Router with React 19, in JavaScript/JSX, and a Go API in `backend/`. See §6.

### Pages

| URL | Route file | Contents |
|---|---|---|
| `/` | `src/app/(site)/page.jsx` | Video hero ("Book a lesson", "Watch free lessons", pause button, social icons). **Project R1 teaser** (`#project-r1`). **My mission** (`#mission`) with an embedded video. **Lessons** (`#lessons`): lede, value bullets, a "Watch all videos on YouTube" button, a featured video, and two horizontal galleries, "More lessons" (4 videos) and "Test routes" (3 videos plus a "Watch more on YouTube" tile). Then **Partner** and the footer. |
| `/r1-series.html` (rewrite to `/r1-series/`) | `src/app/(site)/r1-series/page.jsx` | Photo hero ("Where to watch", "More free lessons"). **What is Project R1?** (`#overview`) with a fact card. **Collaboration** (`#collab`) with an intro video. **Where to watch** (`#watch`). **Sponsors** (`#sponsors`). Then Partner and the footer. |
| `/pass-plan/` | `src/app/(tools)/pass-plan/page.jsx`, `src/components/TestPlanner.jsx` | **Pass Plan** tool (beta, `noindex`, no analytics) on a dark page. Opens on a start choice (two `path-card` buttons): **I'm getting ready for my first test** or **I've done a test before**; the choice is saved, a quiet **Change** button on the path bar switches, and each path keeps its own entries (old saved plans open on the retest path). Retest path: pick Mod 1 or Mod 2, step riding faults and flag S/D per item, add a note. First-test path: pick the module, then mark each skill (plain-English label, report label beneath) Fine / A bit unsure / Really struggling with a native radio group, add a note. Either way you get a practice plan (retest: sorted by severity; first test: Struggling then Unsure, with a Struggling/Unsure badge) with drills, a video card (left) and official guidance links (right: the MC-Mod2 report box, DT1, test result guide, Highway Code, national standard; OGL v3.0 note) per item. Each guidance link opens an overlay with that gov.uk section, read through gov.uk's Content API by `/pass-plan/excerpt/` (`src/lib/govuk-excerpt.js`, sanitised, cached a day) because gov.uk can't be framed; the overlay's button opens the full page or PDF in a new tab. Saved in `localStorage`. Returning to a built plan, the form is collapsed to a bar with **Edit my faults** / **Change my answers**. |
| `/pass-plan/<item id>/` | `src/app/(tools)/pass-plan/[step]/page.jsx`, `src/components/PlanStep.jsx` | One area of the rider's built plan using the whole screen: large video played in place, advice, guidance, previous and next. Static, one per report item; `TestPlanner` (with `stepId`) supplies the saved state. Linked from each area in the plan (**Open full page**) and from **Your areas** on My ride. |
| `/courses/<course>/<lesson>/explore/` | `src/app/(tools)/courses/[course]/[lesson]/explore/page.jsx`, `src/components/cbt/` | A lesson's interactive part, for members who've started the course; it has its own stage (`explore.stage`, Alpha for now). Only CBT's lesson B.1 has one (`explore` in `courses-cbt.js`): a motorcycle with tappable controls, the clutch, five-question rounds, and progress by syllabus objective. Its content is `backend/internal/cbt/curriculum.json`; never import `bank.json` beside it, which has the answers |
| `/login/`, `/members/`, `/members/[slug]/`, `/account/` | `src/app/(members)/` | Members area on a dark page; `/members/` is **My ride**, the signed-in home: with a session cookie `/` redirects there (`src/proxy.js`), and `/?view=site` shows the public home page (link to it with `PublicHomeLink.jsx`). It's rendered per request, `noindex`, no analytics. `/login/` is the one sign-in page: an emailed sign-in link or Google (Neon Auth), then "check your email"; it signs up new members too. The old `/signup/`, `/verify-email/`, `/forgot-password/` and `/reset-password/` redirect to `/login/` (`next.config.mjs`). See §6.5. |
| `/auth/*` | `src/app/auth/[...path]/route.js` | Neon Auth's handler (sends links, Google callback, session, sign-out). No page. |
| `/privacy/`, `/terms/` | `src/app/(legal)/` | Placeholder legal pages, same dark styling. |

---

## 2. Design system

### 2.1 Rules

These hold today and are enforced where noted. Break one only with a change to this section.

1. **Raw values live only in `src/styles/tokens.css`.** No hex, `rgb()`/`rgba()`/`hsl()` or px font size anywhere else. Enforced by `npm run lint:css`.
2. **Orange means "act here".** `--signal` is only for primary-action fills, the current nav item and links. Never for headings, eyebrows, bullets, borders or decoration. Labels on orange are `--text-on-signal` (dark), never white. The one light strip uses `--signal-ink` for orange text.
   An illustration of a real thing may be orange (the motorcycle's tank in `src/components/cbt/Motorcycle.jsx`).
3. **One dark theme** (`color-scheme: dark`). Depth comes from surfaces (`--surface-0` → `--surface-1`) and a `--line` hairline, not shadows; the only shadow is `--shadow-overlay` (mobile menu, dialog). Print stays light.
4. **Hard edges.** Nothing rounder than 8px (`--radius-m`). No gradients except the hero and nav scrims. No uppercase except the Beta badge. Headings are sentence case, never orange.
5. **One focus ring.** Components never set `outline` colour or width. They may change `outline-offset`. The colour comes from `--focus-ring` (§2.8). Enforced by `e2e/focus.spec.js`.
6. **Text sizes are relative.** The root is a percentage and everything else is `rem`/`em`, so text follows the reader's browser setting. Enforced by `lint:css` and `e2e/typography.spec.js`.
7. **Motion is opt-out.** Anything that moves on its own respects `prefers-reduced-motion`, and anything that moves for more than 5s can be paused (WCAG 2.2.2).
8. **Every style has a layer.** Tokens, base, layout, components, pages or utilities; see §2.2.
9. **Every change passes `npm run test:e2e`.** A screenshot change is accepted only by re-recording baselines on purpose (§5.3).

### 2.2 CSS architecture

```
src/styles/
  order.css            @layer reset, tokens, base, layout, components, pages, utilities;
  tokens.css           all raw values (@layer tokens)
  base/base.css        root type and colour, headings, skip link, the focus ring, #app (@layer base)
  layout/              section.css, split.css (@layer layout)
  components/          one file per component (@layer components)
  pages/               home.css, test-plan.css, members.css: page frames, prose and the spacing
                       between components (@layer pages)
  utilities/           visually-hidden.css (@layer utilities)
  site.css             entry for (site) and (tools) layouts
  members.css          entry for (members) and (legal) layouts (no home or test-plan styles)
```

- Each root layout imports one entry: `src/app/(site|tools)/layout.jsx` import `@/styles/site.css`; `src/app/(members|legal)/layout.jsx` import `@/styles/members.css`.
- **Layer order beats specificity.** A rule in a later layer wins over any rule in an earlier one, however specific. So `pages` can position a component (`.module-choice { margin: 0 0 1.5rem }` on a `.choices`), and a page rule also wins over every property a component sets on elements it reaches: scope page rules so they don't reach into components (`.member-page h2:where(:not(.dialog *))` leaves the dialog's heading alone; `:where` keeps the specificity at zero so other page rules still apply).
- `order.css` is its own first import because Turbopack hoists `@import`. Without it the order statement lands at the end of the bundle.
- `!important` inverts layer precedence. There are three (`[hidden]` on the dark pages, `.visually-hidden`, the test plan's print rules); keep new code free of them.
- Native CSS nesting (`&`, nested `@media`) is used throughout. There are no CSS Modules. `reset` is empty.
- **Components don't set their own outer margins** (or `:empty` sizes a page might want differently). Spacing between a component and its neighbours belongs to the page, in `pages/`. A component that needs a different behaviour per page gets a modifier (`.status--reserve`).

### 2.3 Colour

The v2 theme (plan §4.2): six core colours and one derived, in `tokens.css`. Contrast ratios are computed.

| Core | Hex | Role |
|---|---|---|
| `--tarmac` | `#16181B` | Page background, text on orange |
| `--asphalt` | `#24272B` | Raised surfaces: panels, cards, tiles, footer, the Partner band |
| `--chalk` | `#F2F3F4` | Text, the focus ring, the one light strip (sponsors) |
| `--kerb` | `#A3A9B0` | Secondary text, input borders, decorative marks |
| `--signal` | `#FF6A13` | Primary-action fill, current nav item, links |
| `--lplate` | `#C8102E` | Dangerous-fault badge, destructive buttons. Fill only. |
| `--signal-ink` | `#B34700` | Orange text on the light strip only |
| `--explore` | `#00B0F8` | Things to explore in an interactive lesson: rings on the motorcycle, the biting point (7.3:1 on tarmac). Never a button or link |

**Role tokens.** Use these in components.

| Token | Value | Use | Contrast |
|---|---|---|---|
| `--surface-0`, `--surface-1`, `--surface-light` | tarmac, asphalt, chalk | Backgrounds | |
| `--text`, `--text-muted` | chalk, kerb | Text | 16.0:1 and 7.5:1 on tarmac; kerb 6.3:1 on asphalt |
| `--text-on-signal` | tarmac | Labels on orange | 6.2:1 |
| `--link`, `--link-hover` | signal, signal mixed 15% toward chalk | Text links (`.link`), quiet buttons | 6.2:1 on tarmac, 5.2:1 on asphalt |
| `--action`, `--action-hover`, `--action-pressed` | signal, ±15% toward chalk / tarmac | Primary buttons, nav CTA | |
| `--line` | kerb at 30% | Hairlines, card borders | |
| `--focus-ring` | chalk (tarmac on the light strip) | The focus ring (§2.8) | 16.0:1 |
| `--danger`, `--danger-hover` | lplate | Destructive buttons, danger badge | white 5.9:1 |
| `--danger-on-dark`, `--danger-border-on-dark`, `--success-on-dark` | `--coral-200`, `--coral-400b`, `--green-200` | Error and success text, invalid borders | about 10:1, 8:1, 12:1 on tarmac |
| `--scrim`, `--scrim-narrow`, `--scrim-top` | tarmac gradients | Hero (diagonal; vertical at ≤1024px), nav band over the hero | h1 ≥4.5:1, tested |

**Supporting palette** (`tokens.css`, after the roles): the few other raw colours. Brand stripes (`--instagram`, `--red-600`), the form error and success tints (coral, greens), `--white`, `--black`, and translucent white and black (`--white-a12` is white at 12%) for hover fills, overlays and the test-plan rows. Reach for a role first; add a role if a palette value starts to carry a meaning.

**Fonts**: `--font-body` (system stack), `--font-display` (Barlow Condensed, falling back to the body stack), `--font-mono` (code in member articles).

**Shape, size and motion**: `--radius-s` 4px (inputs, badges), `--radius-m` 8px (buttons, media, cards, panels, dialogs); `--target-m` 44px, `--target-l` 48px; `--dur-fast` 120ms, `--dur-base` 200ms, `--dur-slow` 320ms, all 0ms under reduced motion; `--ease-out`.

**Surfaces.**

| Surface | Background | Where |
|---|---|---|
| Page | `--surface-0` | every page, `.section` |
| Raised | `--surface-1` | `.section--raised` (Partner), panels, cards, tiles, footer |
| Light strip | `--surface-light` | `.section--light` (R1 sponsors): text tarmac, links `--signal-ink`, ring tarmac |
| Hero | video or photo under `--scrim` | `.hero` |

Third-party marks keep their brand colours only on the tile-link stripes (`--instagram`, `--red-600` for YouTube).

### 2.4 Typography

- **Faces**: `--font-display` is **Barlow Condensed 600** for h1 and h2 (h3 and label-sized headings use the body face; condensed type is cramped small). It's loaded by `next/font/google` in `src/lib/fonts.js`, applied as `--font-barlow` on `<html>` in all four root layouts: fetched from Google Fonts at build time (builds need network), served from this site (the members CSP `font-src 'self'` allows it), `font-display: swap`, latin subset 14.8 KB. next/font also writes a size-adjusted "Barlow Condensed Fallback" on local Arial, so the swap barely moves anything. `--font-body` is the system stack. Weights 400 and 600 only.
- **Root**: `font: 100%/var(--leading-body) var(--font-body)`; `body` is `--step-0`. Headings are 600, sentence case, no tracking, `--text`, `text-wrap: balance`.

Fluid scale (ratio ≈1.25, 360→1280px), `clamp(rem, rem + vw, rem)`:

| Step | Range | Use |
|---|---|---|
| `--step--1` | 0.83–0.9rem | captions, meta, labels, badges, footer meta |
| `--step-0` | 1–1.125rem | body |
| `--step-1` | 1.2–1.4rem | ledes, h3, tile and card titles, footer headings |
| `--step-2` | 1.44–1.75rem | gallery titles, member h2, dialog titles |
| `--step-3` | 1.73–2.25rem | h2 |
| `--step-4` | 2.07–3.1rem | page h1 (R1, test plan, members) |
| `--step-5` | 2.5–4.5rem | home hero h1 only |

Line heights: `--leading-body` 1.55, `--leading-ui` 1.3, `--leading-display` 1.1; ledes 1.45. Measure: `--measure` 65ch. Some UI text (nav links 0.95rem, buttons 1rem, form hints, test-plan rows) is still a fixed rem size rather than a step. That's allowed (it follows the reader's setting) but prefer a step for anything new.

### 2.5 Space, layout, shape

- **Content column**: every content section is a full-width `.section` band whose inline padding, `max(var(--gutter), (100% - var(--wrap)) / 2)`, keeps content to `--wrap` (72rem). Bands are separated by a `--line` top border (none on raised and light bands). The hero copy lines up on the same edge.
- **Section padding**: `--space-section` (3–6rem) above and below; `.section--spacious` 15% more. Space tokens `--space-3xs` … `--space-2xl` (0.25–4rem), `--gutter` 1–2rem.
- **Split layout**: `.split` is two equal columns with `column-gap: clamp(2rem, 5vw, 3rem)`. It stacks when its section is 860px wide or less (a container query, the same switch point as the old ≤900px-window rule). `--reverse` puts the second child first when side by side (Lessons); `--aside` is 1.15fr / 0.85fr (Partner).
- **Measure**: copy ≤`--measure` (65ch) or 38rem in splits, titles ≤40rem, stacked media ≤36rem. Dark tool pages use a centred `min(100%, 760px)` column.
- **Gutters**: `--gutter` for sections and the hero; the nav bar keeps `clamp(16px, 3vw, 28px)`.
- **Radii**: 8px or less everywhere (§2.1 rule 4).
- **Elevation**: surfaces, not shadows; `--shadow-overlay` on the mobile menu and the dialog only.
- **Z-index**: hero layers 0–3, nav 200, skip link 300.

### 2.6 Breakpoints

| Width | Effect |
|---|---|
| ≤600px | Tighter dark-page padding |
| ≥640px | Galleries show 2 items per view |
| ≤768px / ≥769px | Nav switches between menu button and inline links; bar 56px / 64px (`--nav-h`), logo 44px / 48px; hero social icons hidden on mobile |
| Section ≤860px (window ≤900px) | Split layouts stack (container query); the R1 caption centres (still a window query) |
| ≤1024px / ≥1025px | Footer two columns or three (type and section spacing are fluid, not stepped) |
| ≥1024px | Galleries show 4 per view |

### 2.7 Imagery and video

- **Home hero video**: 10s, 1280×720, no audio, three files from the first 10s of the 1080p source `.mov`. `<HeroVideo>` lists them as `<source>`s and the browser plays the first it supports:
  - `public/hero-background.av1.mp4`, 1.2 MB (`av01.0.05M.08`): Chrome, Edge, Firefox, Safari on newer Apple devices. `ffmpeg -i hero-background.mov -t 10.01 -an -map_metadata -1 -vf "scale=1280:720:flags=lanczos,format=yuv420p" -c:v libsvtav1 -preset 3 -b:v 950k -svtav1-params "rc=1:tune=0:enable-overlays=1" -g 300 -movflags +faststart hero-background.av1.mp4`
  - `public/hero-background.hevc.mp4`, 1.1 MB (`hvc1.1.6.L93.B0`): other Safari. Same input and filters, `-c:v libx265 -preset slow -b:v 950k -tag:v hvc1`, two passes (`-x265-params pass=1`, then `pass=2`).
  - `public/hero-background.mp4`, 2.5 MB H.264, the original encode: only for browsers that play neither.
  - The footage moves throughout, so H.264 needs ~2.5 MB to look right; at 1 MB it was visibly soft (VMAF 59.5 against the source, vs 75 for AV1 at 1.2 MB). Don't trade quality back down: the AV1 file is what the page budget counts. After re-encoding, run `e2e/hero.spec.js` and `npm run test:budget`.
  Poster `public/hero-poster.jpg` (77 KB). `preload="none"`. `src/components/HeroVideo.jsx` plays it only when motion is allowed and data saver is off, pauses it off-screen, and renders the pause button (§3). The 54 MB source `.mov` is kept outside the repo.
- **R1 cover**: `src/assets/r1-cover.jpg` (1522×702, 426 KB master) through `next/image`, which serves AVIF (WebP for older browsers) at the width the layout needs. `next.config.mjs` sets `images.formats` and the `qualities: [75]` allowlist Next 16 requires.
  - On `/r1-series/` it's the hero and the LCP: `<Image fill sizes="100vw" preload fetchPriority="high">`, so the `<head>` carries an `imagesrcset` preload. Measured: 15 KB at 375px, 22 KB at 768, 32 KB at 1024, 50 KB at 1440 (the 1920w file).
  - On home it's the teaser: `sizes="(max-width: 600px) 100vw, 576px"`, lazy.
  - `e2e/images.spec.js` fails if the original JPEG is ever requested, if a cover isn't AVIF or exceeds 120 KB, or if the R1 preload goes missing. Use `next/image` for any new photo.
- **Photo metadata**: phone photos carry EXIF, sometimes GPS. `node scripts/strip-exif.mjs <file.jpg>` removes it without re-encoding; run it on every photo before committing. `r1-cover.jpg` and `hero-poster.jpg` have been stripped.
- **Scrim**: as light as the headline allows. `.hero__scrim` is `--scrim`, a tarmac gradient from the bottom-left corner (80%, behind the copy) to clear at the top right, so the subject keeps its light. At ≤1024px it's `--scrim-narrow`, straight up: 70% at the bottom, 65% up to just above the headline (68%), clear by 90%, because there the headline spans the width and sits higher. `e2e/hero.spec.js` holds the h1 at ≥4.5:1 over ten sampled video frames and the R1 photo at all four widths (worst frames, December 2026: 4.75 desktop, 5.0 phone); change the scrim or the video and that test says whether the headline still reads. Over the hero the nav bar adds `--scrim-top`.
- **Mobile crop**: `object-position` per hero at ≤768px. The video's rider is centred; the R1 photo uses `30% center` to keep Dan in the slice.
- **YouTube videos**: `<YouTubeEmbed>` facades (§3). The thumbnail loads lazily from `i.ytimg.com`; the `youtube-nocookie.com` player loads only when someone presses play.
- **Icons**: SVG sprite `public/icons.svg` with `youtube-icon`, `instagram-icon`, `subscribe-icon`, `email-icon`, used via `<Icon name="…">` (`src/components/Icon.jsx`). On orange fills icons are made dark with `filter: brightness(0)`; on dark backgrounds, white with `brightness(0) invert(1)`.
- **Logo**: `src/assets/logo.png` (nav only), through `next/image` with `sizes="48px"`: about 2 KB AVIF instead of the 95 KB, 400px master. Favicon `public/favicon-32.png`, home-screen icon `public/apple-touch-icon.png`, both set in `src/lib/page-metadata.js`. Manifest icons `public/icon-192.png` and `icon-512.png` (logo on tarmac, inside the maskable safe zone).
- **Share cards**: `public/og/home.jpg` (from the video poster) and `public/og/r1-series.jpg` (from the R1 cover), 1200×630. `node scripts/make-meta-images.mjs` rebuilds them and the manifest icons from their sources (sharp, which also drops EXIF).
- **Sponsor logos**: `src/assets/PassmastersMC.webp`, `rnc-logo.png`, `macna-logo.svg`, `chigee-logo.webp`, max 72px tall.

### 2.8 Focus and motion

- **Focus**: one rule in `base/base.css`, `:focus-visible { outline: 2px solid var(--focus-ring); outline-offset: 2px }`. `--focus-ring` is `--chalk` everywhere except the light strip (`.section--light`), where it is `--tarmac`. Components may only change the offset (3px on buttons and tiles, 4px on galleries and focused headings, inset on stepper inputs). Two wrappers draw the ring themselves because the focused element can't: `.struggle__option:has(input:focus-visible)` (the Pass Plan's segmented radios are invisible) and the members content card's stretched link (`::after`). `main:focus` has no ring.
- **Reduced motion** turns off smooth scrolling and the nav transition, and keeps the hero video on its poster until the visitor presses play.
- **Transitions**: 0.15–0.2s `ease` on hover and focus.

---

## 3. Components

Every style is in a component, layout, page or base file (§2.2). The entries below list each component with its file under `src/styles/`.

**Section** (`src/styles/layout/section.css`, `.section`)
- One band of page content: `<section class="section" aria-labelledby="x-heading"><h2 id="x-heading" class="section__title">…</h2>…</section>`. Full width, content kept to `--wrap` by its padding, `--surface-0`, `--line` on top.
- Variants: `--spacious` (Lessons, Partner), `--raised` (`--surface-1`: Partner), `--light` (the chalk sponsor strip on R1, which switches `--text`, `--link` and `--focus-ring` to dark values).
- Each section is a size container named `section`, measured inside its padding; layouts inside it respond to the content width.

**Split** (`src/styles/layout/split.css`, `.split`)
- Two columns: `.split__text` (max 38rem) and `.split__media` (max 36rem and centred when stacked). Variants `--reverse` and `--aside`. Stacks at a section width of 860px or less. The order in the markup is the reading order at every width.

**Skip link** (`src/components/SiteNav.jsx`, `.skip-link`)
- First focusable element on every page; hidden until focused; jumps to `<main id="main" tabIndex={-1}>`, which every page must have.

**Site nav** (`src/components/SiteNav.jsx`, `src/hooks/useSiteNav.js`, `src/styles/components/nav.css`, `.site-nav`)
- Fixed header: logo (to My ride when signed in, else the home page), menu button (≤768px), links **My ride** (signed in only, first), Mission, Lessons, **Projects** (a group: Project R1), Pass Plan, **Sign in** (signed out only), and **Book a lesson** as the one orange button (`.site-nav__link--cta`, 8px corners; it opens `BOOK_LESSON_URL`, the Pass Masters course page, in a new tab, with a visually hidden "(opens in new tab)"). The current page has `aria-current="page"`.
- Projects (`src/components/NavGroup.jsx`, `.site-nav__group`): a disclosure button styled like the links, with a chevron that flips when open; not an ARIA menu. On wide screens its links drop down in a `--surface-0` panel like the account menu's; in the phone menu sheet they open in place, indented. Escape (focus back to the button, and on phones the menu sheet stays open), a click outside or tabbing away closes it, and so does closing the menu sheet. When the current page is inside the group, the button takes the current-link colour. To add a project, add a link to its `links` in `SiteNav.jsx`.
- Wording: the site says **log in** / **log out** everywhere (nav, forms, buttons, notices); "sign up" stays for creating an account.
- Account badge (`src/components/AccountMenu.jsx`, `.account-menu`), signed in only: a 36px disc with a person glyph in a 44px button at the right-hand end of the bar, on every width (on phones it sits after the menu button, outside the drop-down). It's a disclosure button, not an ARIA menu: it opens a `--surface-0` panel with the member's name and email (member pages only; static pages don't know them), **My ride**, **Account settings** and **Sign out**. Escape (focus back to the badge), a click outside or tabbing away closes it, and opening it closes the mobile menu. On My ride and Account settings the disc gets a 2px `--signal` ring, the badge's version of the current nav item. "Sign in" and the badge are both in the markup on static pages; `<header data-auth>`, set from the `deb_signed_in` hint before first paint, shows one. The same script copies the state to `<html data-auth>` (static root layouts carry `suppressHydrationWarning` for it), so page content can switch too: mark each variant `data-show-when="in"` or `"out"` (`utilities/auth.css`). The home page uses it for the hero's second button (Watch free lessons / My ride) and the Members section (sign-up pitch / Go to My ride).
- Height: `--nav-h`, 56px (64px from 769px), plus the notch inset. `--site-nav-offset` is that total; content that starts under the bar pads by it, and `html { scroll-padding-top }` is it plus 1rem, so in-page links land with the heading clear of the bar.
- Variants: over a hero, transparent with the `--scrim-top` band; `--on-light` (a solid `--surface-0` bar; the class name is from the old white bar) once the hero has scrolled away and the nav isn't over the footer; `--solid-dark` (the same solid bar) on pages without a hero (`theme="dark"`). The mobile menu sheet is `--surface-0` with `--shadow-overlay`.
- The switch uses one IntersectionObserver watching a 1px line along the bar's bottom edge for the hero and the footer. No scroll listeners; the line is re-measured when the bar or the window resizes.
- Menu: button labelled "Menu" with `aria-expanded`/`aria-controls`. Closes on link click, outside click, Escape (focus returns to the button) and on widening past 768px.
- "Sign in" vs the account badge comes from the `deb_signed_in` hint cookie, applied before first paint by an inline script. `src/proxy.js` keeps the hint in step with the HTTP-only Neon Auth session cookie on every page response.
- "Sign in" goes to `/login/`: enter an email and get a sign-in link, or continue with Google (Neon Auth, mounted at `/auth/`). The link or Google returns to `?next=` (same-site member pages only, otherwise `/members/`). There are no passwords; a new email address becomes a member on first sign-in (or only with an invite when `SIGNUP_MODE=invite`).

**Hero** (`src/styles/components/hero.css`, `<section id="center" class="hero">`)
- `.hero__bg` (`aria-hidden`) holds `.hero__media` (the video or image) and `.hero__scrim`. Then `.hero__content` (`h1.hero__title`, `.hero__lede`), `.hero__actions` (buttons), and `.hero__social` (`src/components/HeroSocial.jsx`: 40px chips on 45% black, bottom-right next to the video toggle, hidden ≤768px).
- Copy sits bottom-left on the content edge. The home h1 is `--step-5`; under it a short thin rule (`.hero__title::after`: 4rem, 2px solid chalk). Band height `min(86svh, 780px)`.
- Variant `--photo` (Project R1): a shorter band (`min(70svh, 620px)`) and a `--step-4` h1.
- Pages with a hero must keep `id="center"`: `useSiteNav` and `HeroVideo` find the hero by it.

**Hero video toggle** (`src/components/HeroVideo.jsx`, `.hero__video-toggle`)
- 40px (38px on mobile) button, bottom-right corner, outside the `aria-hidden` layer. Name "Pause background video"; `aria-pressed="true"` when paused. The visitor's choice overrides the reduced-motion default either way; scrolling away pauses without changing the button.

**Button** (`src/styles/components/button.css`, `.button`)
- The one implementation for actions, on `<a>` or `<button>`: `<a class="button button--primary" href="…">Book a lesson</a>`. An optional leading icon takes `.button__icon` (22px).
- Base: 600 weight, 1rem, `.7rem 1.4rem` padding, `--radius-m`, 2px border, at least `--target-l` (48px) tall.
- Variants:
  - `--primary`: `--action` fill, `--text-on-signal` label (6.2:1); icon turned dark. One per view where possible.
  - `--secondary`: a 2px chalk outline, transparent fill (white 10% on hover).
  - `--quiet`: looks like a link, for minor actions (`--link`, underlined, 44px tall).
  - `--danger`: destructive actions. `--done`: the "Completed" state of the members' mark-complete toggle.
- States: hover; pressed (`:active`, primary only); focus ring offset 3px (2px on quiet); `:disabled` or `aria-disabled="true"` at 65% opacity; `aria-busy="true"` shows a progress cursor. Members forms set `aria-disabled` while a request is pending, not `disabled`, so focus stays on the button.
- `:visited` keeps the label colour on links.
- The button never sets its own margin or width: the parent does (e.g. `.member-form__actions > .button` goes full width on phones).
- Still separate: the nav's "Book a lesson" button (`.site-nav__link--cta`, a smaller 8px button styled in `nav.css`) and the gallery's "Watch more on YouTube" tile (`.gallery__more`, styled in `gallery.css`). The test plan's "What do S and D mean?" toggle (`.severity-help`) keeps its own rules, because legacy hides it on wide screens and a component class would override that.

**Link** (`src/styles/components/link.css`, `.link`; render with `src/components/TextLink.jsx`)
- Text links in copy or on their own line: `<TextLink href={termsUrl}>terms</TextLink>`. Navigation, footer and card links are separate components.
- Colour comes from `--link` / `--link-hover`: `--signal` (6.2:1 on tarmac), `--signal-ink` on the light strip. `:visited` keeps the same colour. 600 weight, underlined (`0.15em` offset).
- Variant `standalone` (`.link--standalone`): a link on its own line, 0.95rem, underlined only on hover.
- `external`: opens a new tab with `rel="noopener noreferrer"`, and appends a visually hidden "(opens in new tab)" so screen reader users know. Use it instead of writing `target="_blank"` by hand.
- Focus: the global ring with a `--radius-s` corner. Print: links take the text colour.
- Footer links: `.site-footer__partner-link` (link orange, no chevron), `.site-footer__collab-link` (outlined, 8px), social and contact links with icons; all ≥44px tall.

**Media** (`src/styles/components/media.css`, `.media`) and **YouTube embed** (`src/components/YouTubeEmbed.jsx`)
- One 16:9 frame (`aspect-ratio`, no minimum heights) for videos and images: `--radius-m` (8px), no shadow. Children take `.media__frame`. The frame doesn't clip (`overflow` is left visible), so focus rings drawn outside its children stay visible.
- `<YouTubeEmbed id title />`: a facade. It renders a link to the video's YouTube page showing the `i.ytimg.com` thumbnail and a play button, labelled "Play video: {title}". It works without JavaScript. A plain click (or Enter) swaps in the `youtube-nocookie.com` player with `autoplay=1` and moves focus into it; modified clicks open YouTube as usual. Nothing loads from YouTube's player domains until then. A thumbnail that fails to load is dropped, leaving the dark frame and play button.
- Play button: a 64px dark square (8px corners) with a white triangle; `--action` with a `--text-on-signal` triangle on hover and focus.
- `.media--link`: an image that links (the Project R1 teaser on the home page), slightly brighter on hover.

**Gallery** (`src/styles/components/gallery.css`, `.gallery` > `.gallery__track` > `.gallery__item`)
- `<section class="gallery">` with an `h3.gallery__title`; the track scrolls sideways with `scroll-snap`, `tabindex="0"`, `role="list"` and an `aria-label` that says it scrolls.
- A size container: items per view follow the gallery's own width. Under 560px one item (min(320px, 85%)) with the next peeking in; 2 from 560px, 3 from 760px, 4 from 960px. No viewport media queries.
- `.gallery__more`: the "Watch more on YouTube" tile, `--surface-1` with a hairline, the same 16:9 size as the videos.

**Tile** (`src/styles/components/tile.css`, `.tile`)
- A small bordered card beside body copy: `--surface-1`, `--line` border, 8px. `--inset` uses `--surface-0`, for a tile on a raised band (Partner "Get in touch").
- Parts: `.tile__title` (`--step-1`), `.tile__lede`, `.tile__facts` (a `<dl>`: `<div><dt class="tile__label">Format</dt><dd>…</dd></div>`, the R1 fact card), `.tile__links` (a list of tile links).
- **Tile link** (`.tile-link`): an action row with a 3px coloured stripe on the left, `--instagram`, `--youtube` or `--email`; the stripe keeps its colour on hover. Icon `.tile-link__icon` (22px).

**Logo strip** (`src/styles/components/logo-strip.css`, `ul.logo-strip`)
- A centred, wrapping row of linked logos (R1 sponsors from `SPONSORS`). Each `.logo-strip__logo` keeps its proportions inside 280px (42vw on small screens) × 72px; the link gets a faint background on hover.

**Field** (`src/styles/components/field.css`; React: `members/TextField.jsx`)
- `.field` stacks `.field__label` (a `<span>` inside it is a muted aside like "(optional)"), an optional `.field__hint`, the control, and `.field__error`. The control is `.input`: 48px tall, 16px text (no iOS zoom), 4px corners, `--surface-0` fill, `--kerb` border (chalk on focus); `textarea.input` for notes (90px, resizable); `.field--code` for one-time codes.
- **Invalid**: `aria-invalid="true"` on the control, the error linked with `aria-describedby`. The border turns `--danger-border-on-dark` and the message is `--danger-on-dark`, bold. Forms focus the first invalid field and put "Please fix the highlighted fields." in the status line.

**Status** (`src/styles/components/status.css`; React: `members/FormStatus.jsx`)
- The one polite live region per form: `<p class="status" role="status" aria-live="polite">`. Always in the page, so changes are announced; no space while empty, unless `--reserve` (test plan: the buttons below don't move when a message appears). `--error` coral, `--success` green, both bold.

**Badge** (`src/styles/components/badge.css`)
- A short status label (4px corners) on dark surfaces: `<span class="badge badge--danger">Dangerous</span>`. Colours: default faint white, `--serious` (`--signal-ink`, white 5.5:1), `--danger` (`--lplate`, white 5.9:1), `--muted` (locked), `--success` (done), `--struggling` (chalk fill, tarmac text 16.0:1; the Pass Plan's "Struggling" level, deliberately not red or orange because these aren't faults), `--beta` (signal, uppercase: the site's only uppercase label). `--small` is the 0.75rem size used inline (Beta tag, content-card states). Prints as a black outline.

**Choices** (`src/styles/components/choices.css`): a fieldset of radio chips (8px), `.choices` > `.choices__legend` + `label.choice` (test plan: Module 1 / Module 2). The checked chip gets a chalk border and a faint fill (selection isn't an action, so no orange).

**Stepper** (`src/styles/components/stepper.css`): − [n] + for riding faults; 40px buttons and a 2.75rem input sharing one border, focus rings drawn inside.

**Page-specific styles** (`src/styles/pages/`)
- `test-plan.css`: `.feedback-panel`, `.report-checklist` and `.report-row`, the first-test path (`.path-start`/`.path-card`, `.path-bar`, `.struggle-row`/`.struggle`, `.plan-item--struggling`), `.skill-results` and `.plan-item`, the print view (`src/components/TestPlanner.jsx`).
- `members.css`: `.member-page`, `.member-hero`, `.member-form` spacing, the catalogue grid, `.member-article__body` and `.legal-body` prose; React in `src/components/members/`.
- `home.css`: copy blocks and spacing on home and Project R1 (`.mission__body`, `.partner__*`, `#lessons` bullets).

**Panel** (`src/styles/components/panel.css`): the `--surface-1` card holding a form (sign-in box, each `/account/` section), 8px; `--danger` adds an `--lplate` border; `.panel__lede` under the heading.

**Content card** (`src/styles/components/content-card.css`; React: `members/ContentCard.jsx`): one catalogue item. `__meta` (kind + badges), `__title` whose link stretches over the card with the focus ring on its `::after`, `__summary`; `--locked` has a dashed outline and a `__note` instead of a link (not faded: that took the grey text under 4.5:1).

**Dialog** (`src/styles/components/dialog.css`; React: `members/Dialog.jsx`): native modal `<dialog class="dialog">` (showModal gives the focus trap, Escape and the inert page), 480px max, 8px corners, `--surface-1` with `--shadow-overlay`, a 70% black backdrop.

**Consent banner** (`src/components/ConsentBanner.jsx`, `consent.css`): fixed bottom-left panel (full width on phones, max 34rem), `--surface-1` with `--shadow-overlay`, z-index 250 (above the nav, below the skip link). A labelled region, not a modal: the page stays usable. Body-face title, muted text, two equal `.button--secondary` buttons. Fixed position, so appearing doesn't shift the layout. See §6.4.

**Notice and placeholder** (`src/styles/components/notice.css`): `.notice` is a `--surface-1` callout with a 3px kerb stripe (legal pages). `.placeholder` is a dashed box for something not there yet (an empty catalogue); `--media` is the darker frame for a lesson's video "coming soon" (`role="note"`).

**Partner section** (`src/components/PartnerSection.jsx`, `#partner.partner`): main copy plus a "Get in touch" aside (Instagram, YouTube, and email when `PARTNER_EMAIL` is set).

**Footer** (`src/components/SiteFooter.jsx`, `src/styles/components/footer.css`, `.site-footer`): black; Partners, Social and (with `PARTNER_EMAIL`) Contact; `.site-footer__meta` with the © line and a Home link on sub-pages. The footer is a size container: one column under 640px, Partners | Social with Contact across both below up to 1024px, then three columns (Contact 1.35fr so an email stays on one line). Blocks are separated by hairlines, above when stacked and between when side by side. Loaded on every page, from both `site.css` and `members.css`.

**Decorative**: `.ticks` (home) draws small triangle markers.

---

## 4. Content style guide

- **Voice**: first person from Dan on marketing pages ("I'm Dan…"): warm, practical, about real confidence and safety beyond the test. Tools and member pages use plain second person ("Copy the faults from your report").
- **Sentence case** for every heading, button and label: "Book a lesson", "My mission", "Partner with Drive Equals Balance". Proper nouns keep their capitals ("Show Me Tell Me", "Project R1").
- **British English**: licence, manoeuvres, practise (verb), judgement, levelling. UK licence terms as the DVSA writes them: CBT, A1, A2, DAS, Mod 1, Mod 2, Category A.
- **Links and buttons say what happens**: verb first and specific ("Watch all videos on YouTube", "Book a lesson"). Never "here" or "click here". An action keeps its name through a flow.
- **Errors and empty states** say what happened and what to do next, without apologising.
- **Typography in copy**: curly apostrophes, em dashes in video titles ("Drive Equals Balance — Mod 1").
- **Facts stay true and in one place**: Project R1 is seven episodes, free on YouTube. When a fact changes, update the R1 fact card, the R1 `metadata.description` and the home teaser together (`src/app/(site)/r1-series/page.jsx`, `src/app/(site)/page.jsx`).

---

## 5. Accessibility and performance contract

### 5.1 Targets

- **WCAG 2.2 AA** on every page. Text contrast ≥4.5:1 (≥3:1 for large text), focus ring and controls ≥3:1, targets ≥24px, one `h1`, a `<main id="main">`, a working skip link.
- **Motion**: §2.1 rule 5.
- **Media budget**: hero video ≤1.25 MB (the AV1 file) with a poster; no YouTube player before someone presses play (`<YouTubeEmbed>`, checked by `interactions.spec.js`); photos through `next/image` (AVIF/WebP with `srcset`, §2.7).
- **Third-party scripts** load `async`, only on `(site)` pages, and only after consent (§6.4).
- **Performance budget** (`e2e/budget.spec.js`, `npm run test:budget`, and in CI on every push to main and every pull request via `.github/workflows/budget.yml`), at phone size on home, R1, the test plan and sign-in:
  - Weight, this site's bytes with motion allowed (so the home hero video counts): ≤1.5 MB per page, of which scripts ≤200 KB, CSS ≤30 KB, fonts ≤25 KB, images ≤400 KB, video ≤1.25 MB.
  - Timing on Lighthouse's mobile throttling (150 ms RTT, 1.6 Mbps, CPU 4×): LCP ≤2.5 s, CLS ≤0.05, INP ≤200 ms (opening the menu; on the test plan, also the stepper, a checkbox and Build).
  - December 2026: home 1,486 KB (1,209 KB of it the AV1 video, so ~50 KB of headroom), LCP 1.8 s; R1 238 KB, LCP 0.6 s; test plan 194 KB; sign-in 192 KB. CLS 0 everywhere; INP ≤112 ms. Scripts are ~150 KB on every page, the biggest share.
  - Raising a limit needs a reason in the commit message.

### 5.2 Checks

| Command | What it checks |
|---|---|
| `npm run test:e2e` | Builds the app and serves it on :3100, with `API_ORIGIN` pointed at `e2e/mock-api.mjs` on :3199 (never the local Go API). Without a session cookie the mock says signed out; `signIn(page)` sets its fixture cookie for a verified member with a fixed catalogue. Runs on 8 signed-out pages plus 5 signed-in member pages (`memberPages` in `e2e/pages.js`: catalogue, article, locked item, account, delete dialog) × 375/768/1024/1440px: |
| | `smoke.spec.js`: 200, one `h1`, `main#main`, skip link moves focus, no page errors |
| | `visual.spec.js` and `members-visual.spec.js`: full-page screenshots, ≤10 differing pixels at a 0.02 per-pixel colour tolerance, tight enough to catch a colour change such as `--signal-ink` to `--signal` (third-party requests blocked, YouTube thumbnails replaced by a local stand-in and loaded before the shot, reduced motion on) |
| | `a11y.spec.js`: axe WCAG 2.2 A/AA, signed out and signed in; serious or critical violations fail unless listed in `e2e/axe-baseline.json` (empty today) |
| | `focus.spec.js`: tabs through every element, signed out and signed in; the ring is drawn and ≥3:1 against what's painted behind it |
| | `interactions.spec.js`: hero video toggle; mobile menu Escape and breakpoint behaviour; YouTube facades (no player before a click, click and Enter load it with focus, failed thumbnails); the nav's light/dark switch and in-page links; the Projects group (opens, current page, Escape, click outside); "Sign in" vs the account badge (signed out, signed in, the static-page hint before hydration), the badge's menu and Escape, and Sign out; an invalid sign-in field |
| | `budget.spec.js` (mobile only): page weight by type, LCP, CLS and INP within the §5.1 budget |
| | `consent.spec.js`: no request to Google or Contentsquare before a choice, after "No thanks", or once consent is a year old; "Allow" loads both, then and on later pages; Cookie settings reopens with focus, and withdrawing clears `_ga` and reloads without them; no banner or Cookie settings on pages without analytics; axe on the banner |
| | `images.spec.js`: the R1 cover is served as AVIF ≤120 KB through `/_next/image` on home and R1 (never the original JPEG), and R1 preloads it at high priority |
| | `hero.spec.js`: the h1 is ≥4.5:1 (chalk against the 99th-percentile brightest pixel behind it, copy hidden) over ten frames of the home video and over the R1 photo |
| | `typography.spec.js`: the display font swaps in with CLS <0.05 (font held back 1.5s) on home, R1, test plan, sign-in and privacy; when the browser default goes from 16px to 20px the root grows 1.25× and body copy and headings at least 1.1× (the fluid scale's `vw` part follows the window) |
| | `cbt-controls.spec.js`: the CBT controls lesson: every control by touch and keyboard, the clutch, misses coming back with more help, progress after a refresh, axe on every step, and iPad sizes with touch (emulated in Chromium, not a real iPad) |
| `npm run lint:css` | No raw colours or px font sizes outside `tokens.css` |
| `npm run check:members` | No Next API routes or Server Actions, no analytics in member or legal code |
| `npm run test:api` | `go vet` and `go test -race` for the backend |

### 5.3 Updating screenshot baselines

Baselines are in `e2e/__screenshots__/` and are recorded on macOS (`-darwin.png`); they only gate runs on a Mac. After an intended visual change: `npm run test:e2e:update`, look at every changed image in the diff, then commit them with the change. Never update baselines to make an unexplained failure pass.

---

## 6. Architecture

### 6.1 Build and run

- Next.js 16.5 (App Router, Turbopack), React 19, plain JavaScript/JSX. `jsconfig.json` maps `@/*` to `src/*`. Go API in `backend/` (see `backend/README.md`).

| Script | Runs |
|---|---|
| `npm run dev` | `next dev` (:3000) and the Go API (:8080) together |
| `npm run dev:web` / `dev:api` / `dev:api:stub` | One half; the stub serves fixtures on :8090 |
| `npm run build` / `npm start` | `next build` / `next start` |
| `npm run build:api`, `seed:api`, `test:api` | Go build, seed, tests |
| `npm run test:e2e`, `test:e2e:update`, `test:budget`, `lint:css`, `check:members` | §5.1, §5.2 |

- `next.config.mjs`: `trailingSlash: true` with `skipTrailingSlashRedirect` so `/api/*` reaches Go untouched (`src/proxy.js` adds the page redirect back); a `beforeFiles` rewrite serves `/r1-series.html`; an `afterFiles` rewrite proxies `/api/:path*` to `API_ORIGIN` (default `http://localhost:8080`); `basePath` from `NEXT_PUBLIC_BASE_PATH` (set it for both build and start).
- `src/lib/site-urls.js` derives `assetBase`, `homeUrl`, `r1SeriesPageUrl`, `passPlanUrl` and the member URLs from the base path. Hand-written `<a href>` and `public/` paths always come from there.
- Images imported from `src/assets/` are hashed; components use plain `<img src={asset.src}>`. Use lower-case file extensions (Turbopack ignores `.JPG`).
- Hosting is Vercel (members spec §2); the Go server needs its own host.

### 6.2 Routes and layouts

```
src/app/
  (site)/layout.jsx            analytics in <head>; imports styles/site.css
  (site)/page.jsx              /
  (site)/r1-series/page.jsx    /r1-series/ (served as /r1-series.html)
  (tools)/layout.jsx           <body data-nav-theme="dark">, no analytics; styles/site.css
  (tools)/pass-plan/page.jsx   /pass-plan/
  (members)/layout.jsx         dark, noindex, per-request, nonce CSP; styles/members.css
  (legal)/layout.jsx           dark, static; styles/members.css
```

- Each group has its own root layout, so moving between groups is a full page load (the nav uses plain `<a>`).
- Every layout wraps the page in `<div id="app">`; `base/base.css` makes it the full-height flex column.
- Metadata (`src/lib/page-metadata.js`):
  - Every root layout exports `metadata = sharedMetadata` and `viewport = sharedViewport`: `metadataBase` (`NEXT_PUBLIC_SITE_ORIGIN`, default `https://www.driveequalsbalance.com`, plus any base path), icons, a site-wide share card, `theme-color` #16181b and `color-scheme: dark`.
  - Public pages export `metadata = pageMetadata({ title, description, path, image? })`, which writes the canonical URL, Open Graph and Twitter tags in one go so they can't drift apart. R1's canonical is the historic `/r1-series.html`.
  - Member pages export just a `title` (they're `noindex` and have no canonical).
  - `src/app/manifest.js` serves `/manifest.webmanifest`, linked from every page.
  - JSON-LD: `<JsonLd data>` (`src/components/JsonLd.jsx`) with data from `src/lib/structured-data.js`: Organization, Person (Dan) and WebSite on home, CreativeWorkSeries on R1. State only what the page says. Add a VideoObject when an R1 episode is embedded (Google needs its upload date).
  - `e2e/meta.spec.js` checks all of this.

### 6.3 Components and data

| File | Kind | Role |
|---|---|---|
| `src/components/SiteNav.jsx` + `src/hooks/useSiteNav.js` | client | Nav, skip link, menu behaviour, light/dark switch (§3) |
| `src/components/HeroVideo.jsx` | client | Hero video and its toggle |
| `src/components/HeroSocial.jsx`, `PartnerSection.jsx`, `SiteFooter.jsx`, `Icon.jsx` | server | Shared sections |
| `src/components/TestPlanner.jsx` | client | Test-plan tool; state in `localStorage['deb.testFeedback.v1']` |
| `src/components/members/*` | mixed | Member forms, dialogs, cards |
| `src/lib/site-constants.js` | data | `PARTNER_EMAIL` (blank hides the email CTA and contact column) |
| `src/lib/site-links.js` | data | Every channel URL (`YOUTUBE_URL`, `INSTAGRAM_URL`, `DRIVING_SCHOOL_TV_URL` …) and `SOCIAL_LINKS` (hero icons and footer). Strings only: the test-plan tool imports it. |
| `src/lib/sponsors.js` | data | `SPONSORS`: the R1 logo row and the footer Partners list |
| `src/lib/test-feedback-data.js` | data | Report items, pass rules, videos, helpers |

Content data lives at the top of each page: `lessonGalleryVideos`, `testRouteGalleryVideos`, `MOD2_TEST_ROUTES_PLAYLIST` (`(site)/page.jsx`); `r1SeriesYoutubeVideoId` (`(site)/r1-series/page.jsx`). Links and sponsors are shared, so they live in `src/lib/` (above): never type a channel URL into a page.

### 6.4 Third-party scripts and embeds

- Google Analytics (`G-BYXXKSFK7M`) and Contentsquare load only after the visitor allows them (PECR). `src/lib/consent.js` holds the IDs and the logic; `<ConsentBanner>` sits in `(site)/layout.jsx` only, so the test plan, member and legal pages never load analytics.
  - The choice is stored in localStorage (`deb-consent`, `{ analytics, at }`) and asked again after 12 months. Nothing is set or loaded before the choice.
  - "Allow" and "No thanks" are the same style and size: declining must be as easy as allowing.
  - The footer's "Cookie settings" (`<SiteFooter analytics>`, on home and R1) reopens the banner and moves focus to it. Withdrawing after allowing deletes the `_ga*`, `_gid`, `_gat*` and `_cs_*` cookies and reloads, since loaded scripts can't be unloaded.
  - To add another tracker: load it from `loadAnalytics()`, add its cookie prefix to `clearAnalyticsCookies()`, name it in the banner text and the privacy page, and add its host to `ANALYTICS` in `e2e/consent.spec.js`.
  - Tests: `openPage()` pre-declines so the banner stays out of screenshots; pass `{ consent: 'ask' }` to see it.
- YouTube embeds from `youtube-nocookie.com`, lazy.

### 6.5 Go backend and members area

- Go owns all of `/api/*`; Next has no API routes or Server Actions (enforced by `check:members`). Contract: `docs/specs/members-api.md`.
- Sign-in is Neon Auth (managed Better Auth), magic link and Google: Next mounts its handler at `/auth/` (`src/app/auth/[...path]/route.js`, `src/lib/auth/`) and keeps the session in HTTP-only cookies; Go trusts only a Neon JWT in `Authorization: Bearer` and sends the branded sign-in email from Neon's `send.magic_link` webhook (`POST /api/webhooks/neon`). Setup and per-environment config: `docs/neon-auth-setup.md`.
- The route table is `backend/internal/api/routes.go`; deny-by-default middleware in `router.go`; public allowlist in `public_routes.go`.
- Member pages call Go from the server via `src/app/(members)/_lib/server-api.js` and from the browser via `src/lib/api.js`. `src/proxy.js` redirects signed-out visitors from `/members/` and `/account/` and sets a nonce CSP (so member pages can't use inline styles).

---

## 7. Conventions and how to add things

- **CSS naming**: BEM-ish blocks (`site-nav`, `site-footer`, `mission`, `featured`, `lessons`, `gallery`, `partner`, `r1-series`, `feedback-*`, `member-*`), `__` elements, `--` modifiers. Layout comes from `.section` and `.split`; content classes such as `.mission__body` style what's inside.
- **IDs**: short lowercase section anchors (`#mission`, `#lessons`); sections use `aria-labelledby="<id>-heading"`.
- **Components**: one PascalCase `.jsx` per component in `src/components/`; hooks in `src/hooks/`; data in `src/lib/`. `'use client'` only for state, effects or handlers.
- **External links**: in copy, `<TextLink external>`. Elsewhere (buttons, footer, icons), `target="_blank" rel="noopener noreferrer"`.
- **No `dangerouslySetInnerHTML`** except fixed strings (gtag, the nav hint script) and Go-sanitised article HTML (`SanitizedHtml`).

**A new page**
1. Add `page.jsx` under the right group: `(site)` (analytics), `(tools)` (dark, none), `(members)` or `(legal)`. Export `metadata`: `pageMetadata({ title, description, path })` for a public page (add a share card in `public/og/` if it has its own photo), just `{ title }` for a member page. Add it to `publicPages` or `otherPages` in `e2e/meta.spec.js`.
2. Render `<SiteNav currentPage="…" />` (add `theme="dark"` without a hero), a `<main id="main" tabIndex={-1}>` holding the content (a hero inside it must be `id="center"`), then `<SiteFooter currentPage="…" />`.
3. Add its URL to `src/lib/site-urls.js` and, if it's in the nav, an `<li>` in `SiteNav.jsx`.
4. Add it to `e2e/pages.js` and record baselines (§5.3).

**A style change**
- New or changed colour: add a token in `tokens.css` (a role if it has a job), then use `var(--…)`. Orange is for actions and links only (§2.1 rule 2); orange text on the light strip is `--signal-ink`.
- New component styles: a new file in `src/styles/components/` imported into `@layer components` from the entries that need it. Page-only styles go in that page's file in `src/styles/pages/`.

**A lesson or test-route video**: append `{ id, title }` to `lessonGalleryVideos` or `testRouteGalleryVideos`.

**A Project R1 episode or trailer**: set `r1SeriesYoutubeVideoId`; "Where to watch" then shows the embed. Keep the facts in step (§4).

**A sponsor**: logo in `src/assets/` (lower-case extension), then one `{ href, name, logo, width, height }` entry in `SPONSORS` (`src/lib/sponsors.js`). Add `alt` only if the logo needs different wording from `name`. It appears in the R1 logo row and the footer.

**A report item**: add it to `reportItems.mod1` or `.mod2` in `src/lib/test-feedback-data.js`.

**An icon**: add a `<symbol id="…-icon">` to `public/icons.svg`; render `<Icon name="…-icon" />`.

**An API endpoint**: add a method to `api.Endpoints` and a row to `api.Routes` in `backend/internal/api/routes.go` (see `backend/README.md`, "Adding a route"). Call it from the browser through `src/lib/api.js`.
