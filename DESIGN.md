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
| `/test-plan/` | `src/app/(tools)/test-plan/page.jsx`, `src/components/TestPlanner.jsx` | **Test feedback** tool (beta, `noindex`, no analytics) on a dark page. Pick Mod 1 or Mod 2, optionally add a photo of the DVSA report (previewed locally only), step riding faults and flag S/D per item, add a note, and get a practice plan sorted by severity with drills and a video per item. Saved in `localStorage`. |
| `/signup/`, `/login/`, `/verify-email/`, `/forgot-password/`, `/reset-password/`, `/members/`, `/members/[slug]/`, `/account/` | `src/app/(members)/` | Members area on a dark page, rendered per request, `noindex`, no analytics. See §6.5. |
| `/privacy/`, `/terms/` | `src/app/(legal)/` | Placeholder legal pages, same dark styling. |

---

## 2. Design system

### 2.1 Rules

These hold today and are enforced where noted. Break one only with a change to this section.

1. **Raw values live only in `src/styles/tokens.css`.** No hex, `rgb()`/`rgba()`/`hsl()` or px font size anywhere else. Enforced by `npm run lint:css`.
2. **Orange text is for dark surfaces; light surfaces use `--accent-ink`.** `--accent` (`#FF6600`) is 2.9:1 on white and fails. On orange fills, labels are `--on-accent` (dark), never white.
3. **One focus ring.** Components never set `outline` colour or width. They may change `outline-offset`. The colour comes from `--focus-ring` (§2.8). Enforced by `e2e/focus.spec.js`.
4. **Text sizes are relative.** The root is a percentage and everything else is `rem`/`em`, so text follows the reader's browser setting. Enforced by `lint:css` and `e2e/typography.spec.js`.
5. **Motion is opt-out.** Anything that moves on its own respects `prefers-reduced-motion`, and anything that moves for more than 5s can be paused (WCAG 2.2.2).
6. **New styles go in a new layer, not in legacy.** See §2.2.
7. **Every change passes `npm run test:e2e`.** A screenshot change is accepted only by re-recording baselines on purpose (§5.3).

### 2.2 CSS architecture

```
src/styles/
  order.css            @layer reset, tokens, base, legacy, layout, components, pages, utilities;
  tokens.css           all raw values (@layer tokens)
  legacy.css           the site stylesheet, unchanged in structure (@layer legacy)
  legacy-members.css   member and legal page styles (@layer legacy, after legacy.css)
  site.css             entry for (site) and (tools) layouts
  members.css          entry for (members) and (legal) layouts
```

- Each root layout imports one entry: `src/app/(site|tools)/layout.jsx` import `@/styles/site.css`; `src/app/(members|legal)/layout.jsx` import `@/styles/members.css`.
- **Layer order beats specificity.** A one-class rule in `components` overrides any legacy selector, however specific. That's how legacy gets retired: write the component in a new layer, switch the markup, delete its legacy rules.
- `order.css` is its own first import because Turbopack hoists `@import`. Without it the order statement lands at the end of the bundle and `legacy` becomes the lowest layer.
- `!important` inverts layer precedence. Legacy has 5 (`[hidden]`, `.visually-hidden`, print rules); keep new code free of them.
- Native CSS nesting (`&`, nested `@media`) is used throughout. There are no CSS Modules.
- `layout` holds page structure (`src/styles/layout/section.css`, `split.css`) and `components` the migrated components (`src/styles/components/*.css`), each imported with `layer(…)` from both entry files. `reset`, `base`, `pages` and `utilities` are still empty. When adding the first rule to one, check the screenshot suite: anything in `base` or `reset` loses to legacy.
- **The catch with layers:** a component rule beats legacy for every property it sets, including `display`. A legacy rule that hides or repositions an element stops working once that element gets a component class. Check legacy for rules on the element's other classes before migrating it.
- **So components don't set their own outer margins** (or `:empty` sizes a page might want differently). Spacing between a component and its neighbours belongs to the page: a positional rule such as `.module-choice { margin: 0 0 1.5rem }` stays in legacy (later `pages`) and would silently lose to a component `margin: 0`. A component that needs a different behaviour per page gets a modifier (`.status--reserve`).

