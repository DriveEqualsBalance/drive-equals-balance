# Practice Theory Test (Alpha) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A timed 50-question motorcycle theory mock test on our own question bank, plus one 3D hazard perception trial clip, both for the alpha group.

**Architecture:** A new Go package `internal/theory` holds the embedded bank and the draw and marking rules. New `theory_questions` and `theory_attempts` tables, and `/api/theory/...` endpoints, keep the answer key on the server until the test is finished. A static Next page drives the test screens from saved server state. The hazard clip is a three.js scene that is a pure function of clip time, scored by a pure JS function.

**Tech Stack:** Go (ent, Atlas migrations via `cmd/migrategen`), Next.js 16 App Router (static `(tools)` pages, client components), Playwright, three.js (new).

**Spec:** `docs/superpowers/specs/2026-12-22-theory-test-design.md`

## Global Constraints

- 50 questions, 57 minutes, pass mark 43; 14 topics with the ids in the spec; 4 options per question, correct option first in the bank.
- 20 to 40 questions per topic (validation); aim for about 25 each (about 350).
- Questions are written in our own words; never copied from DVSA revision material or revision sites. Each has `why` and `src`.
- Sign images come only from GOV.UK traffic sign images, credited "Crown copyright", in `public/theory/signs/`. List exact files and sizes to Craig and wait for his OK before downloading.
- The answer key never leaves the server before finishing. The alpha role is not checked by the backend.
- Answers can be saved until the deadline plus 30 seconds' grace.
- Hazard scoring: 5 equal bands of the window score 5 to 1 by the first click in the window; 0 if more than 3 responses in any 2 seconds or more than 12 in total.
- Theory pages are Alpha: hidden from non-testers via `useAlpha()`, "isn't open yet" screen otherwise, `noindex`.
- CSS uses tokens only (`npm run lint:css`). Read the relevant guide in `node_modules/next/dist/docs/` before using a Next API (AGENTS.md).
- Don't commit unless Craig asks. Never commit `.env.local`, `backend/.env.local` or `media-source/`. Don't run seed or migrate against Craig's dev database.

## Review Focus

1. Refresh or close mid-test: reopening resumes the same attempt with saved answers, flags and the server's remaining time (Task 6 e2e "resumes after reload").
2. The clock runs out while the tab is hidden or offline: on return the test finishes with saved answers, and saves after the deadline get 409 `test_over`, which leads to the results (Task 4 `TestTheoryDeadline`, Task 6 e2e "finishes when time is up").
3. Fast answer changes: saves for one question go in order, so the last choice wins (Task 6 e2e "last choice wins").
4. A new test started in another tab: the old attempt has gone (404), and the page says so and offers the new one (Task 4 `TestTheoryStartReplaces`, Task 6 e2e).
5. Hazard clip: a click on the instructions screen doesn't count, and hiding the page mid-clip voids the attempt (Task 7 unit and e2e tests).

---

### Task 1: The `theory` package: bank format, validation, draw and marking

