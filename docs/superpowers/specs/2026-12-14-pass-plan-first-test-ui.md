# Pass Plan first-test path: UI spec

Status: ready to build · 2026-12-14 · Page: `/pass-plan/` (`src/components/TestPlanner.jsx`, `src/styles/pages/test-plan.css`)
Builds on: [`2026-12-14-pass-plan-first-test-design.md`](./2026-12-14-pass-plan-first-test-design.md). This covers how the path looks, reads and behaves. The developer still owns the state shape, migration, wiring and tests.

Words used below: **first path** = "I'm getting ready for my first test"; **retest path** = "I've done a test before" (today's flow).

---

## 1. Summary of decisions

| Topic | Decision |
|---|---|
| Start choice | Two `<button type="button">` cards in a labelled group, not radios. Choosing one is an action that reveals the form, and radios would fire on every arrow key. |
| After choosing | The cards are replaced by a one-line **path bar**: "You're preparing for your first test" plus a quiet **Change** button. Focus moves to the bar's text. |
| Change | Shows the cards again above the form, which stays put with all entries. The current path's card has `aria-current="true"` and gets focus. Picking either card collapses them again. Nothing is deleted. |
| Struggle control | One native radio group per item: **Fine** (checked by default) / **A bit unsure** / **Really struggling**, drawn as a three-part segmented control. One Tab stop per item, arrow keys inside, 44px targets on desktop and 48px on phones. |
| Row label | The plain label is the main text (600). The report label sits under it in small muted text. Both are in the group's `<legend>`, so screen readers hear both. |
| Badges | **Struggling**: a new `badge--struggling` (chalk fill, tarmac text, 16.0:1). **Unsure**: the default badge. No orange, and no red because these aren't faults. |
| Plan cards | The report label stays the `h3`. The plain label goes under it as `.plan-item__plain`. Struggling cards get a chalk left rule instead of kerb. |
| Visual motif | The start cards carry a short 2px rule (kerb, turning chalk and longer on hover and when current) that echoes the chalk line under the home hero headline. That is the one new decorative touch. Everything else reuses the panel, row and chip styles. |

---

## 2. Page states

```
State A: no path yet (new visitor)            State B: path chosen (and returning visitors)
┌ hero: Beta · h1 · lede (start) ─────────┐    ┌ hero: Beta · h1 · lede (per path) ─────────┐
├ panel ──────────────────────────────────┤    ├ panel ─────────────────────────────────────┤
│ Where are you up to?                    │    │ ▌You're preparing for your first test Change│
│ ┌───────────────────┐┌─────────────────┐│    │ Which test are you getting ready for?       │
│ │ ──                ││ ──              ││    │ (•) Module 1  ( ) Module 2                  │
│ │ I'm getting ready ││ I've done a     ││    │ Pick what you find hard                     │
│ │ for my first test ││ test before     ││    │ …rows…                                      │
│ │ Pick the skills…  ││ Copy the faults…││    │ notes · status · Build my practice plan     │
│ └───────────────────┘└─────────────────┘│    │ results (when built)                        │
│ disclaimer                              │    │ disclaimer                                  │
└─────────────────────────────────────────┘    └─────────────────────────────────────────────┘

State C: "Change" pressed: State B with the path bar swapped back for the cards (current one marked).
```

- **Who sees what on load.** No saved state: State A. A saved `path`: State B on that path. Saved state from before this feature (no `path`, but entries or notes): State B on the **retest** path (design constraint). Saved state with nothing in it: State A.
- **Hydration and CLS.** The server can't know the path. Render the panel body only once saved state has loaded (keep the panel frame and the disclaimer so the page height barely moves), or render State A and accept the swap. Pick whichever keeps `e2e/budget.spec.js` CLS ≤ 0.05 on the phone run. Never render the full form first and then collapse it.
- **Print** hides the path cards and the path bar along with the form (CSS in §9).

---

## 3. Start choice

### Markup

```html
<div class="path-start" id="path-start" role="group" aria-labelledby="path-title">
  <h2 id="path-title" class="path-start__title">Where are you up to?</h2>
  <ul class="path-start__cards">
    <li>
      <button type="button" class="path-card" data-path="first" aria-current="true|undefined">
        <span class="path-card__title">I’m getting ready for my first test</span>
        <span class="path-card__text">Pick the skills you find hard. You don’t need a test report.</span>
      </button>
    </li>
    <li>
      <button type="button" class="path-card" data-path="retest">
        <span class="path-card__title">I’ve done a test before</span>
        <span class="path-card__text">Copy the faults from your test report.</span>
      </button>
    </li>
  </ul>
</div>
```

- It goes inside `.feedback-panel`, before `<form id="report-form">`, so print and the form's `noValidate` aren't affected.
- The first card comes first in source and on screen, since most people using this new path will be first-timers.
- The accessible name is the whole button text ("I'm getting ready for my first test Pick the skills you find hard…"). That's acceptable and helpful. Don't add `aria-label`.
- `aria-current="true"` goes only on the current path's card, and only in State C. In State A neither card has it.

### Why buttons, not radios

A radio group selects on arrow keys. If choosing a path also collapses the cards and swaps the form, a keyboard or screen reader user who arrows from card one to card two would switch path by accident. Choosing a path is an action that reveals new content, so a button is the honest role. Each card is a separate Tab stop (there are only two). This doesn't contradict "native radio patterns": radios stay for things that are true selections (module, struggle level).

### Layout

- Two columns when the panel has room (`auto-fit, minmax(min(100%, 17rem), 1fr)`), so they stack at phone width with no media query. Cards are equal height, at least 7.5rem, left aligned, on `--surface-0` inside the `--surface-1` panel (the same contrast as `.plan-item`).
- Title `--step-1` 600, sub-line `--step--1` muted. No icons and no orange: choosing a path isn't the page's primary action (the orange button stays "Build my practice plan").
- Hover: kerb border, `--white-a04` fill, and the rule grows from 2rem to 3.5rem and turns chalk. Current: chalk border, `--white-a06`, the long chalk rule. The focus ring is the global one with a 3px offset.

### The path bar (collapsed)

```html
<div class="path-bar">
  <p class="path-bar__text" id="path-bar-text" tabindex="-1">You’re preparing for your first test</p>
  <button type="button" class="button button--quiet">
    Change<span class="visually-hidden"> where you’re up to</span>
  </button>
</div>
```

| Path | Bar text |
|---|---|
| first | You’re preparing for your first test |
| retest | You’ve done a test before |

- The brief's "·" between the text and **Change** is spacing (`gap`), not a character, so screen readers don't read "dot" and the bar doesn't wrap on a stray glyph. On phones, Change wraps under the text (see the mockup in §7).
- A chalk 3px left rule on `--surface-0` echoes `.plan-item`, so it reads as "your choice" and not as a notice.
- While the cards are showing (State C), the bar is not rendered. The Change button has no `aria-expanded`: it leaves the page when the cards open, and focus moving to the current card is the feedback.

### What Change does

1. Hides the path bar and shows `.path-start` in its place, with the current card marked `aria-current="true"`.
2. Moves focus to the current path's card (`preventScroll: false` is fine: it's at the top of the panel).
3. Doesn't touch the module, entries, notes or a built plan. The form stays visible underneath.
4. Picking a card:
   - **Same path:** collapse to the bar and focus `#path-bar-text`. No status message, and the plan stays.
   - **Other path:** commit the path, collapse to the bar, hide results (as `changeModule` does), focus `#path-bar-text`, and set the status to the message below.