### 2.3 Colour

**Role tokens** (`src/styles/tokens.css`, "Roles"). Use these in components.

| Token | Value | Use | Contrast |
|---|---|---|---|
| `--text` | `--gray-900` `#111827` | Default text on light surfaces | 17.7:1 on white |
| `--text-h` | `--white` | h1 (always on the hero) | on the darkened hero |
| `--bg` | `--white` | Page background | |
| `--accent` | `--orange` `#FF6600` | Fills (buttons, bullets, borders) and text **on dark** | 7.2:1 on `#000`; **2.9:1 on white: never as text there** |
| `--accent-hover` | `--orange-hover` `#E65C00` | Hover fill | |
| `--accent-ink` | `--orange-ink` `#B34700` | Orange text, links and labels **on light** | 5.5:1 on white, 5.3:1 on `--gray-50` |
| `--accent-ink-hover` | `--orange-ink-hover` `#8F3900` | Hover for the above | |
| `--on-accent` | `--ink` `#16181B` | Labels and icons on orange fills | 6.1:1 on `#FF6600` |
| `--focus-ring` | `--ink`, white on dark surfaces | The focus ring (§2.8) | 17.8:1 on white, 21:1 on black |
| `--accent-pressed` | accent mixed 15% toward ink | Pressed (`:active`) fill | |
| `--accent-on-dark`, `--accent-on-dark-hover` | `--orange-300`, `--orange-200b` | Orange text on dark pages (quiet buttons, member links) | 8.7:1 on `--night-900` |
| `--danger`, `--danger-hover` | `--red-750`, `--red-800` | Destructive buttons | white label 6.5:1 |
| `--success-bg`, `--success-text`, `--success-border` | greens | "Completed" state | 7.9:1 |
| `--danger-on-dark`, `--danger-border-on-dark`, `--success-on-dark` | `--coral-200`, `--coral-400b`, `--green-200` | Error and success text, invalid borders on the dark form pages | 10.7:1, 8.2:1, 12.2:1 on `--night-900` |
| `--link`, `--link-hover` | `--accent-ink` on light; `--accent-on-dark` on dark pages | Text links (`.link`). The dark switch is a `[data-nav-theme='dark']` rule at the end of `tokens.css`. | 5.5:1 / 8.7:1 |
| `--accent-bg`, `--accent-border` | orange at 10% / 50% | Footer collab-link hover | |
| `--border` | white at 14% | Hairlines on dark | |

**Palette** (`tokens.css`, "Palette" and "Translucent palette"). Every colour the site uses, named and unchanged from before tokens existed: Tailwind-style greys (`--gray-50` … `--gray-950`), near-blacks (`--night-850` … `--night-990`), `--ink`, oranges, reds, greens, coral and `--instagram`. Alpha variants are `base-aNN` (`--white-a12` = white at 12%). Prefer a role token; reach for the palette only where no role fits, and add a role if the need repeats.

**Shape, size and motion** (`tokens.css`, end of Roles): `--radius-s` 4px, `--radius-m` 8px, `--radius-pill` 999px; `--target-m` 44px and `--target-l` 48px minimum heights; `--dur-fast` 120ms and `--dur-base` 200ms, both 0ms under `prefers-reduced-motion`. Migrated components use these; legacy still has literals.

**Surfaces.**

| Surface | Background | Text | Where |
|---|---|---|---|
| Light section | `--white`, alternate `--gray-50` | `--text`, secondary `--gray-600`/`--gray-700` | Home and R1 sections, partner |
| Hero | photo or video under a black scrim | white | `.hero` (`#center`) |
| Footer | `--black` | white at 78% | `.site-footer` |
| Dark page | `--night-900` with an orange glow | white at 48–92% | `body[data-nav-theme='dark']`: test plan, members, legal. Accent text there is `--orange-300` (8.7:1). |

Third-party marks keep their brand colours only on the partner CTA borders (`--instagram`, `--red-600` for YouTube).

### 2.4 Typography

