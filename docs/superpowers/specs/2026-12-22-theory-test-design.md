# Practice theory test (Alpha)

## Why

Riders must pass the motorcycle theory test before their practical tests, so it is the earliest
point at which Drive Equals Balance can help them. The aim is a practice test that feels as close
to the real one as we can make it with our own content, tried out by the alpha group first.

## What the real test is (GOV.UK, checked 2026-12-22)

- **Part 1, multiple choice:** 50 questions in 57 minutes; 43 to pass. A practice question
  comes first, to get used to the screens. Questions can be flagged, and any answer can be
  reviewed and changed at any time. You can finish once every question is answered, without
  using the full 57 minutes. Three of the questions are about a short silent riding video that
  can be replayed.
- **Part 2, hazard perception:** 14 clips with 15 developing hazards (one clip has two); each
  hazard scores 0 to 5 depending on how early it's spotted; 44 out of 75 to pass. Clicking
  continuously or in a pattern scores 0 for that clip. A clip can't be paused, rewound or
  watched again.

## Goals

1. **Part 1 now:** a timed 50-question mock test on our own question bank, behaving like the real
   test screens, with results only at the end.
2. **One hazard perception clip now,** made as a 3D scene that runs in the browser, so Craig can
   judge whether generated clips are good enough before we make 14.

## Non-goals

- DVSA's licensed questions or clips. Every question is written by us; none is copied from DVSA
  revision material or from other revision sites.
- The full 14-clip hazard perception test, and saving hazard scores to the account (after the
  trial clip is approved).
- The 3 video questions in Part 1 (they come once 3D scenes exist; until then all 50 come from
  the bank).
- An admin page (as decided for the alpha group).

## Anti-goals

- Showing whether an answer is right during the test. The real test doesn't.
- A clock that resets on refresh, or answers lost on refresh.
- Questions that teach something wrong. Each has a source and an explanation, and Dan reviews
  the bank before the test opens beyond the alpha group.

## Approaches considered

- **A. A new `theory` package with its own tables and endpoints (chosen).** The rules differ from
  the Pass Plan quizzes in every way that matters: a deadline, flags, changeable answers, marking
  only at the end, scores per topic. Keeping it apart means the quizzes don't change at all.
- **B. Reuse the quiz tables and endpoints with a `theory` scope.** Less new code, but the quiz
  API reveals the answer on each submission and fixes answers once given; bending it would add
  special cases to working code.
- **C. Everything in the browser.** Questions and answers shipped with the page and marked there.
  No backend work, but the answer key is public, nothing is saved to the account, and the clock
  is whatever the browser says.

For the hazard clip: a **three.js scene driven by a script** (Craig chose this over a driving
simulator or AI video). The hazard timing is part of the scene's script, so the scoring window is
exact and nobody has to mark the clip.

## Part 1: multiple-choice mock test

### Where it lives

- Page: `/theory-test/` in the `(tools)` group, static, signed-in members only, using the course
  pages' pattern: `useAlpha()` decides; non-testers get the "isn't open yet" screen; the page is
  `noindex` while Alpha.
- Member sidebar: a **Theory test** entry with an Alpha badge, shown only to the alpha group
  (`stage: 'alpha'`, the same rule as courses).

### The 14 topics (DVSA's topic names; ids are ours)

`alertness`, `attitude`, `safety-motorcycle` (Safety and your motorcycle), `safety-margins`,
`hazard-awareness`, `vulnerable-road-users`, `other-vehicles` (Other types of vehicle),
`road-conditions` (Road conditions and motorcycle handling), `motorway-rules`, `rules-of-the-road`,
`signs` (Road and traffic signs), `documents` (Essential documents), `incidents` (Incidents,
accidents and emergencies), `loading` (Motorcycle loading).

### Question bank

- JSON files in `backend/internal/theory/bank/<topic>.json`, embedded in the Go binary and
  upserted by `go run . seed-theory`, which the API build runs after `seed-quiz` (vercel.json).
- Each question: `id`, `topic`, `q`, `a` (exactly 4 options, the correct one first, shuffled per
  attempt as in the quizzes), `why`, `src` (Highway Code rule number, Know Your Traffic Signs, or
  The Official DVSA Guide to Riding), and optional `sign` (an image file name).
- Validation as in the quizzes: unique ids, 4 distinct options, a known topic, and **20 to 40
  questions per topic**. The first bank is about 25 per topic (about 350 questions), written by
  Claude in our own words from the Highway Code, Know Your Traffic Signs and riding knowledge.
- Sign questions show a GOV.UK traffic sign image (free to reuse, credited "Crown copyright"),
  stored in `public/theory/signs/`. Craig OKs the download in principle with this design; the
  exact files and sizes are listed to him before they are fetched. If the images can't be had,
  sign questions describe the sign in words and `sign` is added later.
