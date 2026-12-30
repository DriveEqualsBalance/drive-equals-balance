# CBT Element B1: interactive controls lesson

Source: Dan's "CBT Development Brief V7.1" (30 December 2026), Phase 2A. This is the first slice only. It stops at a review by Dan and Craig before anything else in the brief is built.

## Goal

Someone who has never ridden can find each control on a geared 125cc motorcycle, see what it does, understand the clutch, answer questions without help, and get the ones they miss back later as different questions.

## Decisions

- **A learning engine of its own.** `backend/internal/cbt` has one framework id, `DVSA_CBT_GB`, its own objectives, questions and two tables (`cbt_rounds`, `cbt_explored`). The course's other lessons still share areas and progress with the Pass Plan; these don't.
- **Only answers are stored.** Statuses and review dates are worked out from the history, so the rules can change without rewriting anyone's record.
- **Knowledge isn't riding.** Every objective says `not_assessed` for the practical side, and no answer can change it.
- **Content and marking share one file.** The page and the API both read `curriculum.json`. Answers are in `bank.json`, on the server only.
- **Inline SVG and CSS, no animation library.** Sharp at any size, easy to make accessible, nothing extra to download.
- **A separate page** at `/courses/cbt/cbt-controls/explore/`, so lesson B.1, its video and its saved progress don't change.
- **Alpha only**, though the CBT course is Beta: `explore.stage` in `courses-cbt.js`. Everyone else sees the lesson as it was.

## Rules

- A round is five questions on different objectives: missed, then due, then new, then the rest; the variation seen least.
- Missed twice running: the teaching again, with a video where Dan has one. Three times: it goes on the plan, with a nudge to ask the instructor.
- Reviews after 1, 3, 7, 14 and 30 days, counted in London days. Recalled on three different days: remembered. This is our design, not DVSA's.
- The ten-position clutch is Dan's teaching model, labelled as such. It isn't a measurement.
- `instructorApproved` in `curriculum.json` is false until Dan approves an objective; until all are, the page says it's a draft.

## Not in this slice

The start-up and moving-off simulators, side and other views, scooters, B2 to B5 and other elements, a CBT Pass Plan, instructor sign-off and dashboards, and `B1-K15` (geared and automatic differences).