- **Faces**: `--sans` and `--heading` are both `system-ui, 'Segoe UI', Roboto, sans-serif`. No web fonts.
- **Root**: `font: 112.5%/145% var(--sans)` (18px at the default), `100%` (16px) at ≤1024px; `letter-spacing: 0.18px`; antialiased; `font-synthesis: none`.

| Role | Selector | Size / weight / tracking |
|---|---|---|
| Display | `h1` | `3.1111rem` (56px) / 500 / −1.68px; `2.25rem` (36px) at ≤1024px |
| Display (dark pages) | `.feedback-hero h1`, members `h1` | `clamp(2rem, 6vw, 3.4rem)`; members `clamp(1.9rem, 5.5vw, 2.9rem)` |
| Section title | `h2` | `1.3333rem` (24px) / 500 / −0.24px, `--accent-ink`; `1.25rem` (20px) at ≤1024px. Footer h2s use `--accent`. |
| Sub-section | `.gallery__title` (h3), `.site-footer h2` | 1.35rem / 600 / −0.03em |
| Eyebrow | `.hero__eyebrow`, `.mission__eyebrow`, `.feedback-eyebrow`, `.tile__label` | 0.7–0.8rem / 600–700 / 0.12–0.14em / uppercase |
| Lede | `.hero__lede`, `.free-lesson-lede`, `.partner__lede` | 1.05rem / lh 1.55 |
| Body | `.mission__body p`, `.partner__body p` | 0.98rem / lh 1.62–1.65 |
| Small | captions 0.9rem, footer meta 0.8125rem, disclaimer 0.78rem | |

There are about 25 distinct sizes. Don't add new ones: reuse the nearest. The planned fluid 7-step scale (plan §4.3) arrives with the Phase 2 display face.

### 2.5 Space, layout, shape

- **Content column**: every content section is a `.section`, boxed to `--wrap` (1126px) and separated by a 1px `--gray-200` top border; the footer inner area uses the same width.
- **Section padding**: 32px all round, or 24px top and bottom and 20px at the sides at ≤1024px. `.section--spacious` (Lessons, Partner) has 44px above and 48px below (36/40px at ≤1024px).
- **Split layout**: `.split` is two equal columns with `column-gap: clamp(2rem, 5vw, 3rem)`. It stacks when its section is 860px wide or less (a container query, the same switch point as the old ≤900px-window rule). `--reverse` puts the second child first when side by side (Lessons); `--aside` is 1.15fr / 0.85fr (Partner).
- **Measure**: copy ≤38rem, titles ≤40rem, stacked media ≤36rem. Dark tool pages use a centred `min(100%, 760px)` column.
- **Gutters**: `clamp(16px, 3vw, 28px)`.
- **Radii** in use: 2, 4, 6, 8 (buttons, inputs, tiles), 10 (media, cards), 12, 14, 16 (panels) and 999px (pills, round icon buttons).
- **Elevation**: one media shadow, `0 4px 6px -1px` black 8% + `0 12px 24px -4px` black 12%, repeated per component; stronger on hover.
- **Z-index**: hero layers 0–3, nav 200, skip link 300.

### 2.6 Breakpoints

| Width | Effect |
|---|---|
| ≤600px | Tighter dark-page padding, shorter upload box |
| ≥640px | Galleries show 2 items per view |
| ≤768px / ≥769px | Nav switches between menu button and inline links; bar 56px / 64px (`--nav-h`), logo 44px / 48px; hero social icons hidden on mobile |
| Section ≤860px (window ≤900px) | Split layouts stack (container query); the R1 caption centres (still a window query) |
| ≤1024px / ≥1025px | Root 16px / 18px; h1 and h2 shrink; section padding shrinks; footer one column or three |
| ≥1024px | Galleries show 4 per view |

### 2.7 Imagery and video

