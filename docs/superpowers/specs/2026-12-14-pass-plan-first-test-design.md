# Pass Plan: a path for riders before their first test

Status: approved 2026-12-14 · Page: `/pass-plan/` (`src/components/TestPlanner.jsx`)

## Why

The Pass Plan only helps riders who already have a test report to copy. Riders getting ready for their first Mod 1 or Mod 2 test should get a practice plan too. They don't have fault counts, but they do know what they find hard.

## What the rider sees

1. **Start choice.** The page opens on two large choice cards:
   - "I'm getting ready for my first test"
   - "I've done a test before"

   The choice is saved, so a returning rider lands back on their path. A "Change" control near the top switches paths. Each path keeps its own entries.
2. **"I've done a test before"** is today's flow, unchanged: module, optional report photo, riding-fault counts and S/D per report box, notes, and "Build my practice plan".
3. **"Getting ready for my first test":**
   - **Module:** the same Module 1 / Module 2 choice.
   - **Checklist:** the same report items, in the report's groups, but each shown with a **plain-English label** (e.g. "Junctions: Observation" becomes "Looking properly at junctions"). Each item has a two-level choice:
     - "A bit unsure"
     - "Really struggling"
     - Unselected (the default) means fine.
   - **Shorter list:** a common-items-first view with "Show all", like today.
   - **Notes:** the same optional box.
   - **Plan:** "Build my practice plan" gives the same plan cards: what the examiner looks for, drills, the video card and Official guidance with the gov.uk overlay.
     - Order: "Really struggling" items first, then "A bit unsure", each in report order.
     - Badges: "Struggling" / "Unsure" instead of fault counts.
     - The intro line describes what they chose, not faults.
   - **No photo step** on this path.

## Approaches considered

- **A. The same report items with plain-English labels.** Every pick maps to an existing item, so the advice, videos and gov.uk sources all carry over, and practice matches what examiners mark. The cost is writing 59 plain labels. **Chosen.**
- **B. A short separate list of 10–12 broad areas, each mapped to several items.** Friendlier, but less targeted, and it needs new content and mapping. Not chosen.

## Constraints

- **Leave the returning-rider flow and its saved plans alone.** Existing plans in `localStorage['deb.testFeedback.v1']` must still load, and land on the "done a test before" path.
- **Plain labels** sit beside the report labels in `src/lib/test-feedback-data.js`, as a new optional field on `ReportItem`. They are placeholder copy for Dan to review, like the rest of the advice. The report label stays the item's identity and is still what the plan card heading, "Your test report" link and copied text use. The plain label may be shown alongside it.
- **Accessibility:** use the site's dark-page components and DESIGN.md tokens, the native radio/fieldset patterns already used on the page (choices, chips), 44px+ targets, and focus moved to new content when it appears, as today.
- **Print and "Copy as text"** work for both paths.
- **No new dependencies, and no analytics.**

## Left to the builders

- **Designer:** the visual design of the start cards, the "Change" control and the struggling-level control; the 59 plain labels; and the badge and intro wording.
- **Developer:**
  - the state shape (e.g. `path: 'first' | 'retest'` plus `struggles: { mod1, mod2 }` per item);
  - the migration of saved state;
  - wiring and tests.
