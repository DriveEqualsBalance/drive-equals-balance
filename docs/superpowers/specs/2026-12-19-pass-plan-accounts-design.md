# Pass Plan: sign in to see your plan, and track what you've watched and read

Status: approved 2026-12-19 · Page: `/pass-plan/` (`src/components/TestPlanner.jsx`)

## Why

The Pass Plan is the reason to make an account. Riders fill it in freely, but the finished plan sits behind Sign up / Sign in. Once it's saved to their account, it follows them to any device and shows how far through it they are: which videos they've watched and which official guidance they've read.

## What the rider sees

- **Signed out:** the form works as today. "Build my practice plan" shows a short panel instead of the plan: "Your Mod 2 pass plan is ready: 6 areas to work on", with **Sign up free** and **Sign in**. Both go to `/login/?next=/pass-plan/` (one page signs up and signs in). Entries stay in the browser meanwhile.
- **Signed in:** the plan opens again on return, saved to their account. Each video card has a **Watched** checkbox and each official guidance link a **Read** checkbox. Opening the video or the guidance overlay ticks it; the rider can untick. One video or guidance page ticked once is ticked everywhere it appears. The top of the plan shows "Videos: 3 of 8 watched · Guidance: 5 of 19 read" with a progress bar. Rebuilding the plan keeps ticks for whatever is still in it.

## Approaches

- **A. One saved record per member on the Go server** (`pass_plan` table, `GET`/`PUT /api/pass-plan`). Works across devices and fits the existing Neon sign-in. **Chosen.**
- B. Reuse members-area "mark complete" progress. Plan videos and gov.uk pages aren't catalogue items, so it doesn't fit.
- C. Browser only, plan hidden until sign-in. The gate protects nothing and progress is lost between devices.

## Decisions

- Go stores the planner's state as an opaque JSON object (≤ 12 KB, one row per Neon user id). Go checks only that it's a JSON object and its size; the browser normalises it on load, as it does for `localStorage`.
- The browser keeps `localStorage` too. On load when signed in, the newer of the two (`savedAt` in the browser vs the server's `updatedAt`) wins; edits are saved to the server shortly after they're made.
- Tick keys: `v:<youtubeId>:<start>` for videos, `g:<hash of the URL>` for guidance, so they're short and shared across items.
- Account deletion and the hourly orphan cleanup delete the row, with progress.
- Privacy policy and terms: renamed to Pass Plan; plans and ticks are stored with the account once signed in.
- No new dependencies, no analytics.