- The practice question is a fixed question kept apart from the bank, so it never repeats in the
  test. *(Builder's call.)*

### Drawing a test

50 questions, spread across all 14 topics as evenly as possible (3 or 4 each), no repeats within a
test, order shuffled. Questions a member saw in their last finished test are drawn only if a topic
runs out.

### Test flow (what the rider sees)

1. **Start screen:** the rules (50 questions, 57 minutes, 43 to pass, flag and review), and
   **Start practice question**. If a test is in progress, **Carry on** instead, plus **Start a new
   test**.
2. **Practice question:** one unscored question with the same screen, then **Start the test**.
   The clock starts when the server creates the attempt, at this point.
3. **Question screen:** "Question 12 of 50", the time left (mm:ss), the question, an optional sign
   image, 4 answers as large selectable rows, **Flag**, **Previous**, **Next**, **Review**. Every
   change of answer or flag is saved to the server straight away; a save failure shows a retry
   message and keeps the choice on screen.
4. **Review screen:** a grid of 1 to 50 marked answered, unanswered and flagged; **Review all**,
   **Review flagged**, **Review unanswered** step through just those; **Finish test**.
5. **Finishing:** allowed only when every question is answered, as in the real test, unless time
   has run out. When the clock reaches 0, the test is finished automatically with the answers saved
   so far; unanswered questions count as wrong.
6. **Results:** pass or fail, score out of 50 against 43, a score for each topic (weakest first),
   then every question with the member's answer, the right answer, the explanation and source.
   The latest result stays available from the start screen.

### Backend

- Tables (ent schemas plus an Atlas migration): `theory_questions` (bank) and `theory_attempts`
  (`id`, `user_id`, `questions`, `answers` question to shown choice, `flags`, `started_at`,
  `deadline`, `finished_at`, `score`, `topic_scores`). `questions` keeps a copy of each question
  as shown (topic, prompt, options in shown order, sign, explanation, source and the shown index
  of the right answer), so a result never changes when Dan later rewords or removes a question.
  *(Builder's call, confirmed in review.)*
- Deleting a member's data (`DELETE /api/account/data`) also deletes their theory attempts.
- A member has at most one unfinished attempt; starting a new test deletes it. Finished attempts
  are kept.
- Endpoints (all need a session):
  - `POST /api/theory/attempts`: start; 201 with id, deadline, server time and the 50 questions
    (options shuffled for this attempt, no answers).
  - `GET /api/theory/attempts/current`: the unfinished attempt with saved answers and flags, or 404.
  - `PUT /api/theory/attempts/{id}/answers/{question}`: `{"choice": 0-3 | null, "flagged": bool}`;
    204. 409 `test_over` after the deadline (plus 30 seconds' grace) or once finished.
  - `POST /api/theory/attempts/{id}/finish`: marks and returns the results; 409 `unanswered` if
    answers are missing and the deadline hasn't passed. Finishing an attempt that's past its
    deadline marks it with what was saved.
  - `GET /api/theory/attempts/latest`: the latest finished result, or 404.
- The answer key never leaves the server before finishing. The alpha role is not checked here
  (display only, as for courses).
- The stub server (`internal/stub`) and the e2e mock API (`e2e/mock-api.mjs`) get the same
  endpoints, drawing from the real bank, as they do for quizzes.

## Part 2: one hazard perception clip (trial)

- Page: `/theory-test/hazard-perception/`, Alpha and signed-in like Part 1, reached from the
  theory test start screen.
- **The scene:** about 60 seconds from a rider's view, riding at about 25 mph along a UK town road
  (left-hand traffic, white centre line, give-way markings, kerbs, pavements, houses and shops,
  parked cars, some oncoming traffic). The developing hazard: a car waiting at a side road on the
  left creeps forward, then pulls out ahead. Early clues come first: the car's front edging past
  the give-way line, then its wheels turning.
- **Look:** clean, low-poly shapes built in code (no downloaded 3D models), daylight, a 16:9
  frame. It's expected to look like a simple game.
- **Determinism:** the scene is a function of clip time, so it plays the same every time and the
  hazard's scoring window is a pair of numbers in the scene's script.
- **Player rules, as in the real test:** an instructions screen, then the clip plays with no
  controls; a click, tap or Space press anywhere is a response and shows a small flag along the
  bottom. It can't be paused, rewound or replayed during the attempt. If the page is hidden mid-clip
  the attempt is void, with an option to start again.
- **Scoring:** the window splits into 5 equal parts scoring 5, 4, 3, 2, 1 by when the first click
  in it lands; no click in it scores 0. A clip scores 0 if there are more than 3 responses in any
  2 seconds or more than 12 in total ("clicked too often"). This is a pure function with unit tests.
- **Result:** the score out of 5, then a replay with the scoring window drawn on a timeline and the
  member's clicks marked on it.
- Not saved to the account in the trial.
- New dependency: `three`.

## Order of work

1. Part 1 backend, bank format, a starter bank that meets the validation, and endpoints.
2. Part 1 pages, nav entry and tests.
3. The rest of the bank (to about 25 per topic).
4. The hazard perception trial clip and player.

Craig tests the clip; if he approves the look, a follow-up designs the full 14-clip test.

## Left to the builder

- Component and file structure, styling within the existing tokens (`npm run lint:css`).
- Exact wording of instructions and errors, following the site's existing copy style.
- The scene's geometry, colours and camera, within the constraints above.