**Files:**
- Create: `backend/internal/theory/theory.go`, `backend/internal/theory/topics.go`, `backend/internal/theory/theory_test.go`
- Create: `backend/internal/theory/bank/` (filled in Task 2; this task's tests use in-memory fixtures)

**Interfaces:**
- Consumes: `quiz.Shuffle(attemptID, questionID string, n int) []int` and `quiz.Options` (4) from `internal/quiz`.
- Produces:
  - `const Size = 50`, `const PassMark = 43`, `const Duration = 57 * time.Minute`, `const Grace = 30 * time.Second`, `MinPerTopic = 20`, `MaxPerTopic = 40`
  - `type Topic struct{ ID, Title string }`; `func Topics() []Topic` (the 14, in the spec's order); `func IsTopic(id string) bool`
  - `type Question struct{ ID string \`json:"id"\`; Topic string \`json:"topic"\`; Prompt string \`json:"q"\`; Options []string \`json:"a"\`; Explain string \`json:"why"\`; Source string \`json:"src"\`; Sign string \`json:"sign,omitempty"\` }`
  - `func Bank() ([]Question, error)` (reads `bank/*.json`, rejects unknown fields, validates)
  - `func Validate(qs []Question) error`
  - `type Shown struct{ ID, Topic, Prompt string; Options []string; Sign string; Answer int; Explain, Source string }` with JSON tags `id, topic, prompt, options, sign, answer, explain, source`
  - `func Present(attemptID string, q Question) Shown` (options in this attempt's order, `Answer` = shown index of `Options[0]`)
  - `func Draw(pool map[string][]Question, avoid map[string]bool, rng *rand.Rand) []Question`
  - `type TopicScore struct{ Topic string \`json:"topic"\`; Right int \`json:"right"\`; Total int \`json:"total"\` }`
  - `func Mark(qs []Shown, answers map[string]int) (score int, topics []TopicScore)` (topics in `Topics()` order, only those asked)

- [ ] **Step 1: Write the failing tests** in `theory_test.go`:
  - `TestTopics`: `len(Topics()) == 14`; ids exactly `alertness, attitude, safety-motorcycle, safety-margins, hazard-awareness, vulnerable-road-users, other-vehicles, road-conditions, motorway-rules, rules-of-the-road, signs, documents, incidents, loading`.
  - `TestValidate`: a fixture of 20 valid questions per topic passes. Each of these fails: a duplicate id, 3 options, two equal options (case- and space-insensitive), an unknown topic, an empty `why`, an empty `src`, 19 questions in one topic, 41 in one topic, and a `sign` that isn't a plain file name (contains `/` or `..`).
  - `TestDraw`: with 20 per topic, `Draw` returns 50 distinct questions; every topic has 3 or 4 of them; exactly 8 topics have 4. With `avoid` holding 17 of a topic's 20, that topic's picks still come from the 3 not avoided. With `avoid` holding all 20, it still gets its 3 or 4 (avoid is a preference, not a rule).
  - `TestPresent`: `Present(id, q).Options[Present(id, q).Answer] == q.Options[0]`; same result for the same attempt id; the 4 options are a permutation of `q.Options`.
  - `TestMark`: 50 shown questions, answers right for 43 → score 43; a missing answer counts wrong; topic totals sum to 50; topics are listed in `Topics()` order.
- [ ] **Step 2: Run** `cd backend && go test ./internal/theory/` → FAIL (package doesn't build).
- [ ] **Step 3: Implement** `topics.go` and `theory.go`. `Bank` mirrors `quiz.Bank` (embed `bank/*.json`, `DisallowUnknownFields`, sorted file names). `Draw`: shuffle the topics, give the first 8 four questions and the rest three; within a topic prefer questions not in `avoid`, both groups shuffled; then shuffle the 50.
- [ ] **Step 4: Run** `go test -race ./internal/theory/` → PASS. `Bank()` is not tested here; it's tested in Task 2 once the bank exists.

### Task 2: The question bank and sign images

**Files:**
- Create: `backend/internal/theory/bank/<topic id>.json` (14 files)
- Create: `public/theory/signs/*` (GOV.UK images)
- Create: `public/theory/signs/CREDITS.md` (source page and "Crown copyright")
- Modify: `backend/internal/theory/theory_test.go`

**Interfaces:**
- Consumes: `Question` and `Validate` from Task 1.
- Produces: a valid embedded bank; `sign` values are file names under `public/theory/signs/`.

- [ ] **Step 1: Write the failing test** `TestBank`: `Bank()` returns no error. Every topic has 20 to 40 questions. Every question with `sign` names a file that exists in `../../../public/theory/signs/`. Ids are `<prefix>-NNN`, with a fixed prefix per topic file.
- [ ] **Step 2: Run** `go test ./internal/theory/ -run TestBank` → FAIL (no bank files).
- [ ] **Step 3: Write 13 topic files** (every topic except `signs`), about 25 questions each. Write them in our own words from the Highway Code (cite the rule number in `src`, e.g. "The Highway Code, rule 126"), Know Your Traffic Signs, and The Official DVSA Guide to Riding (cite as "Riding: the essential skills"). The right option goes first. Wrong options must be plausible and clearly wrong, with no "all of the above". Each `why` is one or two sentences. Check every stopping distance, speed limit and legal fact against the Highway Code text on GOV.UK.
- [ ] **Step 4: Sign images: list, ask, then download.** Choose about 30 signs for the `signs` topic: warning, regulatory, motorway, direction, road markings and signals. For each, find its image on GOV.UK traffic sign images and list file name, URL and size to Craig. **Stop and wait for his OK.** Then download them to `public/theory/signs/` and write `CREDITS.md`.
- [ ] **Step 5: Write `signs.json`** (about 25 questions; most use `sign`).
- [ ] **Step 6: Run** `go test -race ./internal/theory/` → PASS.

### Task 3: Tables, migration and the `seed-theory` command

**Files:**
- Create: `backend/ent/schema/theory_question.go`, `backend/ent/schema/theory_attempt.go`
- Generate: `backend/ent/...` (`go generate ./ent`), `backend/migrations/<ts>_theory_test.sql`, `atlas.sum`
- Modify: `backend/real.go`, `backend/main.go` (doc comment), `backend/README.md`, `vercel.json` (build command: `... && go run . seed-quiz && go run . seed-theory && go build ...`)
- Create: `backend/internal/server/theory_handlers.go` (only `SeedTheory` in this task)
- Test: `backend/internal/server/theory_test.go`

**Interfaces:**
- Produces:
  - `theory_questions`: `id` text PK, `topic` text, `prompt` text, `options` jsonb, `explain` text, `source` text, `sign` text (default ""), `updated_at` timestamptz.
  - `theory_attempts`: `id` text PK, `user_id` text, `questions` jsonb (`[]theory.Shown`, immutable), `answers` jsonb (`map[string]int`), `flags` jsonb (`[]string`), `started_at`, `deadline` timestamptz, `finished_at` nullable, `score` int default 0, `topic_scores` jsonb (`[]theory.TopicScore`, nullable); index (`user_id`, `finished_at`).
  - `func (s *Server) SeedTheory(ctx context.Context) (int, error)`, the same as `SeedQuiz`: upsert, then delete questions no longer in the bank.
  - Command `go run . seed-theory`.

- [ ] **Step 1: Write the failing test** `TestSeedTheory`: seeding into the test DB returns `len(bank)`. Rows match the bank. A row whose id isn't in the bank is deleted on the next seed.
- [ ] **Step 2: Run** `go test ./internal/server/ -run TestSeedTheory` → FAIL.
- [ ] **Step 3: Write the schemas**, modelled on `quiz_question.go` and `quiz_attempt.go`; no foreign key on `user_id`. Then run `go generate ./ent` and `go run ./cmd/migrategen theory_test`, and read the generated SQL. Add `SeedTheory` and the `seed-theory` subcommand next to `seed-quiz` in `real.go`. Update the test DB setup in `main_test.go` if it builds tables by hand.
- [ ] **Step 4: Run** `npm run test:api` → PASS.

### Task 4: Theory endpoints and account deletion

**Files:**
- Modify: `backend/internal/server/theory_handlers.go`, `backend/internal/api/routes.go`, `backend/internal/api/shapes.go`, `backend/internal/server/account_handlers.go` (delete theory attempts with the member's data), `docs/specs/members-api.md`
- Test: `backend/internal/server/theory_test.go`

**Interfaces:**
- Consumes: Tasks 1 and 3.
- Produces (routes; all `Access: Session`):
  - `POST /api/theory/attempts` → 201 `api.TheoryAttempt`
  - `GET /api/theory/attempts/current` → 200 `api.TheoryAttempt` or 404
  - `PUT /api/theory/attempts/{id}/answers/{question}` body `{"choice": 0-3|null, "flagged": bool}` → 204; 404 if not this member's attempt; 400 for an unknown question or bad choice; 409 `test_over` if finished or past deadline + grace
  - `POST /api/theory/attempts/{id}/finish` → 200 `api.TheoryResult`; 409 `unanswered` if answers are missing and `now < deadline`; finishing a finished attempt returns its result again
  - `GET /api/theory/attempts/latest` → 200 `api.TheoryResult` or 404
  - Shapes:
    - `TheoryQuestion{ID, Topic, Prompt, Options, Sign}`, JSON `id, topic, prompt, options, sign` (omitempty).
    - `TheoryAttempt{ID, StartedAt, Deadline, Now time.Time; PassMark int; Questions []TheoryQuestion; Answers map[string]int; Flags []string}`, JSON camelCase.
    - `TheoryResult{ID string; Score, Total, PassMark int; Passed, TimedOut bool; FinishedAt time.Time; Topics []theory.TopicScore; Questions []TheoryReview}`.
    - `TheoryReview` = `theory.Shown` plus `Choice *int` (`json:"choice"`, null if unanswered).
  - Starting deletes the member's unfinished attempt. Draw avoids the questions in the member's latest finished attempt. 503 `theory_unavailable` if the bank is short.
  - `TimedOut` is true when the attempt was finished at or after its deadline.

- [ ] **Step 1: Write the failing tests** (use the server tests' clock control):
  - `TestTheoryStart`: 201, 50 questions, `passMark` 43, `deadline - startedAt == 57m`, and no `answer`, `explain` or `source` anywhere in the body.
  - `TestTheoryStartReplaces`: a second start → the first id's `PUT` gives 404, and `current` returns the second.
  - `TestTheorySaveAndResume`: PUT choice 2 with flagged true, then PUT choice null with flagged false on another question → `current` shows `answers` = {q1: 2} and `flags` = [q1]. Choice 4 → 400; an unknown question → 400; another member's attempt → 404.
  - `TestTheoryDeadline`: at deadline + 29s a PUT gives 204; at deadline + 31s it gives 409 `test_over`. `finish` before the deadline with 49 answers → 409 `unanswered`; after the deadline → 200 with `timedOut` true, and the missing answer has `choice` null and counts wrong.
  - `TestTheoryFinish`: answer all 50, with 43 right (using the stored `Shown.Answer`) → `score` 43, `passed` true, topics sum to 50. Finishing again → the same result, with `finished_at` unchanged. `latest` returns it. A PUT after finishing → 409.
  - `TestTheoryResultStable`: after finishing, change a question's prompt in `theory_questions` and delete another → `latest` still shows the original prompt and both questions.
  - `TestDeleteAccountData` (existing): extend it to check that theory attempts are gone.
- [ ] **Step 2: Run** `go test ./internal/server/ -run 'Theory|DeleteAccount'` → FAIL.
- [ ] **Step 3: Implement** the handlers, using `quiz_handlers.go`'s patterns (`withTx`, `ForUpdate`, `newID("ta")`, `api.WriteError`). Add the routes with `Example` paths, document the endpoints in `members-api.md`, and extend account deletion.
- [ ] **Step 4: Run** `npm run test:api` → PASS.

### Task 5: Stub server and e2e mock API

**Files:**
- Create: `backend/internal/stub/theory.go`; Modify: `backend/internal/stub/stub_test.go`
- Modify: `e2e/mock-api.mjs`

**Interfaces:**
- Consumes: the Task 4 routes and shapes, and `theory.Bank`, `theory.Draw`, `theory.Present` and `theory.Mark`.
- Produces:
  - The stub serves the same five endpoints from memory.
  - The mock serves them from `backend/internal/theory/bank/*.json`, with Go's sizes, 57 minutes and 43. It records each start as `theory` with its answer key (question id → shown right index), like `quiz`.
  - It honours an `e2e-theory-clock` header (ms offset) on requests, so tests can move time forward.

- [ ] **Step 1: Write the failing test** `TestStubTheory` in `stub_test.go`: start, then save, current, finish and latest round-trip, with the same status codes as Task 4.
- [ ] **Step 2: Run** `go test ./internal/stub/` → FAIL. **Step 3: Implement.** **Step 4: Run** `npm run test:api` → PASS. The mock is exercised by Task 6's e2e tests.

### Task 6: The theory test pages, nav entry and e2e tests

**Files:**
- Create: `src/lib/theory-test.js` (API client, `PRACTICE_QUESTION`, `TOPIC_TITLES`, `formatClock(ms) → "mm:ss"`)
- Create: `src/components/theory/TheoryTest.jsx` (screens: start, practice, question, review, results), plus smaller components as needed
- Create: `src/app/(tools)/theory-test/page.jsx`, `src/styles/components/theory.css` (imported like the other component CSS)
- Modify: `src/lib/site-urls.js` (`theoryTestUrl = '/theory-test/'`, `hazardPerceptionUrl = '/theory-test/hazard-perception/'`), `src/components/MemberNav.jsx` (a **Theory test** item after Pass Plan, with `<StageBadge stage="alpha" />`, shown when `stageOpen('alpha', alpha)`)
- Test: `e2e/theory-test.spec.js`; update `e2e/__screenshots__/members-visual.spec.js/*` only if the nav changes for the default member (it shouldn't)

**Interfaces:**
- Consumes: the Task 4 endpoints via `api()` with `passPlanToken()`, `useAlpha`, `StageBadge`, and `NotOpen` from `Course.jsx` (export it, with a prop for its title and message).
- Produces, in `theory-test.js`:
  - `startTest()`, `currentTest()` (resolves null on 404), `saveAnswer(attemptId, questionId, choice, flagged)`, `finishTest(attemptId)`, `latestResult()` (null on 404)
  - `PRACTICE_QUESTION = { prompt, options, sign? }`

Screen rules from the spec:
- **Start screen:** the rules, plus **Start practice question**. When `currentTest()` returns an attempt, it shows **Carry on** and **Start a new test** instead. **See your last result** appears when `latestResult()` has one.
- **Practice question:** the same screen, unscored, then **Start the test**, which calls `startTest()`.
- **Question screen:** "Question N of 50", the time left, 4 large selectable rows (radio inputs), **Flag**, **Previous**, **Next** and **Review**. Each change calls `saveAnswer`. Saves for the same question are queued, so the last choice wins. A failed save shows "Not saved. Retry" and keeps the choice.
- **Clock:** time left = `deadline - (Date.now() + (attempt.now - receivedAt))`. At 0 the page calls `finishTest` and shows the results.
- **Review screen:** a grid of 1 to 50 showing answered, unanswered and flagged; filters **Review all**, **Review flagged** and **Review unanswered**. **Finish test** is disabled until all are answered, unless time is up.
- **Errors:** 409 `test_over` → finish and show the results. 404 on a save → "This test was replaced by a newer one", with **Carry on with the newer test**.
- **Results:** pass or fail, score/50 against 43, topics weakest first (`right/total`), then each question with the member's answer, the right answer, `why` and `src`. Sign images get alt text from the bank.
- **Gating:** `useAlpha()`. While it's null, show "Opening the theory test…"; false shows `NotOpen`; signed out shows the sign-in link like courses. Metadata gets `robots: { index: false, follow: false }`.

- [ ] **Step 1: Write the failing e2e tests** in `e2e/theory-test.spec.js`, using `signIn(page, 'alpha-theory…')`:
  - "isn't open to members outside the alpha group": a plain member sees "isn’t open yet", there's no Theory test nav link, and robots is `/noindex/`.
  - "practice question, then 50 questions with a 57:00 clock": the heading is "Question 1 of 50" and the clock reads `56:5x` or `57:00`.
  - "flag, review and finish": answer all using the mock's key with 43 right, flag 2, check that **Review flagged** shows 2, finish → "Passed", "43 out of 50", 14 topic rows.
  - "resumes after reload": answer 3, flag 1, reload, **Carry on** → the same 3 answers and 1 flag, and the clock hasn't reset.
  - "last choice wins": click options 1, 2 and 3 on one question quickly → the mock's saved choice is 3.
  - "finishes when time is up": move the clock 57 minutes on → the results show "Time’s up", with unanswered questions marked.
  - "a newer test in another tab": start in tab A, then start in tab B, then answer in tab A → the replaced message appears.
  - Plus an axe check on the question and results screens, as other specs do.
- [ ] **Step 2: Run** `npx playwright test e2e/theory-test.spec.js` → FAIL.
- [ ] **Step 3: Implement** (read `node_modules/next/dist/docs/` for page metadata first).
- [ ] **Step 4: Run** `npm run build && npm run lint:css && npm run check:members && npx playwright test e2e/theory-test.spec.js e2e/members-visual.spec.js e2e/course.spec.js` → all PASS.

### Task 7: The hazard perception trial clip

**Files:**
- Create: `src/lib/hazard-score.js`, `src/lib/hazard-score.test.mjs`
- Create: `src/components/theory/hazard/scene.js` (three.js scene: `createScene(canvas) → { render(t: seconds), dispose() }`) and `src/components/theory/hazard/clip-side-road.js` (the script: `{ id, duration: 60, hazards: [{ start, end, label }], explain }`)
- Create: `src/components/theory/HazardPerception.jsx`, `src/app/(tools)/theory-test/hazard-perception/page.jsx`
- Modify: `package.json` (add `three`; extend `test:scripts` to `node --test scripts/*.test.mjs src/lib/*.test.mjs`), the theory start screen (a **Try the hazard perception clip** link)
- Test: `e2e/hazard-perception.spec.js`

**Interfaces:**
- Produces:
  - `scoreHazard(window: { start: number, end: number }, clicks: number[]) → 0..5`
  - `tooManyClicks(clicks: number[]) → boolean` (more than 3 in any 2 seconds, or more than 12 in total)
  - `scoreClip(clip, clicks) → { score, perHazard: number[], tooMany: boolean }`
  - The page lets tests set the clip time with `?t0=<seconds>&speed=<n>`, only when `process.env.NEXT_PUBLIC_E2E` is set.

- [ ] **Step 1: Write the failing unit tests** in `hazard-score.test.mjs`, with a window of 20 to 25 seconds:
  - a click at 20.5 → 5; 21.5 → 4; 24.9 → 1; 25.1 → 0; 19.9 only → 0.
  - clicks at 19 and 22 → 4: the first click in the window counts.
  - 4 clicks within 2 seconds → `tooManyClicks` true and `scoreClip` 0; 13 clicks spread over the clip → 0; 3 within 2 seconds → allowed.
- [ ] **Step 2: Run** `npm run test:scripts` → FAIL. **Step 3: Implement `hazard-score.js`.** **Step 4: Run** → PASS.
- [ ] **Step 5: Build the scene and player.**
  - The scene is deterministic in `t`: the rider's camera moves at about 11 m/s (25 mph) along a left-hand-traffic UK street, with low-poly geometry built in code.
  - The hazard car waits at a side road on the left, edges past the give-way line, then pulls out. Its scoring window runs from first movement to the last moment a rider could slow comfortably.
  - Player flow: instructions screen → **Start clip** (a click there doesn't count) → `requestAnimationFrame` drives `t` from `performance.now()`. Pointer, tap or Space adds a flag icon. A `visibilitychange` to hidden voids the attempt.
  - At the end: the score out of 5 (or "Clicked too often"), then a replay with a timeline showing the window and the clicks.
  - Gating as in Task 6.
- [ ] **Step 6: Write e2e tests** in `hazard-perception.spec.js` (using `t0` and `speed`):
  - a click on the instructions screen isn't counted;
  - a click inside the first band → "5 out of 5";
  - 4 fast clicks → "Clicked too often";
  - hiding the page mid-clip → "This attempt doesn't count" with **Start again**.
- [ ] **Step 7: Run** `npm run build && npm run lint:css && npx playwright test e2e/hazard-perception.spec.js` → PASS. Take laptop and mobile screenshots of the clip mid-play for Craig.

### Final check

- [ ] `npm run test:api && npm run test:scripts && npm run build && npm run lint:css && npm run check:members && npx playwright test --grep-invert "privacy|terms"` → all pass (privacy and terms screenshots were already out of date on main).
