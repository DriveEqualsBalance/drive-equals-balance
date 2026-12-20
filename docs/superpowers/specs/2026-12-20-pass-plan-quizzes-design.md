# Pass Plan quizzes — design

Date: 2026-12-20. Approved in conversation ("this plan sounds good, build it").

## Intent

Riders should show they took in each area of their Pass Plan, not just click through it. Each area gets a
quiz that unlocks once its video has been watched and all its guidance opened. When every area is done
and every area quiz passed, a final quiz covers the whole plan.

## Goals

- A seeded bank of questions for every report area (59 areas: 16 Module 1, 43 Module 2), written from
  the material the site already has for that area: what the examiner looks for, how to practise, the
  linked official guidance (DT1 examiner guidance, the DVSA test result guide, the Highway Code, the
  national riding standard) and the area's video topic.
- An area quiz is 10 questions drawn at random from that area's bank. 8 of 10 passes. A failed quiz can
  be retaken straight away with a fresh draw.
- A final quiz once everything else in the plan is done: 3 questions per area, at least 10 and at most
  40, the same 80% pass mark.
- Quiz passes count towards progress (the area's "n of m done", the plan's percentage, Carry on, the
  members area's Next up).

## Non-goals

- Editing questions in an admin screen. The bank is a reviewed file in the repo.
- Timed quizzes, leaderboards, certificates.
- Server-side enforcement of the unlock rule (see Constraints).

## Decisions

- **Bank size (my call, offered as the recommendation; the user approved the plan without picking):**
  each area's bank is sized to its material, at least 20 and at most 50 questions. Areas that overlap
  (the three Signals items, the five Junctions items, the shared Module 1 / Module 2 controls…) share
  questions: a question lists every area it belongs to, and an area's bank is every question that
  lists it. So every area has at least 20 questions to draw 10 from, without the thin areas padding
  out to 50 with near-repeats.
- **Format:** one question at a time, four options, one correct. After each answer the rider sees
  whether it was right, the right answer, a one-line explanation and the guidance it comes from.
- **Answers are checked on the server.** The browser gets the prompt and options only; the answer key
  never reaches it. Each answer is sent as it's given (`POST …/answers`), and the server replies with
  whether it was right and why.
- **Seeding:** the bank is a JSON file embedded in the Go binary (`backend/internal/quiz/questions.json`).
  `go run . seed-quiz` upserts it into `quiz_questions` and deletes questions no longer in the file. The
  API build runs it after `migrate`, so every deploy has the current bank; development seeds it on start
  when the table is empty. Questions are validated at seed time (four distinct options, a valid answer,
  known area ids, every area at least 20 questions) and by a Go test.
- **Attempts** are stored per member in `quiz_attempts` (the questions drawn, the answers, score, passed),
  deleted with the account's data and by the orphan cleanup.
- **Progress keys:** a passed area quiz adds `q:<area id>` to the plan's `done` list, the final quiz
  `q:final`, so passes sync between devices with the rest of the plan and every progress count already
  built on `done` includes them.

## Constraints

- Unlocking is checked in the browser: which videos and guidance count is worked out there, and the
  saved plan is opaque to Go. Skipping the unlock only affects the rider's own practice, so the server
  checks that the area exists, not that it's unlocked.
- Member pages run under a strict CSP; quiz pages live under `/pass-plan/`, which has none, like the
  rest of the planner.
- Migrations must be additive (the previous deployment keeps serving until the new one is live).

## Pages

- An area's page (`/pass-plan/<area>/`) gets a Quiz section after the guidance: locked ("Watch the video
  and open the guidance to unlock the quiz", with what's left), ready ("Take the quiz"), or passed
  ("Passed 9/10", with "Take it again").
- `/pass-plan/<area>/quiz/`: the area quiz. `/pass-plan/final-quiz/`: the final quiz.
- The list's Carry on leads to an area's quiz when that's the next step, then to the final quiz.

## Left to the builder

Question wording and the per-area bank sizes within 20–50; the exact quiz page layout, following the
step pages' styles.