- **Home hero video**: `public/hero-background.mp4`, 10s, 1280×720 H.264, no audio, 2.6 MB, with `public/hero-poster.jpg` (77 KB). `preload="none"`. `src/components/HeroVideo.jsx` plays it only when motion is allowed and data saver is off, pauses it off-screen, and renders the pause button (§3). The 54 MB source `.mov` is kept outside the repo.
- **R1 hero**: `src/assets/r1-cover.jpg` (432 KB) as `<img class="hero__media" fetchpriority="high">`; also the home teaser cover.
- **Scrim**: `.hero__scrim`, two radial gradients and a linear gradient of black (22–52%); lighter on R1 (`.hero--photo`).
- **YouTube videos**: `<YouTubeEmbed>` facades (§3). The thumbnail loads lazily from `i.ytimg.com`; the `youtube-nocookie.com` player loads only when someone presses play.
- **Icons**: SVG sprite `public/icons.svg` with `youtube-icon`, `instagram-icon`, `subscribe-icon`, `email-icon`, used via `<Icon name="…">` (`src/components/Icon.jsx`). On orange fills icons are made dark with `filter: brightness(0)`; on dark backgrounds, white with `brightness(0) invert(1)`.
- **Logo**: `src/assets/logo.png` (nav only). Favicon `public/favicon-32.png`, home-screen icon `public/apple-touch-icon.png`, both set in `src/lib/page-metadata.js`.
- **Sponsor logos**: `src/assets/PassmastersMC.webp`, `rnc-logo.png`, `macna-logo.svg`, `chigee-logo.webp`, max 72px tall.

### 2.8 Focus and motion

- **Focus**: one rule in `legacy.css`, `:focus-visible { outline: 2px solid var(--focus-ring); outline-offset: 2px }`. `--focus-ring` is `--ink` by default and white on `[data-nav-theme='dark']`, `.site-nav:not(.site-nav--on-light)`, `.hero` and `.site-footer` (each set in its own component file) and `.skip-link`. Components may only change the offset (3px on buttons and tiles, 4px on galleries and focused headings, inset on stepper inputs). Two wrappers draw the ring themselves because the focused element can't: `.upload-box:has(input:focus-visible)` (the file input is invisible) and the members content card's stretched link (`::after`). `main:focus` has no ring.
- **Reduced motion** turns off smooth scrolling and the nav transition, and keeps the hero video on its poster until the visitor presses play.
- **Transitions**: 0.15–0.2s `ease` on hover and focus.

---

## 3. Components

Migrated so far: **Section** and **Split** (`src/styles/layout/`), **Button** (`src/styles/components/button.css`), **Link** (`link.css`), **Media** (`media.css`), **Site nav** (`nav.css`), **Hero** (`hero.css`), **Footer** (`footer.css`), **Gallery** (`gallery.css`), **Tile** (`tile.css`), **Logo strip** (`logo-strip.css`), **Field**, **Status**, **Badge**, **Choices**, **Stepper**, **Panel**, **Content card**, **Dialog** and **Notice**. `legacy-members.css` now holds only the member pages' layout (page background, headings, form spacing, catalogue grid, article prose). Everything else is still styled in `src/styles/legacy.css`. When a component moves to `@layer components`, give it a file in `src/styles/components/` and update its entry here.

