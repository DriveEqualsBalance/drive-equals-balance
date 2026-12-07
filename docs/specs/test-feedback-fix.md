# Spec: fix the Test feedback page (`/test-plan/`)

Status: draft · 2026-12-07
Files in scope: `test-plan/index.html`, `src/test-plan.js`, `src/style.css` (feedback block, lines ~1937–2273), `src/init-site-nav.js`, `src/site-footer-html.js`

## 1. Summary

The page promises to "turn your test result into a practice plan" from a photo of the rider's DVSA test report. In practice the photo is never read. It is a required step that does nothing except enable a button. After that, the rider ticks boxes from a fixed list that doesn't use the wording on their report, and gets back one generic sentence per box. The page also has layout and state bugs: the nav bar stays see-through over the form, switching module wipes the rider's ticks, status messages go stale, and focus handling is poor.

This spec fixes it in two phases:

- **Phase 1 (static, ship first):** make the page honest and useful without a backend. The fault picker mirrors the real report form, the photo becomes optional, results are prioritised, and the layout, state and accessibility bugs are fixed.
- **Phase 2 (optional, needs a backend):** actually read the photo with a vision model, then pre-fill the Phase 1 picker for the rider to confirm.

## 2. How it works today

Flow in `src/test-plan.js`:

1. Choose Module 1 or 2 (radio, default Mod 1).
2. Choose a photo. It's validated for JPG/PNG/WebP up to 12 MB and previewed through `URL.createObjectURL`. The file input is `required`.
3. "Choose fault areas" stays disabled until a photo is chosen. Clicking it renders checkboxes from `practiceAreas[module]` and reveals `#skill-picker`.
4. Tick areas and optionally add one 120-character note.
5. Submit renders `<li>` items with the name and a single tip into `#skill-results`.

Nothing is persisted, sent or analysed. Leftover `.ocr-review` CSS (`style.css:2000`, `2077`, `2120`, `2196–2220`) suggests an OCR approach was started and then dropped.

## 3. What's wrong

### 3.1 Product / core function (why it "doesn't work")