5. Escape does nothing special (it's not a dialog). Leaving the cards open is harmless: the form still works.

Status on switching path (in `#feedback-status`, polite):
- To first: "Showing the first-test checklist. Your answers for each path are kept separately."
- To retest: "Showing the test report checklist. Your entries for each path are kept separately."

---

## 4. Hero and section copy

One `h1` for every state, so the heading doesn't change under the reader and the font swap still doesn't re-wrap it (38 characters, shorter than today's 43):

**h1:** Get a practice plan for your bike test

| State | Lede (`.feedback-hero__lede`) |
|---|---|
| A (no path) | Tell us where you’re up to and get a plan of what to practise for Module 1 or Module 2. |
| first | Pick the skills you find hard and get a plan of what to practise before your Module 1 or Module 2 test. |
| retest | Copy the faults from your Module 1 or Module 2 report and get a practice plan that tackles the serious ones first. (unchanged) |

Update `metadata.title`/`description` only if they quote the old h1. The beta note is unchanged.

### First-path form copy

| Element | Copy |
|---|---|
| Module legend | Which test are you getting ready for? (retest keeps "Which test did you take?") |
| Checklist legend | Pick what you find hard |
| Checklist hint | Leave anything you’re happy with on “Fine”. The smaller text is how each skill is written on the test report. |
| Toggle (collapsed) | Show all areas ({n} more) |
| Toggle (expanded) | Show the most common areas only |
| Notes label | Anything else you’re worried about? <span>(optional)</span> |
| Notes placeholder | For example: “Nervous at big roundabouts” |
| Build button | Build my practice plan (same as retest: the action keeps its name) |
| Clear button | Clear saved plan |
| Clear confirm | Clear everything you’ve saved here, for both modules and both paths? |
| Clear done status | Saved plan cleared. |
| Validation (error) | Pick at least one area you find hard, or add a note. |
| Stale plan status | You’ve changed your answers. Select “Build my practice plan” to update the plan below. |
| Edit button (results) | Change my answers |
| Disclaimer | Use this as a practice aid alongside lessons with your instructor. It doesn’t replace their advice or the DVSA’s. Your answers are saved in this browser only. |

No photo step, no S/D key, and no column header row on this path (the segmented control labels itself).

---

## 5. Checklist row

### Markup (one per item)

```html
<fieldset class="struggle-row struggle-row--marked?" data-item="m2-junctions-observation" hidden?>
  <legend class="struggle-row__label">
    <span class="struggle-row__plain">Looking properly at junctions</span>
    <span class="struggle-row__report">Observation</span>
  </legend>
  <div class="struggle">
    <label class="struggle__option struggle__option--fine">
      <input type="radio" name="struggle-m2-junctions-observation" value="fine" checked /> Fine
    </label>
    <label class="struggle__option struggle__option--unsure">
      <input type="radio" name="struggle-m2-junctions-observation" value="unsure" /> A bit unsure
    </label>
    <label class="struggle__option struggle__option--struggling">
      <input type="radio" name="struggle-m2-junctions-observation" value="struggling" /> Really struggling
    </label>
  </div>
</fieldset>
```

- **Report label text:** `item.label` (inside a group the group heading already gives context, as in the retest rows). Fall back to `item.label` for the plain label if `item.plain` is missing.
- **Groups:** keep `groupItems()` and the existing `.report-group` wrapper and `.report-group__title`, exactly as on the retest path.
- **`struggle-row--marked`** when the value isn't `fine` (it mirrors `report-row--marked`).
- **Radio `name`:** prefix it with `struggle-`, so it never clashes with the module radios or retest fields. Give the module too (`struggle-mod2-…`) if both modules can ever be in the DOM.
- **Data:** checking "Fine" deletes the item from `struggles[module]`, so unselected still means fine in storage, as the design says.
- **"Shorter list":** `isRowHidden` works unchanged, with "marked" meaning unsure or struggling.

### Why a three-option radio group (and not two `aria-pressed` toggles)

- **One Tab stop per item.** There are up to 43 rows. Two toggles per row doubles the Tab stops to 86. A radio group gives one stop per row, with arrow keys to move between levels.
- **Mutual exclusion comes free.** Two `aria-pressed` buttons that switch each other off is a custom pattern that screen readers don't announce as exclusive. Radios are announced as "radio, 1 of 3, checked", which is exactly the meaning.
- **Fine is visible.** The design's "unselected means fine" becomes an explicit, checked **Fine** option. So there's always a visible way back to fine, and nobody wonders how to un-pick something. Storage is unchanged (fine = no entry).
- **Native fieldset/legend.** On entering the group, screen readers hear "Looking properly at junctions, Observation, group" and then the checked option. This matches the design's accessibility constraint ("native radio/fieldset patterns").
- **Gloves and thumbs.** Each option is the whole segment: the radio is stretched over it at `opacity: 0`, as in `.upload-box`. Segments are at least 44px tall on desktop and 48px (`--target-l`) on phones. Every segment is about 100px or wider at 375px, with 3px gaps. That's far above the WCAG 2.5.8 24px minimum and matches the site's glove note on `--target-l`.

The radio is invisible, so the label draws the focus ring with `:has(input:focus-visible)`, as `.upload-box` already does. **Add `.struggle__option` to the list of ring-drawing wrappers in DESIGN.md §2.8.**

**Legend layout.** The legend is floated so it becomes an ordinary grid item instead of sitting in the fieldset border. This was checked in Chromium at 1100px and 375px (the label column measured 312px at phone width). Check it in Safari and Firefox. If either misbehaves, fall back to `<div class="struggle-row" role="radiogroup" aria-labelledby="plain-{id} report-{id}">` with the same classes and spans (the spans become plain elements with ids). The CSS doesn't change.

### Visual states

| State | Look |
|---|---|
| Unchecked option | No fill, muted text |
| Hover | `--white-a06` fill, text colour |
| Fine (checked, default) | Quiet: `--white-a08` fill, `--white-a30` border, normal weight |
| A bit unsure (checked) | `--white-a12` fill, chalk border, 600 |
| Really struggling (checked) | Chalk fill, tarmac text, 600 (the same look as the Struggling badge) |
| Row with unsure or struggling | `.struggle-row--marked`: `--white-a06` row fill (as retest rows) |
| Forced colours | The checked option gets a 2px `Highlight` border |

The levels are told apart by fill strength and text weight, not by hue, so they work in greyscale and for colour-blind riders. Orange stays reserved for actions (DESIGN.md §2.1 rule 2), and red stays for real dangerous faults.

---

## 6. Plan (first path)

Heading: unchanged, `Your {Module 2} practice plan` (focus target, as today).

**Totals line** (`.skill-results__totals`, numbers in `<strong>`), which replaces the fault totals:

| Picked | Copy |
|---|---|
| s > 0, u > 0 | You picked **3 areas you’re really struggling with** and **2 you’re unsure about**. |
| s > 0, u = 0 | You picked **3 areas you’re really struggling with**. |
| s = 0, u > 0 | You picked **2 areas you’re unsure about**. |
| none (notes only) | You didn’t pick any areas, so your plan is built from your notes. |

Singular: "1 area you’re really struggling with", "1 you’re unsure about" (and "1 area you’re unsure about" when it stands alone). Use `plural(n, 'area')`.

**Intro line** (`.skill-results__intro`):
- With items: "The areas you’re struggling with come first. On the day, a {Module 2} pass allows up to {10} riding faults and no serious or dangerous faults."
- Only unsure: drop the first sentence.
- No items: just the pass-rule sentence.

**Status on build:** "Practice plan ready: {n} areas." (unchanged).

**Plan card** (`li.plan-item`, plus `plan-item--struggling` for struggling items):

```html
<div class="plan-item__head">
  <div>
    <h3>Junctions: Observation</h3>
    <p class="plan-item__plain">Looking properly at junctions</p>
  </div>
  <div class="plan-item__badges"><span class="badge badge--struggling">Struggling</span></div>
</div>
```

Badges: `<span class="badge badge--struggling">Struggling</span>` and `<span class="badge">Unsure</span>`. The rest of the card (looking for, drills, video, official guidance and overlay) is unchanged. Order: struggling items first, then unsure, each in report order.

**Copy as text (first path):**

```
My Module 2 practice plan
You picked 3 areas you’re really struggling with and 2 you’re unsure about.

1. Junctions: Observation (Struggling)
   Looking properly at junctions
   Looking for: …
   - drill …
   Video: …
```

The second line of each item is the plain label. The rest is as today. "My notes:" is unchanged.

---

## 7. Layout

### Desktop (panel 1040px)

```
┌ feedback-panel ───────────────────────────────────────────────────────────────┐
│ ▌You're preparing for your first test   Change                                 │
│ Which test are you getting ready for?                                          │
│ [(•) Module 1] [( ) Module 2]                                                  │
│ Pick what you find hard                                                        │
│ Leave anything you're happy with on "Fine". The smaller text is how …          │
│ ───────────────────────────────────────────────────────────────────────────── │
│ Looking properly at junctions          ┌──────┬──────────────┬───────────────┐ │
│ Observation                            │ Fine │ A bit unsure │█Really strugg.█│ │
│                                        └──────┴──────────────┴───────────────┘ │
│ Junctions                                                                      │
│   Slowing down early for junctions     [ Fine |[A bit unsure]| Really strug. ] │
│   Approach speed                                                               │
│ Show all areas (12 more)                                                       │
└───────────────────────────────────────────────────────────────────────────────┘
```

- No photo column on this path: the checklist spans the panel (don't render `.feedback-photo`, and drop the `.feedback-layout` two-column grid; render the fieldset directly).
- Row grid: label `1fr`, control `minmax(17rem, 26rem)`. At 26rem, "Really struggling" fits on one line at 0.88rem.

### Phone (375px)

```
┌ panel (12px page + 0.75rem panel padding) ┐
│ ▌You're preparing for your first test     │
│  Change                                   │
│ Which test are you getting ready for?     │
│ [(•) Module 1] [( ) Module 2]             │
│ Pick what you find hard                   │
│ Looking properly at junctions             │
│ Observation                               │
│ ┌─────────┬───────────┬──────────┐        │
│ │  Fine   │ A bit     │█Really  █│  48px  │
│ │         │ unsure    │█struggl.█│        │
│ └─────────┴───────────┴──────────┘        │
└───────────────────────────────────────────┘
```

- ≤520px: the row is one column, with the label above the control at full width. Segment labels may wrap to two centred lines, and that's fine at 48px tall.
- The start cards stack (the auto-fit grid). The first card's title wraps to two lines.

---

## 8. Focus and announcements

All moves go through the existing `focusRequest` effect, so they happen after render.

| Moment | Focus | Announcement |
|---|---|---|
| Path chosen from State A | `#path-bar-text` (`tabIndex=-1`, no visible ring: §9 CSS) | The focused text reads the choice back ("You're preparing for your first test"). Leave the status empty so it isn't read twice. Next Tab: Change, then the module radios. |
| Change pressed | The current path's card | None. The card reads with "current". |
| Same path picked again | `#path-bar-text` | None |
| Other path picked | `#path-bar-text` | Status: the switching message in §3 |
| Module changed (first path) | Stays on the radio | "Showing the Module 2 skills. Your answers for each module are kept separately." |
| Build with nothing picked and no notes | The checked "Fine" radio of the first visible row | Status (error): "Pick at least one area you find hard, or add a note." The fieldset gets `aria-invalid="true"` and `aria-describedby="checklist-hint feedback-status"`, as today. |
| Build succeeds | The results `h2` (scrolled into view), as today | "Practice plan ready: 5 areas." |
| "Change my answers" | The checked radio of the first visible row (`editPlan` focuses the first input in the checklist fieldset, as today) | None |
| "Show all areas" toggled | Stays on the toggle, as today | None |

Scrolling respects `prefers-reduced-motion` through `scrollToEl`, as today.

---

## 9. CSS

Paste the following into `src/styles/pages/test-plan.css`, after the checklist block (before `/* Notes, status and actions */`). The `@media print` additions can go inside the existing print block or stay as their own block as written. It uses existing tokens only, and `lint:css` passes: `Highlight` is a system colour keyword, not a raw value.

```css
/* ——— First test path: start choice ——— */
.path-start {
  margin: 0 0 var(--space-m);
}

.path-start__title {
  margin: 0 0 var(--space-xs);
  font-family: var(--font-body); /* an h2 at label size, like .feedback-photo__title */
  color: var(--text);
  font-size: var(--step-0);
  font-weight: 600;
}

.path-start__cards {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 17rem), 1fr));
  gap: var(--space-xs);
  margin: 0;
  padding: 0;
  list-style: none;
}

.path-card {
  display: grid;
  align-content: start;
  gap: var(--space-2xs);
  box-sizing: border-box;
  inline-size: 100%;
  block-size: 100%;
  min-block-size: 7.5rem;
  padding: var(--space-s) var(--space-s) var(--space-m);
  border: 1px solid var(--line);
  border-radius: var(--radius-m);
  background: var(--surface-0);
  color: var(--text);
  font: inherit;
  text-align: start;
  cursor: pointer;
  transition:
    border-color var(--dur-fast) ease,
    background var(--dur-fast) ease;

  &:focus-visible {
    outline-offset: 3px;
  }
}

/* The short chalk rule echoes the line under the home hero headline: a road marking. */
.path-card::before {
  content: '';
  inline-size: 2rem;
  block-size: 2px;
  margin-block-end: var(--space-3xs);
  background: var(--kerb);
  transition: inline-size var(--dur-base) var(--ease-out), background var(--dur-base) ease;
}

.path-card:hover {
  border-color: var(--kerb);
  background: var(--white-a04);
}

.path-card:hover::before,
.path-card[aria-current='true']::before {
  inline-size: 3.5rem;
  background: var(--text);
}

.path-card[aria-current='true'] {
  border-color: var(--text);
  background: var(--white-a06);
}

.path-card__title {
  font-size: var(--step-1);
  font-weight: 600;
  line-height: var(--leading-ui);
}

.path-card__text {
  color: var(--text-muted);
  font-size: var(--step--1);
  line-height: var(--leading-body);
}

/* The chosen path, collapsed: one line with a Change button. */
.path-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0 var(--space-xs);
  margin: 0 0 var(--space-m);
  padding: var(--space-3xs) var(--space-xs);
  border-inline-start: 3px solid var(--text);
  border-radius: 0 var(--radius-m) var(--radius-m) 0;
  background: var(--surface-0);
}

.path-bar__text {
  margin: 0;
  font-weight: 600;
}

.path-bar__text:focus {
  outline: none; /* focused by script only, to read the choice back; never by Tab */
}

/* ——— First test path: checklist rows ——— */
.struggle-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(17rem, 26rem);
  align-items: center;
  gap: var(--space-2xs) var(--space-s);
  min-inline-size: 0;
  margin: 0;
  padding: var(--space-2xs) var(--space-xs);
  border: 0;
  border-block-end: 1px solid var(--white-a07);
}

.struggle-row--marked {
  border-block-end-color: var(--line);
  background: var(--white-a06);
}

/* Floated so the legend lays out as a grid item, not in the fieldset's border. */
.struggle-row__label {
  float: inline-start;
  display: grid;
  gap: 0.1rem;
  inline-size: 100%;
  padding: 0;
}

.struggle-row__plain {
  font-size: 0.95rem;
  font-weight: 600;
  line-height: var(--leading-ui);
}

.struggle-row__report {
  color: var(--text-muted);
  font-size: var(--step--1);
  line-height: var(--leading-ui);
}

.report-group .struggle-row__label {
  padding-inline-start: 0.85rem;
}

/* Three joined options: Fine | A bit unsure | Really struggling. */
.struggle {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 3px;
  padding: 3px;
  border: 1px solid var(--white-a20);
  border-radius: var(--radius-m);
}

.struggle__option {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  min-block-size: var(--target-m);
  padding: var(--space-3xs) var(--space-2xs);
  border: 1px solid transparent;
  border-radius: var(--radius-s);
  color: var(--text-muted);
  font-size: 0.88rem;
  line-height: var(--leading-ui);
  text-align: center;
  cursor: pointer;
  transition:
    background var(--dur-fast) ease,
    border-color var(--dur-fast) ease,
    color var(--dur-fast) ease;
}

/* The radio fills its option and is invisible, so the option draws the ring (as .upload-box does). */
.struggle__option input {
  position: absolute;
  inset: 0;
  inline-size: 100%;
  block-size: 100%;
  margin: 0;
  opacity: 0;
  cursor: pointer;
}

.struggle__option:has(input:focus-visible) {
  outline: 2px solid var(--focus-ring);
  outline-offset: 2px;
}

.struggle__option:hover {
  background: var(--white-a06);
  color: var(--text);
}

.struggle__option:has(input:checked) {
  border-color: var(--text);
  background: var(--white-a12);
  color: var(--text);
  font-weight: 600;
}

/* "Fine" is the default, so its checked state stays quiet. */
.struggle__option--fine:has(input:checked) {
  border-color: var(--white-a30);
  background: var(--white-a08);
  font-weight: 400;
}

/* "Really struggling" inverts, matching the Struggling badge. */
.struggle__option--struggling:has(input:checked) {
  background: var(--text);
  color: var(--surface-0);
}

@media (max-width: 520px) {
  .struggle-row {
    grid-template-columns: minmax(0, 1fr);
    padding: var(--space-xs) 0.4rem;
  }

  .report-group .struggle-row__label {
    padding-inline-start: 0.5rem;
  }

  .struggle__option {
    min-block-size: var(--target-l);
  }
}

@media (forced-colors: active) {
  .struggle__option:has(input:checked) {
    border: 2px solid Highlight;
  }
}

/* ——— First test path: plan ——— */
.plan-item--struggling {
  border-inline-start-color: var(--text);
}

.plan-item__plain {
  margin: 0.15rem 0 0;
  color: var(--text-muted);
  font-size: var(--step--1);
}

@media print {
  .path-start,
  .path-bar {
    display: none !important;
  }

  .plan-item__plain {
    color: var(--black);
  }

  .plan-item--struggling {
    border-inline-start-color: var(--black);
  }
}
```

Add this to `src/styles/components/badge.css`, after `.badge--success` and **before** the `@media print` block (so print's black outline still wins):

```css
/* First-test plan: "Struggling". Tarmac on chalk 16.0:1. */
.badge--struggling {
  background: var(--text);
  color: var(--surface-0);
}
```

Update DESIGN.md as part of the build: §3 Badge (add `--struggling`), §2.8 (`.struggle__option` draws its own ring), and the `/pass-plan/` row in §1 (the two paths).

---

## 10. Checks for the developer

- `e2e/budget.spec.js` clicks "Build my practice plan" straight away. It now has to choose a path first (or seed `path` in storage).
- Visual baselines for `/pass-plan/` change: State A is the new first view. Re-record them on purpose (DESIGN.md §5.3).
- axe: each `.struggle-row` fieldset has a legend, and each radio has a visible label. Check that nothing relies on colour alone (§5 states).
- Keyboard pass: Tab to a card, then Enter, and focus is on the bar. Tab → Change → Enter, and focus is on the current card. In the checklist, Tab moves row to row and arrows change the level.
- Plain labels live in `src/lib/test-feedback-data.js` (`plain`, all 59 items, placeholder copy for Dan to review).