**Section** (`src/styles/layout/section.css`, `.section`)
- One band of page content: `<section class="section" aria-labelledby="x-heading"><h2 id="x-heading" class="section__title">…</h2>…</section>`. Boxed to `--wrap`, hairline on top, white.
- Variants: `--spacious` (Lessons, Partner), `--tint` (Partner's pale wash, `--surface-tint`).
- Each section is a size container named `section`; layouts inside it respond to its width.

**Split** (`src/styles/layout/split.css`, `.split`)
- Two columns: `.split__text` (max 38rem) and `.split__media` (max 36rem and centred when stacked). Variants `--reverse` and `--aside`. Stacks at a section width of 860px or less. The order in the markup is the reading order at every width.

**Skip link** (`src/components/SiteNav.jsx`, `.skip-link`)
- First focusable element on every page; hidden until focused; jumps to `<main id="main" tabIndex={-1}>`, which every page must have.

**Site nav** (`src/components/SiteNav.jsx`, `src/hooks/useSiteNav.js`, `src/styles/components/nav.css`, `.site-nav`)
- Fixed header: logo, menu button (≤768px), links Mission, Lessons, Project R1, Test plan, Sign in / Members, Account, and **Partner** as the orange pill (`.site-nav__link--cta`). The current page has `aria-current="page"`.
- Height: `--nav-h`, 56px (64px from 769px), plus the notch inset. `--site-nav-offset` is that total; content that starts under the bar pads by it, and `html { scroll-padding-top }` is it plus 1rem, so in-page links land with the heading clear of the bar.
- Variants: transparent over a hero; `--on-light` (white bar, dark text) once the hero has scrolled away and the nav isn't over the footer; `--solid-dark` on pages without a hero (`theme="dark"`).
- The switch uses one IntersectionObserver watching a 1px line along the bar's bottom edge for the hero and the footer. No scroll listeners; the line is re-measured when the bar or the window resizes.
- Menu: button labelled "Menu" with `aria-expanded`/`aria-controls`. Closes on link click, outside click, Escape (focus returns to the button) and on widening past 768px.
- Sign-in label comes from the `deb_signed_in` hint cookie, applied before first paint by an inline script.

**Hero** (`src/styles/components/hero.css`, `<section id="center" class="hero">`)
- `.hero__bg` (`aria-hidden`) holds `.hero__media` (the video or image) and `.hero__scrim`. Then `.hero__content` (`.hero__eyebrow`, `h1.hero__title`, `.hero__lede`), `.hero__actions` (buttons), and `.hero__social` (`src/components/HeroSocial.jsx`: 40px round links on a 45% black chip, bottom-right, hidden ≤768px).
- Variant `--photo` (Project R1): a lighter scrim.
- Pages with a hero must keep `id="center"`: `useSiteNav` and `HeroVideo` find the hero by it.

**Hero video toggle** (`src/components/HeroVideo.jsx`, `.hero__video-toggle`)
- 40px (38px on mobile) round button, bottom-left, outside the `aria-hidden` layer. Name "Pause background video"; `aria-pressed="true"` when paused. The visitor's choice overrides the reduced-motion default either way; scrolling away pauses without changing the button.

**Button** (`src/styles/components/button.css`, `.button`)
- The one implementation for actions, on `<a>` or `<button>`: `<a class="button button--primary" href="…">Book a lesson</a>`. An optional leading icon takes `.button__icon` (22px).
- Base: 600 weight, 1rem, `.7rem 1.4rem` padding, `--radius-m`, 2px border, at least `--target-l` (48px) tall.
- Variants:
  - `--primary`: `--accent` fill, `--on-accent` label (6.1:1); icon turned dark.
  - `--secondary`: outline on dark backgrounds (white 10% fill with blur, white 50% border).
  - `--quiet`: looks like a link, for minor actions on dark pages (`--accent-on-dark`, underlined, 44px tall).
  - `--danger`: destructive actions. `--done`: the "Completed" state of the members' mark-complete toggle.
- States: hover; pressed (`:active`, primary only); focus ring offset 3px (2px on quiet); `:disabled` or `aria-disabled="true"` at 65% opacity; `aria-busy="true"` shows a progress cursor. Members forms set `aria-disabled` while a request is pending, not `disabled`, so focus stays on the button.
- `:visited` keeps the label colour on links.
- The button never sets its own margin or width: the parent does (e.g. `.member-form__actions > .button` goes full width on phones).
- Still separate: the nav's "Partner" pill (`.site-nav__link--cta`, a smaller pill styled in `nav.css`) and the gallery's "Watch more on YouTube" tile (`.gallery__more`, styled in `gallery.css`). The test plan's "What do S and D mean?" toggle (`.severity-help`) keeps its own rules, because legacy hides it on wide screens and a component class would override that.

**Link** (`src/styles/components/link.css`, `.link`; render with `src/components/TextLink.jsx`)
- Text links in copy or on their own line: `<TextLink href={termsUrl}>terms</TextLink>`. Navigation, footer and card links are separate components.
- Colour comes from `--link` / `--link-hover`: `--accent-ink` on light pages (5.5:1), `--accent-on-dark` on dark pages (`[data-nav-theme='dark']`, 8.7:1). `:visited` keeps the same colour. 600 weight, underlined (`0.15em` offset).
- Variant `standalone` (`.link--standalone`): a link on its own line, 0.95rem, underlined only on hover.
- `external`: opens a new tab with `rel="noopener noreferrer"`, and appends a visually hidden "(opens in new tab)" so screen reader users know. Use it instead of writing `target="_blank"` by hand.
- Focus: the global ring with a `--radius-s` corner. Print: links take the text colour.
- Footer links: `.site-footer__partner-link` (orange, chevron), `.site-footer__collab-link` (pill), social and contact links with icons; all ≥44px tall.

**Media** (`src/styles/components/media.css`, `.media`) and **YouTube embed** (`src/components/YouTubeEmbed.jsx`)
- One 16:9 frame (`aspect-ratio`, no minimum heights) for videos and images: `--radius-media` (10px until the v2 theme), `--shadow-media`. Children take `.media__frame`. The frame doesn't clip (`overflow` is left visible), so focus rings drawn outside its children stay visible.
- `<YouTubeEmbed id title />`: a facade. It renders a link to the video's YouTube page showing the `i.ytimg.com` thumbnail and a play button, labelled "Play video: {title}". It works without JavaScript. A plain click (or Enter) swaps in the `youtube-nocookie.com` player with `autoplay=1` and moves focus into it; modified clicks open YouTube as usual. Nothing loads from YouTube's player domains until then. A thumbnail that fails to load is dropped, leaving the dark frame and play button.
- Play button: a 64px dark disc with a white triangle; `--accent` with an `--on-accent` triangle on hover and focus.
- `.media--link`: an image that links (the Project R1 teaser on the home page), with a stronger shadow on hover.

**Gallery** (`src/styles/components/gallery.css`, `.gallery` > `.gallery__track` > `.gallery__item`)
- `<section class="gallery">` with an `h3.gallery__title`; the track scrolls sideways with `scroll-snap`, `tabindex="0"`, `role="list"` and an `aria-label` that says it scrolls.
- A size container: items per view follow the gallery's own width. Under 560px one item (min(320px, 85%)) with the next peeking in; 2 from 560px, 3 from 760px, 4 from 960px. No viewport media queries.
- `.gallery__more`: the orange "Watch more on YouTube" tile, the same 16:9 size and shadow as the videos.

**Tile** (`src/styles/components/tile.css`, `.tile`)
- A small bordered card beside body copy: `--gray-50`, 1px `--gray-200` border, `--radius-media`, soft shadow. `--white` for a white card (Partner "Get in touch").
- Parts: `.tile__title` (uppercase, `--accent-ink`), `.tile__lede`, `.tile__facts` (a `<dl>`: `<div><dt class="tile__label">Format</dt><dd>…</dd></div>`, the R1 fact card), `.tile__links` (a list of tile links).
- **Tile link** (`.tile-link`): an action row with a 3px coloured stripe on the left, `--instagram`, `--youtube` or `--email`; the stripe keeps its colour on hover. Icon `.tile-link__icon` (22px).

**Logo strip** (`src/styles/components/logo-strip.css`, `ul.logo-strip`)
- A centred, wrapping row of linked logos (R1 sponsors from `SPONSORS`). Each `.logo-strip__logo` keeps its proportions inside 280px (42vw on small screens) × 72px; the link gets a faint background on hover.

**Field** (`src/styles/components/field.css`; React: `members/TextField.jsx`, `members/PasswordField.jsx`)
- `.field` stacks `.field__label` (a `<span>` inside it is a muted aside like "(optional)"), an optional `.field__hint`, the control, and `.field__error`. The control is `.input`: 48px tall, 16px text (no iOS zoom), 10px corners, dark fill; `textarea.input` for notes (90px, resizable); `.field--code` for one-time codes.
- **Invalid**: `aria-invalid="true"` on the control, the error linked with `aria-describedby`. The border turns `--danger-border-on-dark` and the message is `--danger-on-dark`, bold. Forms focus the first invalid field and put "Please fix the highlighted fields." in the status line.
- `.password-input` puts a Show/Hide toggle inside the input; `.password-count` is a live length bar (`--ok`, `--over`), not a strength meter.

**Status** (`src/styles/components/status.css`; React: `members/FormStatus.jsx`)
- The one polite live region per form: `<p class="status" role="status" aria-live="polite">`. Always in the page, so changes are announced; no space while empty, unless `--reserve` (test plan: the buttons below don't move when a message appears). `--error` coral, `--success` green, both bold.

**Badge** (`src/styles/components/badge.css`)
- A short label in a pill on dark surfaces: `<span class="badge badge--danger">Dangerous</span>`. Colours: default faint white, `--serious`, `--danger`, `--muted` (locked), `--success` (done), `--beta`. `--small` is the 0.68rem uppercase size used inline (Beta tag, content-card states). Prints as a black outline.

**Choices** (`src/styles/components/choices.css`): a fieldset of radio pills, `.choices` > `.choices__legend` + `label.choice` (test plan: Module 1 / Module 2). The checked pill gets an orange border and tint.

**Stepper** (`src/styles/components/stepper.css`): − [n] + for riding faults; 40px buttons and a 2.75rem input sharing one border, focus rings drawn inside.

**Other cards and panels**
- `.feedback-panel`, `.upload-box`, `.report-row`, `.skill-results`: the test-plan tool (`src/components/TestPlanner.jsx`).
- Members: page layout (`.member-page`, `.member-hero`, `.member-form` spacing, the catalogue grid, `.member-article__body` prose) in `legacy-members.css`; React in `src/components/members/`.

**Panel** (`src/styles/components/panel.css`): the translucent card holding a form (sign-in box, each `/account/` section), `--radius-panel`; `--danger` adds a coral border; `.panel__lede` under the heading.

**Content card** (`src/styles/components/content-card.css`; React: `members/ContentCard.jsx`): one catalogue item. `__meta` (kind + badges), `__title` whose link stretches over the card with the focus ring on its `::after`, `__summary`; `--locked` is dimmed with a `__note` instead of a link.

**Dialog** (`src/styles/components/dialog.css`; React: `members/Dialog.jsx`): native modal `<dialog class="dialog">` (showModal gives the focus trap, Escape and the inert page), 480px max, `--radius-panel`, a 70% black backdrop.

**Notice and placeholder** (`src/styles/components/notice.css`): `.notice` is a callout with a 3px orange stripe (legal pages). `.placeholder` is a dashed box for something not there yet (an empty catalogue); `--media` is the darker frame for a lesson's video "coming soon" (`role="note"`).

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
- **Media budget**: hero video ≤3 MB with a poster; no YouTube player before someone presses play (`<YouTubeEmbed>`, checked by `interactions.spec.js`); images sized with `width`/`height`. Still to meet (plan Phase 3): AVIF/WebP with `srcset`.
- **Third-party scripts** load `async` and only on `(site)` pages. There's no consent banner yet (open item in the plan).

### 5.2 Checks

| Command | What it checks |
|---|---|
| `npm run test:e2e` | Builds the app and serves it on :3100, with `API_ORIGIN` pointed at `e2e/mock-api.mjs` on :3199 (never the local Go API). Without a session cookie the mock says signed out; `signIn(page)` sets its fixture cookie for a verified member with a fixed catalogue. Runs on 8 signed-out pages plus 5 signed-in member pages (`memberPages` in `e2e/pages.js`: catalogue, article, locked item, account, delete dialog) × 375/768/1024/1440px: |
| | `smoke.spec.js`: 200, one `h1`, `main#main`, skip link moves focus, no page errors |
| | `visual.spec.js` and `members-visual.spec.js`: full-page screenshots, ≤10 differing pixels at a 0.02 per-pixel colour tolerance, tight enough to catch a colour change such as `--accent-ink` to `--accent` (third-party requests blocked, YouTube thumbnails replaced by a local stand-in and loaded before the shot, reduced motion on) |
| | `a11y.spec.js`: axe WCAG 2.2 A/AA, signed out and signed in; serious or critical violations fail unless listed in `e2e/axe-baseline.json` (empty today) |
| | `focus.spec.js`: tabs through every element, signed out and signed in; the ring is drawn and ≥3:1 against what's painted behind it |
| | `interactions.spec.js`: hero video toggle; mobile menu Escape and breakpoint behaviour; YouTube facades (no player before a click, click and Enter load it with focus, failed thumbnails); the nav's light/dark switch and in-page links; an invalid sign-in field |
| | `typography.spec.js`: text grows 1.25× when the browser default goes from 16px to 20px |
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
| `npm run test:e2e`, `test:e2e:update`, `lint:css`, `check:members` | §5.2 |

- `next.config.mjs`: `trailingSlash: true` with `skipTrailingSlashRedirect` so `/api/*` reaches Go untouched (`src/proxy.js` adds the page redirect back); a `beforeFiles` rewrite serves `/r1-series.html`; an `afterFiles` rewrite proxies `/api/:path*` to `API_ORIGIN` (default `http://localhost:8080`); `basePath` from `NEXT_PUBLIC_BASE_PATH` (set it for both build and start).
- `src/lib/site-urls.js` derives `assetBase`, `homeUrl`, `r1SeriesPageUrl`, `testPlanUrl` and the member URLs from the base path. Hand-written `<a href>` and `public/` paths always come from there.
- Images imported from `src/assets/` are hashed; components use plain `<img src={asset.src}>`. Use lower-case file extensions (Turbopack ignores `.JPG`).
- Hosting is Vercel (members spec §2); the Go server needs its own host.

### 6.2 Routes and layouts

```
src/app/
  (site)/layout.jsx            analytics in <head>; imports styles/site.css
  (site)/page.jsx              /
  (site)/r1-series/page.jsx    /r1-series/ (served as /r1-series.html)
  (tools)/layout.jsx           <body data-nav-theme="dark">, no analytics; styles/site.css
  (tools)/test-plan/page.jsx   /test-plan/
  (members)/layout.jsx         dark, noindex, per-request, nonce CSP; styles/members.css
  (legal)/layout.jsx           dark, static; styles/members.css
```

- Each group has its own root layout, so moving between groups is a full page load (the nav uses plain `<a>`).
- Every layout wraps the page in `<div id="app">`; legacy CSS depends on it.
- Metadata: each page exports `metadata`; `sharedMetadata` in `src/lib/page-metadata.js` adds the icons.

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

- Google Analytics (`G-BYXXKSFK7M`) and Contentsquare, both `async`, in `(site)/layout.jsx` only.
- YouTube embeds from `youtube-nocookie.com`, lazy.

### 6.5 Go backend and members area

- Go owns all of `/api/*`, auth included; Next is UI only (enforced by `check:members`). Contract: `docs/specs/members-api.md`.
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
1. Add `page.jsx` under the right group: `(site)` (analytics), `(tools)` (dark, none), `(members)` or `(legal)`. Export `metadata` with `title` and `description`.
2. Render `<SiteNav currentPage="…" />` (add `theme="dark"` without a hero), a `<main id="main" tabIndex={-1}>` holding the content (a hero inside it must be `id="center"`), then `<SiteFooter currentPage="…" />`.
3. Add its URL to `src/lib/site-urls.js` and, if it's in the nav, an `<li>` in `SiteNav.jsx`.
4. Add it to `e2e/pages.js` and record baselines (§5.3).

**A style change**
- New or changed colour: add a token in `tokens.css` (a role if it has a job), then use `var(--…)`. Light-surface orange text is `--accent-ink`.
- New component styles: a new file in `src/styles/components/` imported into `@layer components` from both entries, then delete the matching legacy rules.

**A lesson or test-route video**: append `{ id, title }` to `lessonGalleryVideos` or `testRouteGalleryVideos`.

**A Project R1 episode or trailer**: set `r1SeriesYoutubeVideoId`; "Where to watch" then shows the embed. Keep the facts in step (§4).

**A sponsor**: logo in `src/assets/` (lower-case extension), then one `{ href, name, logo, width, height }` entry in `SPONSORS` (`src/lib/sponsors.js`). Add `alt` only if the logo needs different wording from `name`. It appears in the R1 logo row and the footer.

**A report item**: add it to `reportItems.mod1` or `.mod2` in `src/lib/test-feedback-data.js`.

**An icon**: add a `<symbol id="…-icon">` to `public/icons.svg`; render `<Icon name="…-icon" />`.

**An API endpoint**: add a method to `api.Endpoints` and a row to `api.Routes` in `backend/internal/api/routes.go` (see `backend/README.md`, "Adding a route"). Call it from the browser through `src/lib/api.js`.