| # | Problem | Where |
|---|---------|-------|
| P1 | **The photo is never processed.** It is `required` and gates the "Choose fault areas" button, but nothing reads it. The headline and the upload box imply the report will be analysed. The note "Use it to check which skills are marked…" quietly admits the rider has to do the work themselves. | `test-plan.js:57`, `66`, `127–143` |
| P2 | **The fault list doesn't match the report.** A rider holding their test report sees categories like "Rear observation", "Use of speed", "Following distance", "Judgement", "Junctions – observation" with tallies in riding/serious/dangerous columns. The page offers different groupings ("Mirrors and blind spots", "Hazard awareness and planning", "Overtaking and filtering"), so the rider has to translate. Mod 1 has no "Use of stand", "Manual handling" or "Cornering", and lumps everything else into a vague "Observations and machine control". | `test-plan.js:12–34` |
| P3 | **Severity is ignored.** A serious or dangerous fault (the reason a test is failed) counts the same as a single riding fault. The rider can't record how many faults or what type, so results can't be prioritised. | `test-plan.js:146–160` |
| P4 | **Results are thin.** One generic sentence per area. No order, no practice drill, no "what the examiner is looking for", no way to keep the plan (it's gone on reload, with no print, copy or share). | `test-plan.js:155–161` |
| P5 | **The free-text note is a dead end.** It becomes a result item with boilerplate text ("Check this fault with your instructor…"). | `test-plan.js:156–159` |

### 3.2 Layout / visual

| # | Problem | Where |
|---|---------|-------|
| L1 | **The nav never gets a solid background.** `syncSiteNavPageTheme()` only adds `site-nav--on-light` once `#center` has scrolled above the nav. Here `#center` is the whole `<main>`, so that never happens before the footer. On desktop the bar is transparent with a 100px logo (`style.css:390–403`). On mobile it's also transparent (`style.css:432–437`). Form content scrolls under the logo and links. | `init-site-nav.js:22–36`, `test-plan.js:38` |
| L2 | `#app` sets `text-align: center` globally. The feedback page overrides it on `.feedback-page`, but any new element outside that wrapper inherits centring. Keep the override in mind for new markup. | `style.css:152–161` |
| L3 | Dead `.ocr-review` rules ship in the bundle. | `style.css` (see above) |

### 3.3 State / behaviour bugs

| # | Problem | Where |
|---|---------|-------|
| B1 | **Switching module silently wipes ticks** and hides results with no warning or undo. | `test-plan.js:116–121`, `106–114` |
| B2 | **Status messages go stale.** After a validation error ("Select at least one fault area…"), a successful submit doesn't clear it, so the error stays under the button while results show. The "Compare the list with your report…" instruction also stays forever. | `test-plan.js:129`, `149`, `161` |
| B3 | Removing the photo hides the picker and results, so ticked work is thrown away. That only matters while the photo is mandatory; it goes away with P1. | `test-plan.js:138–148` |
| B4 | Smooth `scrollIntoView` ignores `prefers-reduced-motion` (the CSS sets `scroll-behavior` for it, but JS calls pass `behavior: 'smooth'` explicitly). | `test-plan.js:120`, `131`, `162` |
| B5 | HEIC images (the iPhone default when picked from the Files app) are rejected by the type check with a generic error. | `test-plan.js:131` |

### 3.4 Accessibility

| # | Problem | Where |
|---|---------|-------|
| A1 | When the picker or results appear, focus stays on the button that triggered them. Keyboard and screen-reader users aren't moved to the new content. | `test-plan.js:127–132`, `161–162` |
| A2 | `#skill-results` is an `aria-live` region whose whole contents get replaced, so screen readers may read the entire list at once or nothing at all. Use a short status announcement plus a focus move instead. | `test-plan/index.html` markup in `test-plan.js:84` |
| A3 | The status `<p>` is used for instructions, errors and confirmations alike. Errors aren't tied to the controls they're about (`aria-describedby`, `aria-invalid`). | `test-plan.js:69` |
| A4 | Orange text contrast: the eyebrow and `h2`s use `--accent` on `#151515`, which passes. Keep it that way. The light-mode contrast issue in DESIGN.md does **not** apply to this dark page. | — |

### 3.5 Housekeeping

- `site-footer-html.js:8` JSDoc doesn't list `'now'` as a `currentPage` value.
- `test-plan/index.html` has no Google Analytics or Contentsquare, unlike the other pages. Decide whether that's on purpose (privacy, see §6), document the decision, and add page-specific events if wanted.
- `<link rel="icon" href="/favicon.svg">` is an absolute path, so it breaks if the site is deployed under a sub-path (`BASE_URL`). Check how the other pages handle it.

## 4. Phase 1: requirements (static, no backend)

### 4.1 Flow

1. **Module choice.** Unchanged, but it must never throw away input silently (see 4.4).
2. **Report checklist (main step, always visible).** The page renders the report categories for the chosen module, grouped and named exactly as they appear on the DVSA report so the rider can copy box for box.
   - Each item has a **fault count** for riding faults (stepper 0–n, default 0) and **Serious** and **Dangerous** checkboxes.
   - Only items with a non-zero entry count as selected.
   - A "Show only common items" / "Show all items" toggle keeps the list short on mobile (open question §7.3).
3. **Photo (optional, reference only).** Move it beside or above the checklist with the copy: "Optional: add a photo of your report to keep it in view while you fill in the list. It stays on this device." Remove `required`. On wide screens, show the preview in a sticky side column; on mobile, show a tap-to-enlarge thumbnail. Nothing is gated on it.
4. **Other notes.** Keep the free-text field, but ask for "Examiner comments" in a `<textarea>` (500 characters). Show it in the results as the rider's own note, with no fake tip attached.
5. **Build plan.** Clicking the button produces results (4.2).

### 4.2 Results

- **Header:** module, the totals (riding / serious / dangerous), and a neutral line: "Serious and dangerous faults first, then repeated riding faults."
- **Ordering:** dangerous > serious > riding faults (by count, highest first) > the order on the form.
- **Each item shows:**
  - the report category name (as on the form) plus a severity badge and count
  - **What the examiner is looking for** (1–2 sentences)
  - **How to practise** (1–3 concrete drills; for Mod 1 manoeuvres, note that they need an off-road or approved area)
  - optionally, a **Watch** link to a relevant Drive Equals Balance video when one exists (`videoId` field, can be empty)
- **Actions:**
  - **Print / save as PDF** (print stylesheet: white background, no nav, footer or form)
  - **Copy as text** (plain-text list for messaging an instructor)
  - **Start again**
- **Persistence:** save the current selections to `localStorage` (key `deb.testFeedback.v1`) so a reload or accidental navigation doesn't lose them. Offer "Clear saved plan". No server.

### 4.3 Content model

Replace the tuple arrays with a data module, `src/test-feedback-data.js`:

```js
/** @typedef {{ id: string, label: string, group?: string, lookingFor: string, drills: string[], videoId?: string, common?: boolean }} ReportItem */
export const reportItems = {
  mod1: /** @type {ReportItem[]} */ ([ /* … */ ]),
  mod2: /** @type {ReportItem[]} */ ([ /* … */ ]),
}
export const passRules = {
  mod1: { maxRiding: 5 },
  mod2: { maxRiding: 10 },
}
```

The **draft category list** below must be checked against a real Mod 1 and Mod 2 report (and the current DVSA guidance) before shipping. Dan should confirm it from his own forms.

- **Mod 1 (draft):** Use of stand · Manual handling · Slalom · Figure of eight · Slow ride · U-turn · Cornering · Controlled stop · Emergency stop · Avoidance · Control (clutch / throttle / brakes / balance) · Rear observation.
- **Mod 2 (checked against the blank DVSA MC-Mod2 form, Version 1.0/022020):** Eyesight test (S only) · Safety questions (Safety / Balance questions, Precautions) · Move away (Safety, Control) · Control (Throttle, Clutch, Gears, Front brake, Rear brake, Steering, Balance / slow control, Ancillary controls) · Rear observation (Signalling, Change direction, Change speed) · Signals (Necessary, Correctly, Timed) · Clearance / obstructions · Response to signs / signals (Traffic signs, Road markings, Traffic lights, Traffic controllers, Other road users) · Use of speed · Following distance · Progress (Appropriate speed, Undue hesitation) · Junctions (Approach speed, Observation, Turning right, Turning left, Cutting corners) · Judgement (Overtaking / Filtering, Meeting, Crossing) · Positioning (Normal riding, Lane discipline) · Pedestrian crossings · Position / normal stop · Awareness planning · Bends. The form also has ETA (Verbal) and ECO (Control, Planning) boxes; these aren't faults, so they're left out of the checklist. The back of the form has a free-text "Fault descriptions" box, which the notes field points to.

Sub-items (such as "Junctions → observation") should be their own rows inside a group, because that's how faults are marked on the form.

The pass rules power a small, factual line in the results, for example: "Mod 2: a pass allows up to 10 riding faults and no serious or dangerous faults." Confirm the figures against current DVSA guidance.

### 4.4 State and behaviour

- State lives in one object (`{ module, entries: { [itemId]: { riding, serious, dangerous } }, notes }`). Render from it, and persist it on every change.
- **Switching module** keeps each module's entries separately (`entries` keyed per module). Switching back restores the ticks. Results hide but are not deleted.
- **Status:** one function, `setStatus(message, kind)`, where kind is `'info' | 'error'`. It's cleared on every successful action. Errors set `aria-invalid` on the checklist fieldset and are linked with `aria-describedby`.
- **Validation:** submitting with no entries and no notes shows an error and moves focus to the first checklist item.
- **Scrolling:** a `scrollToEl(el)` helper uses `behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'`.
- **Photo:**
  - Accept `image/*`.
  - When the browser can't preview a file (e.g. HEIC on Chrome), show "Preview not available for this file type" instead of rejecting it, since the photo is reference only.
  - Keep the 12 MB limit.
  - Revoke the object URL on remove or replace (already done).

### 4.5 Nav fix (L1)

Add a dark solid variant and let pages opt in:

- `init-site-nav.js`: if `document.body.dataset.navTheme === 'dark'` (or `#center` is missing), always apply `site-nav--solid-dark` and skip the hero-based light toggle.
- `style.css`: `.site-nav--solid-dark .site-nav__bar { background: rgba(21,21,21,0.92); backdrop-filter: blur(10px); border-bottom-color: rgba(255,255,255,0.08); }` for both desktop and mobile. On desktop, shrink the logo to 56px in this variant so the bar doesn't take up 108px over a form.
- `test-plan/index.html`: add `<body data-nav-theme="dark">`, and rename the `<main id="center">` id to something like `id="main"` so it no longer pretends to be a hero.
- Check that the mobile menu, `aria-current` colour and focus rings still read correctly on the dark bar.

### 4.6 Accessibility

- After "Build plan", focus the results `<h2>` (`tabindex="-1"`) and announce "Practice plan ready: N areas" through the status region. Remove `aria-live` from `#skill-results`.
- Steppers: real `<input type="number" min="0" inputmode="numeric">` with visible −/+ buttons, each with an `aria-label` that includes the item name ("Increase riding faults for Junctions: observation").
- Serious and Dangerous are native checkboxes with visible labels. Badges in the results include the text, not just colour.
- Touch targets stay at least 44px (the current styles already do this; keep it).

### 4.7 Copy changes

- Hero sub-copy: "Copy the faults from your Module 1 or Module 2 report and get a practice plan that tackles the serious ones first."
- Upload box: "Optional: add a photo of your report to keep it beside you while you fill this in. It never leaves this device."
- Keep the disclaimer and add: "This tool doesn't replace advice from your instructor or the DVSA."

### 4.8 Clean-up

- Delete the `.ocr-review` CSS (unless Phase 2 reuses it; if so, rename it to `.photo-review`).
- Update the `site-footer-html.js` JSDoc.
- Fix the favicon path to respect `BASE_URL` (match whatever the other pages do).

## 5. Phase 2: read the photo (optional)

Goal: the rider takes a photo, the page pre-fills the Phase 1 checklist, and the rider **confirms or edits** before getting results. The checklist stays the source of truth; the model only suggests.

### 5.1 Approach

Use a vision-capable LLM behind a small server endpoint. Client-side OCR (e.g. Tesseract.js) is not recommended: the report is a grid of handwritten tally marks and ticks, and plain OCR handles that badly.

- **Endpoint:** a `POST /api/report-read` Cloudflare Worker, in line with `docs/specs/members-platform.md`. It accepts one image (≤5 MB after a client-side downscale to about 2000px on the long edge, JPEG q≈0.85) plus `module`.
- **Model:** a current Claude model with vision (for example `claude-sonnet-5-5`), called with a strict JSON output schema whose keys come only from `reportItems[module]`. The prompt includes the item list and tells the model to return `{ itemId: { riding, serious, dangerous, confidence } }` and `unreadable: true` for anything it can't read.
- **Client:**
  - Show "Reading your report…", then pre-fill the steppers.
  - Mark pre-filled rows with "Read from photo — check this", and highlight low-confidence rows.
  - Never skip the confirmation step.
  - Fall back to the manual checklist on any error or timeout (15 s).
- **Privacy:**
  - The copy must change: the photo **is** sent for processing.
  - Add explicit consent next to the button ("Read my photo: this sends the image to our server to be read and it is deleted straight away").
  - The Worker must not store the image, and must strip EXIF before forwarding.
  - The report carries personal data (name, driver number, test centre), so the rider should be able to crop or cover these before upload, and a short privacy notice needs adding to the site.
- **Abuse and cost:** rate-limit per IP (for example 10 a day), use Cloudflare Turnstile, cap the image size, and set a budget alert.
- **Accuracy gate:** before launch, test against at least 20 real (anonymised) reports. Ship only if per-item accuracy is ≥90% and serious/dangerous recall is ≥95%. Record the results in this doc.

### 5.2 Out of scope for Phase 2

Accounts and saved plans tied to members (see open question 4 in `members-platform.md`), and instructor sharing links.

## 6. Analytics (decision needed)

`test-plan/index.html` currently loads no tracking. Options:

- (a) Keep it tracking-free and say so on the page. This fits a tool that handles personal test results.
- (b) Add GA like the other pages, with events `feedback_module_selected`, `feedback_plan_built` (with counts only, never note text) and `feedback_plan_printed`/`copied`. Do this after the consent banner recommended in DESIGN.md.

Recommendation: (a) until a consent banner exists.

## 7. Open questions

1. Is Phase 2 (sending photos to a server) wanted at all, or should the tool stay fully on-device?
2. Who writes the "looking for" and "drills" copy for each item? (Dan, and ideally reviewed by a qualified instructor.)
3. Mobile length: Mod 2 has about 40 rows once sub-items are included. Should the default show the full form, or "common faults" with "show all"?
4. Should results link to specific Drive Equals Balance videos? If so, which videos map to which items?

## 8. Acceptance criteria (Phase 1)

- [ ] A rider can build a plan without choosing a photo.
- [ ] The checklist labels match a real Mod 1 / Mod 2 report, as confirmed by Dan.
- [ ] Riding-fault counts and serious/dangerous flags can be entered per item. Results are ordered dangerous > serious > riding count.
- [ ] Each result shows "what the examiner is looking for" and at least one drill.
- [ ] Switching Mod 1 → Mod 2 → Mod 1 keeps the Mod 1 entries.
- [ ] Reloading the page restores entries. "Clear saved plan" empties them.
- [ ] No stale status: an error disappears after the next successful action.
- [ ] Print output is a clean single-column plan with no nav, form or footer. "Copy as text" puts a readable list on the clipboard.
- [ ] The nav has a solid dark background over the whole page on desktop and mobile, and no content is hidden under it on load or scroll.
- [ ] Keyboard only: the whole flow can be done with Tab/Space/Enter. Focus moves to the results heading after building. A screen reader announces "Practice plan ready".
- [ ] `prefers-reduced-motion` disables smooth scrolling.
- [ ] No `.ocr-review` CSS remains (or it's renamed for Phase 2).
- [ ] `npm run build` passes, and the page works from `vite preview` under a non-root `BASE_URL`.

## 9. Suggested implementation order

1. Nav fix (§4.5), which is small and independent.
2. Data module and real report categories (§4.3), with placeholder copy where needed.
3. State refactor, checklist UI, persistence and validation (§4.1, §4.4).
4. Results, ordering, print and copy (§4.2).
5. Accessibility pass (§4.6) and copy (§4.7).
6. Clean-up (§4.8).
7. Phase 2 only after the open questions in §7 are answered.
