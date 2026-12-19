# Test plan: official sources per report item

**Goal:** each fault in the /test-plan/ practice plan links to the official guidance behind it, so riders (and Dan) can check the advice against DVSA material. Treated as sources of truth: the DL25 MC report box (the item's `label`), DT1 examiner guidance, the gov.uk "Understanding your driving test result" pages, the Highway Code, and the National standard for riding mopeds and motorcycles.

**Two agents, in parallel.** The only shared contract is `src/lib/test-feedback-sources.js` (shape below). Research writes its contents; Developer writes a stub first and renders whatever is in it. Research must not touch components or CSS; Developer must not invent references. No commits or pushes by either agent.

## Shared contract: `src/lib/test-feedback-sources.js`

```js
/** @typedef {'dt1' | 'result' | 'hc' | 'ns'} SourceKey */
/** @typedef {{ source: SourceKey, label: string, url: string }} SourceRef */

/** @type {Record<SourceKey, { name: string, shortName: string, url: string }>} */
export const sources = {
  dt1:    { name: 'Carrying out driving tests: examiner guidance (DT1)', shortName: 'DT1', url: '…' },
  result: { name: 'Understanding your driving test result', shortName: 'Test result guide', url: '…' },
  hc:     { name: 'The Highway Code', shortName: 'Highway Code', url: 'https://www.gov.uk/guidance/the-highway-code' },
  ns:     { name: 'National standard for riding mopeds and motorcycles', shortName: 'National standard', url: '…' },
}

/** @type {Record<string, SourceRef[]>} item id → refs, most relevant first */
export const itemRefs = { 'm2-bends': [ /* … */ ], /* … */ }
```

- `label`: short, human, no source name in it: `"Rule 159"`, `"Rules 170–173"`, `"Element 3.2.1"`, `"Bends"` (DT1 or result-page heading as written).
- `url`: absolute https. Use a fragment only if the anchor was seen in the live page's HTML (an `id` on that heading). Otherwise use the page URL and keep the section in `label`. The national standard PDF has no reliable anchors: page URL plus `"Unit 3, element 3.2.1"`-style label (a `#page=N` fragment only if checked in the PDF).
- `result` refs point to the module's own page (Mod 2 page below; Mod 1 equivalent if it exists).
- Keys of `itemRefs` must be existing ids from `reportItems` (list below). Plain data module, no imports, no runtime fetching.

## Agent 1: Research

Writes only `src/lib/test-feedback-sources.js` (replacing the Developer's stub wholesale; keep the exports and JSDoc identical).

Starting points (confirm each live; find the real sub-page URLs):
- DT1: https://www.gov.uk/guidance/guidance-for-driving-examiners-carrying-out-driving-tests-dt1 (motorcycle chapter: `…/2-motorcycle-test`)
- Result, Mod 2: https://www.gov.uk/guidance/understanding-your-driving-test-result/motorcycle-module-2-on-road-test. Look for a Mod 1 sibling under the same guide; if none, Mod 1 items get no `result` refs and a TODO saying so.
- Highway Code: numbered rules on gov.uk (rules 83–88 motorcyclists, plus general rules on signals, junctions, overtaking, crossings, etc.).
- National standard: https://assets.publishing.service.gov.uk/media/5a7d8f4540f0b64fe6c246fb/national-standard-for-riding-mopeds-and-motorcycles.pdf (roles / units / elements).

Rules:
1. Every URL and anchor fetched live and confirmed to say what the label claims. No guessed anchors or rule numbers.
2. Paraphrase only. Labels are references, not quotes; copy no passages into the file.
3. Every item id below appears as a key, in report order, grouped by module with a comment header. An item with nothing verified gets `[]` and a `// TODO(verify): …` comment saying what was looked for.
4. Anything uncertain (heading moved, PDF numbering unclear, Mod 1 draft item with no DT1 match) is a `// TODO(verify)` comment, never an invented ref.
5. Aim for 1–4 refs per item: DT1 and result page where they cover it, then the most specific HC rule(s), then one NS element. Do not pad.
6. If an item's `lookingFor` text contradicts the sources, don't edit the data file: note it in a `// NOTE(content):` comment at that item for Dan.
7. Header comment: sources checked on 2026-12-14, form versions (Mod 2 v1.0/022020; Mod 1 draft).

Item checklist (59). **Mod 1 (16):** m1-stand, m1-manual-handling, m1-slalom, m1-figure-eight, m1-slow-ride, m1-u-turn, m1-cornering, m1-controlled-stop, m1-emergency-stop, m1-avoidance, m1-rear-observation, m1-control-throttle, m1-control-clutch, m1-control-front-brake, m1-control-rear-brake, m1-control-balance.

**Mod 2 (43):** m2-eyesight, m2-safety-questions, m2-precautions, m2-move-away-safety, m2-move-away-control, m2-control-throttle, m2-control-clutch, m2-control-gears, m2-control-front-brake, m2-control-rear-brake, m2-control-steering, m2-control-balance, m2-control-ancillary, m2-rear-obs-signalling, m2-rear-obs-direction, m2-rear-obs-speed, m2-signals-necessary, m2-signals-correctly, m2-signals-timed, m2-clearance, m2-signs-traffic-signs, m2-signs-road-markings, m2-signs-traffic-lights, m2-signs-traffic-controllers, m2-signs-other-road-users, m2-use-of-speed, m2-following-distance, m2-progress-speed, m2-progress-hesitation, m2-junctions-approach, m2-junctions-observation, m2-junctions-right, m2-junctions-left, m2-junctions-corners, m2-judgement-overtaking, m2-judgement-meeting, m2-judgement-crossing, m2-positioning-normal, m2-positioning-lanes, m2-pedestrian-crossings, m2-normal-stop, m2-awareness-planning, m2-bends.

Done when: all 59 keys present; a quick node check (`node -e` importing the file) shows every key is a real id and every ref has a known `source` and https `url`; the final report lists the TODOs and NOTEs.

## Agent 2: Developer

Files: `src/lib/test-feedback-sources.js` (stub only, first), `src/components/TestPlanner.jsx`, `src/styles/pages/test-plan.css`.

1. **Stub first.** Create the contract file with real `sources` names/top-level URLs as above and 2–3 sample entries (e.g. `m2-bends`, `m2-junctions-observation`) marked `// SAMPLE: replaced by research`. Tell the PM when it exists so Research can overwrite it.
2. **Import:** `import { itemRefs, sources } from '@/lib/test-feedback-sources'`. Helper in TestPlanner: `refsFor(item) => itemRefs[item.id] ?? []`; skip any ref whose `source` isn't in `sources`. No refs → render nothing (no heading, no empty list).
3. **Results (on screen):** in each `.plan-item`, after `.plan-item__drills` and before `<VideoLink>`, a compact block:
   `<div className="plan-item__sources"><strong id={`src-${item.id}`}>Official guidance</strong><ul aria-labelledby=…>` with one `<li>` per ref: `<a href target="_blank" rel="noopener noreferrer">{sources[ref.source].shortName}: {ref.label}</a>` plus visually hidden " (opens in new tab)". Reuse `TextLink external` if it fits (it already sets rel and the hidden text). Accessible name must state the source, e.g. "Highway Code: Rule 159 (opens in new tab)". Inline list separated by middots on desktop, wrapping naturally on mobile; tap targets ≥ 44px tall or adequately spaced per DESIGN.md.
4. **Attribution:** one line at the foot of the results, after `.plan-channel`, only when any shown item has refs: "Official guidance links go to gov.uk. Contains public sector information licensed under the [Open Government Licence v3.0] (https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/). © Crown copyright." Class `plan-attribution`, styled like `.feedback-disclaimer`.
5. **Copy as text** (`planAsText`): after the `Video:` line, `   Official guidance:` then one line per ref `   - {shortName}: {label} {url}`; omit when none. Add the OGL line once before "Made with…" if any refs were written.
6. **Print** (`@media print` in test-plan.css): show the block in black like `.plan-item__video`, and append the URL via `.plan-item__sources a::after { content: ' — ' attr(href) }`; keep `break-inside: avoid` on the item. Attribution prints too.
7. **Styling:** tokens only (`--link`, `--link-hover`, `--text-muted`/`--white-a70`, `--step--1`, `--space-*`), matching `.plan-item__video` / `.plan-item__drills` weights. No new colours; follow DESIGN.md (prefer type steps over fixed rem for new text). Mobile check at ≤ 600px.
8. **Not needed:** CSP changes in `src/proxy.js` (only matters if anything is fetched; plain links are fine), changes to `test-feedback-data.js`, new deps. Update the `/test-plan/` row in DESIGN.md to mention "official guidance links per item".

## Acceptance criteria (whole feature)

- [ ] `src/lib/test-feedback-sources.js` matches the contract; keys ⊆ item ids; all 59 ids present (empty arrays allowed with TODO); no copied passages; every URL was fetched live by Research.
- [ ] Items with refs show an "Official guidance" list under their advice; items without refs show nothing extra; works with the stub and with the full file.
- [ ] Every source link opens in a new tab with `rel="noopener noreferrer"` and an accessible name naming the source and saying it opens in a new tab.
- [ ] Crown copyright / OGL v3.0 note at the foot of results (and in print and copied text) when refs are shown.
- [ ] "Copy as text" and "Print or save as PDF" include the refs with full URLs.
- [ ] Saved plans in localStorage still load (no id or state-shape changes).
- [ ] `npm run build` passes with no new warnings; lint clean if the project has a lint script.
- [ ] Browser check on /test-plan/ at desktop (~1280px) and mobile (375px): Mod 1 and Mod 2 plans with a mix of items with and without refs; keyboard focus visible on links; print preview shows URLs; no console errors.
- [ ] Spot-check 5 random refs by clicking through: each lands on the stated section.
