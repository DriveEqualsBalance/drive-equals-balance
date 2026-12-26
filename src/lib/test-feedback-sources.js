/**
 * Official sources behind each /pass-plan/ report item.
 *
 * Sources checked live on 2026-12-14. Report forms: Mod 2 = MC-Mod2 v1.0/022020;
 * Mod 1 = DRAFT item list (not yet checked against a real Mod 1 report).
 *
 * - DT1: "Carrying out driving tests: examiner guidance", chapter 2 (motorcycle test) and
 *   chapter 11 (guide to assessment and marking). Fragments are heading ids seen in the
 *   live HTML of each chapter.
 * - Result: "Understanding your driving test result", Mod 1 and Mod 2 pages. Fragments are
 *   heading ids seen in the live HTML.
 * - Highway Code: gov.uk section pages carry one `id="ruleN"` heading per rule (e.g.
 *   `<h3 id="rule159">Rule 159</h3>` on the "using the road" page), so rule links are the
 *   section page plus `#ruleN`. Each rule linked here was read on its section page.
 * - National standard: PDF. `#page=N` is the PDF's physical page (1-based) where the
 *   element begins, checked against the extracted PDF text (the printed "N of 37" footer
 *   is one lower). Unit 3.2 has no numbered elements.
 *
 * Labels are short references, not quotations. Contains public sector information licensed
 * under the Open Government Licence v3.0.
 */

import { cbtAreaGuidance, cbtRefsId } from './cbt-guidance'

/** @typedef {'report' | 'dt1' | 'result' | 'hc' | 'ns' | 'cbt' | 'atb'} SourceKey */
/**
 * `forYou`: what the page means for a learner, shown instead of an excerpt (src/lib/cbt-guidance.js).
 * @typedef {{ source: SourceKey, label: string, url: string, forYou?: string[] }} SourceRef
 */

const DT1 = 'https://www.gov.uk/guidance/guidance-for-driving-examiners-carrying-out-driving-tests-dt1'
const DT1_MC = `${DT1}/2-motorcycle-test`
const DT1_ASSESS = `${DT1}/11-guide-to-assessment-and-marking`
const RESULT = 'https://www.gov.uk/guidance/understanding-your-driving-test-result'
const RESULT_M1 = `${RESULT}/motorcycle-module-1-off-road-test`
const RESULT_M2 = `${RESULT}/motorcycle-module-2-on-road-test`
const HC = 'https://www.gov.uk/guidance/the-highway-code'
const HC_MC = `${HC}/rules-for-motorcyclists-83-to-88`
const HC_DRIVERS = `${HC}/rules-for-drivers-and-motorcyclists-89-to-102`
const HC_GENERAL = `${HC}/general-rules-techniques-and-advice-for-all-drivers-and-riders-103-to-158`
const HC_ROAD = `${HC}/using-the-road-159-to-203`
const HC_PARKING = `${HC}/waiting-and-parking-238-to-252`
// Blank MC-Mod2 report form (Version 1.0/022020), the form the Mod 2 items mirror. No Mod 1
// form is published, so Mod 1 items have no report link.
const REPORT_M2 = 'https://assets.publishing.service.gov.uk/media/62a743928fa8f503921c163c/mod2-motorcycle-test-report.pdf'
const NS = 'https://assets.publishing.service.gov.uk/media/5a7d8f4540f0b64fe6c246fb/national-standard-for-riding-mopeds-and-motorcycles.pdf'

/** @type {Record<SourceKey, { name: string, shortName: string, url: string }>} */
/** The gov.uk result guide for each module, for "what a pass needs" links. */
export const resultGuideUrls = { mod1: RESULT_M1, mod2: RESULT_M2 }

export const sources = {
  report: { name: 'Motorcycle module 2 test report (MC-Mod2)', shortName: 'Your test report', url: REPORT_M2 },
  dt1: { name: 'Carrying out driving tests: examiner guidance (DT1)', shortName: 'DT1 examiner guidance', url: DT1 },
  result: { name: 'Understanding your driving test result', shortName: 'DVSA test result guide', url: RESULT },
  hc: { name: 'The Highway Code', shortName: 'The Highway Code', url: HC },
  ns: { name: 'National standard for riding mopeds and motorcycles', shortName: 'National riding standard', url: NS },
  cbt: { name: 'CBT syllabus and guidance notes', shortName: 'CBT syllabus', url: 'https://www.gov.uk/guidance/compulsory-basic-training-cbt-syllabus-and-guidance-notes' },
  atb: { name: 'ATB manual (for motorcycle training schools)', shortName: 'ATB manual', url: 'https://www.gov.uk/guidance/running-a-motorcycle-approved-training-body-atb' },
}

/** @type {Record<string, SourceRef[]>} item id → refs, most relevant first */
export const itemRefs = {
  // ---------------------------------------------------------------------------------------
  // Module 1 (off-road). DRAFT item list.
  // TODO(verify): DT1's Mod 1 digital report fault list (use of stand, manual handling,
  // slalom / figure of 8, slow control, U-turn, precautions, move off, safety, control,
  // controlled stop, emergency stop, avoidance) has no separate "cornering" or
  // "rear observation" box, and no per-control sub-boxes. Recheck against a real Mod 1 report.
  // ---------------------------------------------------------------------------------------
  'm1-stand': [
    // NOTE(content): DT1 lets the rider choose the side stand or the centre stand; the drill
    // only mentions the centre stand.
    { source: 'dt1', label: 'Mod 1: on and off stand', url: `${DT1_MC}#on-and-off-stand` },
    { source: 'result', label: 'Use of stands', url: `${RESULT_M1}#use-of-stands` },
    { source: 'ns', label: 'Element 2.1.1: start the machine', url: `${NS}#page=14` },
  ],
  'm1-manual-handling': [
    // NOTE(content): DT1 and the result page both describe wheeling the bike backwards out of
    // one bay into the other (in an arc, or back-forward-back), with observation and without
    // touching cones. "In a semicircle" doesn't say it starts backwards.
    { source: 'dt1', label: 'Mod 1: wheeling the machine', url: `${DT1_MC}#wheeling-the-machine` },
    { source: 'result', label: 'Manual handling', url: `${RESULT_M1}#manual-handling` },
    { source: 'ns', label: 'Element 2.2.5: manoeuvre the machine', url: `${NS}#page=22` },
  ],
  'm1-slalom': [
    { source: 'dt1', label: 'Mod 1: slalom / figure of eight', url: `${DT1_MC}#slalomfigure-of-eight` },
    { source: 'result', label: 'Slalom and figure of 8', url: `${RESULT_M1}#slalom-and-figure-of-8` },
    { source: 'ns', label: 'Element 2.2.5: manoeuvre the machine', url: `${NS}#page=22` },
  ],
  'm1-figure-eight': [
    { source: 'dt1', label: 'Mod 1: slalom / figure of eight', url: `${DT1_MC}#slalomfigure-of-eight` },
    { source: 'result', label: 'Slalom and figure of 8', url: `${RESULT_M1}#slalom-and-figure-of-8` },
    { source: 'ns', label: 'Element 2.2.5: manoeuvre the machine', url: `${NS}#page=22` },
  ],
  'm1-slow-ride': [
    { source: 'dt1', label: 'Mod 1: slow ride', url: `${DT1_MC}#slow-ride` },
    { source: 'result', label: 'Slow control', url: `${RESULT_M1}#slow-control` },
    { source: 'ns', label: 'Element 2.2.5: manoeuvre the machine', url: `${NS}#page=22` },
  ],
  'm1-u-turn': [
    { source: 'dt1', label: 'Mod 1: U-turn', url: `${DT1_MC}#u-turn` },
    { source: 'result', label: 'U-turn exercise', url: `${RESULT_M1}#u-turn-exercise` },
    { source: 'ns', label: 'Element 2.2.5: manoeuvre the machine', url: `${NS}#page=22` },
  ],
  'm1-cornering': [
    // TODO(verify): no cornering section on the Mod 1 result page (looked for one; only the
    // exercises listed in the page headings exist). DT1 covers it with the controlled stop.
    { source: 'dt1', label: 'Mod 1: cornering and controlled stop', url: `${DT1_MC}#cornering-and-controlled-stop` },
    { source: 'ns', label: 'Element 3.1.2: negotiate bends', url: `${NS}#page=26` },
  ],
  'm1-controlled-stop': [
    // TODO(verify): the Mod 1 result page has no section for the cornering controlled stop
    // (its "avoidance exercise and controlled stop" section is about the avoidance stop).
    { source: 'dt1', label: 'Mod 1: cornering and controlled stop', url: `${DT1_MC}#cornering-and-controlled-stop` },
    { source: 'hc', label: 'Rule 117', url: `${HC_GENERAL}#rule117` },
    { source: 'ns', label: 'Element 2.1.3: decelerate and stop', url: `${NS}#page=16` },
  ],
  'm1-emergency-stop': [
    // NOTE(content): the minimum speed is 50 km/h in both sources, but DT1 converts it to
    // "about 32 mph" and the result page to 31 mph. The copy follows DT1; consider "50 km/h
    // (31 mph)" or just "50 km/h" to match the page riders see.
    { source: 'dt1', label: 'Mod 1: emergency stop', url: `${DT1_MC}#emergency-stop` },
    { source: 'result', label: 'Emergency stop', url: `${RESULT_M1}#emergency-stop` },
    { source: 'hc', label: 'Rule 118', url: `${HC_GENERAL}#rule118` },
    { source: 'ns', label: 'Element 2.1.3: decelerate and stop', url: `${NS}#page=16` },
  ],
  'm1-avoidance': [
    // NOTE(content): same 31 vs 32 mph point as the emergency stop. Also, DT1 stresses getting
    // back to the original line and stopping between the far cones; the copy says
    // "stabilising the bike" only.
    { source: 'dt1', label: 'Mod 1: avoidance exercise / controlled stop', url: `${DT1_MC}#avoidance-exercise--controlled-stop` },
    { source: 'result', label: 'Avoidance exercise and controlled stop', url: `${RESULT_M1}#avoidance-exercise-and-controlled-stop` },
    { source: 'ns', label: 'Element 2.2.5: manoeuvre the machine', url: `${NS}#page=22` },
  ],
  'm1-rear-observation': [
    // TODO(verify): no "rear observation" box in DT1's Mod 1 fault list; observation faults
    // appear under each exercise on the result page. Confirm the box on a real Mod 1 report.
    { source: 'dt1', label: 'Mod 1: general riding', url: `${DT1_MC}#general-riding` },
    { source: 'dt1', label: 'Mod 1: U-turn', url: `${DT1_MC}#u-turn` },
    { source: 'hc', label: 'Rule 88', url: `${HC_MC}#rule88` },
    { source: 'ns', label: 'Element 2.2.5: manoeuvre the machine', url: `${NS}#page=22` },
  ],
  'm1-control-throttle': [
    { source: 'dt1', label: 'Control (how it’s assessed)', url: `${DT1_ASSESS}#control` },
    { source: 'result', label: 'U-turn exercise (use of controls)', url: `${RESULT_M1}#u-turn-exercise` },
    { source: 'ns', label: 'Element 2.2.2: control acceleration', url: `${NS}#page=19` },
  ],
  'm1-control-clutch': [
    { source: 'dt1', label: 'Control (how it’s assessed)', url: `${DT1_ASSESS}#control` },
    { source: 'result', label: 'U-turn exercise (use of controls)', url: `${RESULT_M1}#u-turn-exercise` },
    { source: 'ns', label: 'Element 2.1.2: move off safely and smoothly', url: `${NS}#page=15` },
  ],
  'm1-control-front-brake': [
    { source: 'dt1', label: 'Control (how it’s assessed)', url: `${DT1_ASSESS}#control` },
    { source: 'dt1', label: 'Braking systems and ABS', url: `${DT1_MC}#motorcycle-braking-systems-and-abs` },
    { source: 'ns', label: 'Element 2.2.4: steer the machine (braking when leaning)', url: `${NS}#page=21` },
  ],
  'm1-control-rear-brake': [
    { source: 'dt1', label: 'Control (how it’s assessed)', url: `${DT1_ASSESS}#control` },
    { source: 'dt1', label: 'Braking systems and ABS', url: `${DT1_MC}#motorcycle-braking-systems-and-abs` },
    { source: 'ns', label: 'Element 2.1.3: decelerate and stop', url: `${NS}#page=16` },
  ],
  'm1-control-balance': [
    { source: 'dt1', label: 'Control (how it’s assessed)', url: `${DT1_ASSESS}#control` },
    { source: 'result', label: 'U-turn exercise (use of controls)', url: `${RESULT_M1}#u-turn-exercise` },
    { source: 'ns', label: 'Element 2.2.5: manoeuvre the machine', url: `${NS}#page=22` },
  ],

  // ---------------------------------------------------------------------------------------
  // Module 2 (on-road). MC-Mod2 v1.0/022020. DT1 chapter 2 also lists every Mod 2 box with
  // a one-line definition: `${DT1_MC}#definitions-of-recorded-faults-on-digital-test-report--module-2`.
  // ---------------------------------------------------------------------------------------
  'm2-eyesight': [
    { source: 'report', label: 'Eyesight test', url: REPORT_M2 },
    { source: 'dt1', label: 'Eyesight (how it’s assessed)', url: `${DT1_ASSESS}#eyesight` },
    { source: 'result', label: 'Eyesight test', url: `${RESULT_M2}#eyesight-test` },
    { source: 'hc', label: 'Rule 92', url: `${HC_DRIVERS}#rule92` },
    { source: 'ns', label: 'Element 1.1.2: fit to ride', url: `${NS}#page=5` },
  ],
  'm2-safety-questions': [
    { source: 'report', label: 'Safety questions: Safety / Balance questions', url: REPORT_M2 },
    { source: 'dt1', label: 'Safety and balance questions', url: `${DT1_MC}#motorcycle-safety-and-balance-questions` },
    { source: 'result', label: 'Safety questions', url: `${RESULT_M2}#safety-questions-show-me-tell-me-questions` },
    { source: 'hc', label: 'Rule 85', url: `${HC_MC}#rule85` },
    { source: 'ns', label: 'Element 1.2.1: routine roadworthiness checks', url: `${NS}#page=8` },
  ],
  'm2-precautions': [
    { source: 'report', label: 'Safety questions: Precautions', url: REPORT_M2 },
    { source: 'dt1', label: 'Precautions (how it’s assessed)', url: `${DT1_ASSESS}#precautions` },
    { source: 'result', label: 'Precautions', url: `${RESULT_M2}#precautions` },
    { source: 'hc', label: 'Rule 97', url: `${HC_DRIVERS}#rule97` },
    { source: 'ns', label: 'Element 2.1.1: start the machine', url: `${NS}#page=14` },
  ],
  'm2-move-away-safety': [
    { source: 'report', label: 'Move away: Safety', url: REPORT_M2 },
    { source: 'dt1', label: 'Move off (how it’s assessed)', url: `${DT1_ASSESS}#move-off` },
    { source: 'result', label: 'Move away', url: `${RESULT_M2}#move-away` },
    { source: 'hc', label: 'Rule 159', url: `${HC_ROAD}#rule159` },
    { source: 'ns', label: 'Element 2.1.2: move off safely and smoothly', url: `${NS}#page=15` },
  ],
  'm2-move-away-control': [
    { source: 'report', label: 'Move away: Control', url: REPORT_M2 },
    { source: 'dt1', label: 'Move off (how it’s assessed)', url: `${DT1_ASSESS}#move-off` },
    { source: 'result', label: 'Move away', url: `${RESULT_M2}#move-away` },
    { source: 'ns', label: 'Element 2.1.2: move off safely and smoothly', url: `${NS}#page=15` },
  ],
  'm2-control-throttle': [
    { source: 'report', label: 'Control: Throttle', url: REPORT_M2 },
    { source: 'dt1', label: 'Control (how it’s assessed)', url: `${DT1_ASSESS}#control` },
    { source: 'result', label: 'Control', url: `${RESULT_M2}#control` },
    { source: 'ns', label: 'Element 2.2.2: control acceleration', url: `${NS}#page=19` },
  ],
  'm2-control-clutch': [
    { source: 'report', label: 'Control: Clutch', url: REPORT_M2 },
    { source: 'dt1', label: 'Control (how it’s assessed)', url: `${DT1_ASSESS}#control` },
    { source: 'result', label: 'Control', url: `${RESULT_M2}#control` },
    { source: 'ns', label: 'Element 2.1.2: move off safely and smoothly', url: `${NS}#page=15` },
  ],
  'm2-control-gears': [
    { source: 'report', label: 'Control: Gears', url: REPORT_M2 },
    { source: 'dt1', label: 'Control (how it’s assessed)', url: `${DT1_ASSESS}#control` },
    { source: 'result', label: 'Control', url: `${RESULT_M2}#control` },
    { source: 'hc', label: 'Rule 122', url: `${HC_GENERAL}#rule122` },
    { source: 'ns', label: 'Element 2.2.3: use gears correctly', url: `${NS}#page=20` },
  ],
  'm2-control-front-brake': [
    { source: 'report', label: 'Control: Front brake', url: REPORT_M2 },
    { source: 'dt1', label: 'Control (how it’s assessed)', url: `${DT1_ASSESS}#control` },
    { source: 'result', label: 'Control', url: `${RESULT_M2}#control` },
    { source: 'hc', label: 'Rule 117', url: `${HC_GENERAL}#rule117` },
    { source: 'ns', label: 'Element 2.1.3: decelerate and stop', url: `${NS}#page=16` },
  ],
  'm2-control-rear-brake': [
    { source: 'report', label: 'Control: Rear brake', url: REPORT_M2 },
    { source: 'dt1', label: 'Braking systems and ABS', url: `${DT1_MC}#motorcycle-braking-systems-and-abs` },
    { source: 'result', label: 'Control', url: `${RESULT_M2}#control` },
    { source: 'hc', label: 'Rule 117', url: `${HC_GENERAL}#rule117` },
    { source: 'ns', label: 'Element 2.1.3: decelerate and stop', url: `${NS}#page=16` },
  ],
  'm2-control-steering': [
    { source: 'report', label: 'Control: Steering', url: REPORT_M2 },
    { source: 'dt1', label: 'Control (how it’s assessed)', url: `${DT1_ASSESS}#control` },
    { source: 'result', label: 'Control', url: `${RESULT_M2}#control` },
    { source: 'ns', label: 'Element 2.2.4: steer the machine', url: `${NS}#page=21` },
  ],
  'm2-control-balance': [
    { source: 'report', label: 'Control: Balance / slow control', url: REPORT_M2 },
    { source: 'dt1', label: 'Control (how it’s assessed)', url: `${DT1_ASSESS}#control` },
    { source: 'result', label: 'Control', url: `${RESULT_M2}#control` },
    { source: 'ns', label: 'Element 2.2.5: manoeuvre the machine', url: `${NS}#page=22` },
  ],
  'm2-control-ancillary': [
    { source: 'report', label: 'Control: Ancillary controls', url: REPORT_M2 },
    { source: 'dt1', label: 'Ancillary controls (how it’s assessed)', url: `${DT1_ASSESS}#ancillary-controls` },
    { source: 'result', label: 'Control', url: `${RESULT_M2}#control` },
    { source: 'ns', label: 'Element 2.2.1: instruments, aids and lights', url: `${NS}#page=18` },
  ],

  'm2-rear-obs-signalling': [
    { source: 'report', label: 'Rear observation: Signalling', url: REPORT_M2 },
    { source: 'dt1', label: 'Mirrors / rear observation (how it’s assessed)', url: `${DT1_ASSESS}#use-of-mirrors--mc-rear-observation` },
    { source: 'result', label: 'Rear observations', url: `${RESULT_M2}#rear-observations` },
    { source: 'hc', label: 'Rule 161', url: `${HC_ROAD}#rule161` },
  ],
  'm2-rear-obs-direction': [
    { source: 'report', label: 'Rear observation: Change direction', url: REPORT_M2 },
    { source: 'dt1', label: 'Mod 2: positioning and rear observation', url: `${DT1_MC}#positioning-and-rear-observation` },
    { source: 'result', label: 'Rear observations', url: `${RESULT_M2}#rear-observations` },
    { source: 'hc', label: 'Rule 88', url: `${HC_MC}#rule88` },
    { source: 'hc', label: 'Rule 161', url: `${HC_ROAD}#rule161` },
  ],
  'm2-rear-obs-speed': [
    { source: 'report', label: 'Rear observation: Change speed', url: REPORT_M2 },
    { source: 'dt1', label: 'Mirrors / rear observation (how it’s assessed)', url: `${DT1_ASSESS}#use-of-mirrors--mc-rear-observation` },
    { source: 'result', label: 'Rear observations', url: `${RESULT_M2}#rear-observations` },
    { source: 'hc', label: 'Rule 161', url: `${HC_ROAD}#rule161` },
  ],

  'm2-signals-necessary': [
    { source: 'report', label: 'Signals: Necessary', url: REPORT_M2 },
    { source: 'dt1', label: 'Signals (how it’s assessed)', url: `${DT1_ASSESS}#signals` },
    { source: 'result', label: 'Signals', url: `${RESULT_M2}#signals` },
    { source: 'hc', label: 'Rule 103', url: `${HC_GENERAL}#rule103` },
    { source: 'ns', label: 'Element 4.1.1: communicate intentions', url: `${NS}#page=30` },
  ],
  'm2-signals-correctly': [
    { source: 'report', label: 'Signals: Correctly', url: REPORT_M2 },
    { source: 'dt1', label: 'Signals (how it’s assessed)', url: `${DT1_ASSESS}#signals` },
    { source: 'result', label: 'Signals', url: `${RESULT_M2}#signals` },
    { source: 'hc', label: 'Rule 103', url: `${HC_GENERAL}#rule103` },
    { source: 'ns', label: 'Element 4.1.1: communicate intentions', url: `${NS}#page=30` },
  ],
  'm2-signals-timed': [
    { source: 'report', label: 'Signals: Timed', url: REPORT_M2 },
    { source: 'dt1', label: 'Signals (how it’s assessed)', url: `${DT1_ASSESS}#signals` },
    { source: 'result', label: 'Signals', url: `${RESULT_M2}#signals` },
    { source: 'hc', label: 'Rule 103', url: `${HC_GENERAL}#rule103` },
    { source: 'ns', label: 'Element 4.1.1: communicate intentions', url: `${NS}#page=30` },
  ],

  'm2-clearance': [
    { source: 'report', label: 'Clearance / obstructions', url: REPORT_M2 },
    // NOTE(content): the Mod 2 result page asks for at least one metre when passing, where
    // possible (and counts being closer than that as a common fault). The copy says "around a
    // door's width"; consider "at least a metre, more if you can".
    // TODO(verify): no National standard element found that covers passing clearance specifically.
    { source: 'dt1', label: 'Clearance / obstructions (how it’s assessed)', url: `${DT1_ASSESS}#clearance--obstructions` },
    { source: 'result', label: 'Clearance and obstructions', url: `${RESULT_M2}#clearance-and-obstructions` },
    { source: 'hc', label: 'Rule 163', url: `${HC_ROAD}#rule163` },
  ],

  'm2-signs-traffic-signs': [
    { source: 'report', label: 'Response to signs / signals: Traffic signs', url: REPORT_M2 },
    { source: 'dt1', label: 'Response to signs and signals (how it’s assessed)', url: `${DT1_ASSESS}#response-to-signs-and-signals` },
    { source: 'result', label: 'Response to signs/signals', url: `${RESULT_M2}#response-to-signssignals` },
    { source: 'hc', label: 'Rule 109', url: `${HC_GENERAL}#rule109` },
    { source: 'ns', label: 'Unit 3.2: signals, signs and road markings', url: `${NS}#page=29` },
  ],
  'm2-signs-road-markings': [
    { source: 'report', label: 'Response to signs / signals: Road markings', url: REPORT_M2 },
    { source: 'dt1', label: 'Response to signs and signals (how it’s assessed)', url: `${DT1_ASSESS}#response-to-signs-and-signals` },
    { source: 'result', label: 'Response to signs/signals', url: `${RESULT_M2}#response-to-signssignals` },
    { source: 'hc', label: 'Road markings', url: `${HC}/road-markings` },
    { source: 'hc', label: 'Rule 174 (box junctions)', url: `${HC_ROAD}#rule174` },
  ],
  'm2-signs-traffic-lights': [
    { source: 'report', label: 'Response to signs / signals: Traffic lights', url: REPORT_M2 },
    { source: 'dt1', label: 'Response to signs and signals (how it’s assessed)', url: `${DT1_ASSESS}#response-to-signs-and-signals` },
    { source: 'result', label: 'Response to signs/signals', url: `${RESULT_M2}#response-to-signssignals` },
    { source: 'hc', label: 'Rules 175–176', url: `${HC_ROAD}#rule175` },
    { source: 'ns', label: 'Unit 3.2: signals, signs and road markings', url: `${NS}#page=29` },
  ],
  'm2-signs-traffic-controllers': [
    { source: 'report', label: 'Response to signs / signals: Traffic controllers', url: REPORT_M2 },
    { source: 'dt1', label: 'Response to signs and signals (how it’s assessed)', url: `${DT1_ASSESS}#response-to-signs-and-signals` },
    { source: 'result', label: 'Response to signs/signals', url: `${RESULT_M2}#response-to-signssignals` },
    { source: 'hc', label: 'Rule 105', url: `${HC_GENERAL}#rule105` },
    { source: 'hc', label: 'Signals by authorised persons', url: `${HC}/signals-by-authorised-persons` },
  ],
  'm2-signs-other-road-users': [
    { source: 'report', label: 'Response to signs / signals: Other road users', url: REPORT_M2 },
    { source: 'dt1', label: 'Response to signs and signals (how it’s assessed)', url: `${DT1_ASSESS}#response-to-signs-and-signals` },
    { source: 'result', label: 'Response to signs/signals', url: `${RESULT_M2}#response-to-signssignals` },
    { source: 'hc', label: 'Rule 104', url: `${HC_GENERAL}#rule104` },
    { source: 'hc', label: 'Rule 111', url: `${HC_GENERAL}#rule111` },
  ],

  'm2-use-of-speed': [
    { source: 'report', label: 'Use of speed', url: REPORT_M2 },
    { source: 'dt1', label: 'Use of speed (how it’s assessed)', url: `${DT1_ASSESS}#use-of-speed` },
    { source: 'result', label: 'Use of speed', url: `${RESULT_M2}#use-of-speed` },
    { source: 'hc', label: 'Rules 124–125', url: `${HC_GENERAL}#rule124` },
    { source: 'ns', label: 'Element 4.2.2: ride defensively', url: `${NS}#page=33` },
  ],
  'm2-following-distance': [
    { source: 'report', label: 'Following distance', url: REPORT_M2 },
    { source: 'dt1', label: 'Following distance (how it’s assessed)', url: `${DT1_ASSESS}#following-distance` },
    { source: 'result', label: 'Following distance', url: `${RESULT_M2}#following-distance` },
    { source: 'hc', label: 'Rule 126', url: `${HC_GENERAL}#rule126` },
    { source: 'ns', label: 'Element 4.2.2: ride defensively', url: `${NS}#page=33` },
  ],

  'm2-progress-speed': [
    { source: 'report', label: 'Progress: Appropriate speed', url: REPORT_M2 },
    { source: 'dt1', label: 'Progress (how it’s assessed)', url: `${DT1_ASSESS}#progress` },
    { source: 'dt1', label: 'Mod 2: road riding', url: `${DT1_MC}#road-riding` },
    { source: 'result', label: 'Progress', url: `${RESULT_M2}#progress` },
    { source: 'ns', label: 'Element 4.1.2: cooperate with other road users', url: `${NS}#page=31` },
  ],
  'm2-progress-hesitation': [
    { source: 'report', label: 'Progress: Undue hesitation', url: REPORT_M2 },
    { source: 'dt1', label: 'Progress (how it’s assessed)', url: `${DT1_ASSESS}#progress` },
    { source: 'result', label: 'Progress', url: `${RESULT_M2}#progress` },
    { source: 'ns', label: 'Element 4.1.2: cooperate with other road users', url: `${NS}#page=31` },
  ],

  'm2-junctions-approach': [
    { source: 'report', label: 'Junctions: Approach speed', url: REPORT_M2 },
    { source: 'dt1', label: 'Junctions (how it’s assessed)', url: `${DT1_ASSESS}#junctions-including-roundabouts` },
    { source: 'result', label: 'Junctions (including roundabouts)', url: `${RESULT_M2}#junctions-including-roundabouts` },
    { source: 'hc', label: 'Rule 170', url: `${HC_ROAD}#rule170` },
    { source: 'ns', label: 'Element 3.1.3: junctions and crossings', url: `${NS}#page=27` },
  ],
  'm2-junctions-observation': [
    { source: 'report', label: 'Junctions: Observation', url: REPORT_M2 },
    { source: 'dt1', label: 'Junctions (how it’s assessed)', url: `${DT1_ASSESS}#junctions-including-roundabouts` },
    { source: 'result', label: 'Junctions (including roundabouts)', url: `${RESULT_M2}#junctions-including-roundabouts` },
    { source: 'hc', label: 'Rule 170', url: `${HC_ROAD}#rule170` },
    { source: 'ns', label: 'Element 3.1.3: junctions and crossings', url: `${NS}#page=27` },
  ],
  'm2-junctions-right': [
    { source: 'report', label: 'Junctions: Turning right', url: REPORT_M2 },
    { source: 'dt1', label: 'Junctions (how it’s assessed)', url: `${DT1_ASSESS}#junctions-including-roundabouts` },
    { source: 'result', label: 'Junctions (including roundabouts)', url: `${RESULT_M2}#junctions-including-roundabouts` },
    { source: 'hc', label: 'Rules 179–180', url: `${HC_ROAD}#rule179` },
    { source: 'ns', label: 'Element 3.1.3: junctions and crossings', url: `${NS}#page=27` },
  ],
  'm2-junctions-left': [
    { source: 'report', label: 'Junctions: Turning left', url: REPORT_M2 },
    { source: 'dt1', label: 'Junctions (how it’s assessed)', url: `${DT1_ASSESS}#junctions-including-roundabouts` },
    { source: 'result', label: 'Junctions (including roundabouts)', url: `${RESULT_M2}#junctions-including-roundabouts` },
    { source: 'hc', label: 'Rules 182–183', url: `${HC_ROAD}#rule182` },
    { source: 'ns', label: 'Element 3.1.3: junctions and crossings', url: `${NS}#page=27` },
  ],
  'm2-junctions-corners': [
    { source: 'report', label: 'Junctions: Cutting corners', url: REPORT_M2 },
    // TODO(verify): no Highway Code rule found that names cutting corners outright.
    { source: 'dt1', label: 'Junctions (how it’s assessed)', url: `${DT1_ASSESS}#junctions-including-roundabouts` },
    { source: 'result', label: 'Junctions (including roundabouts)', url: `${RESULT_M2}#junctions-including-roundabouts` },
    { source: 'ns', label: 'Element 3.1.3: junctions and crossings', url: `${NS}#page=27` },
  ],

  'm2-judgement-overtaking': [
    { source: 'report', label: 'Judgement: Overtaking / Filtering', url: REPORT_M2 },
    // Also relevant: DT1 Mod 2 "road riding" (${DT1_MC}#road-riding) says riders aren't
    // encouraged to filter, but safe filtering is not a fault.
    { source: 'dt1', label: 'Judgement (how it’s assessed)', url: `${DT1_ASSESS}#judgement` },
    { source: 'result', label: 'Judgement', url: `${RESULT_M2}#judgement` },
    { source: 'hc', label: 'Rule 163', url: `${HC_ROAD}#rule163` },
    { source: 'hc', label: 'Rule 88 (filtering)', url: `${HC_MC}#rule88` },
  ],
  'm2-judgement-meeting': [
    { source: 'report', label: 'Judgement: Meeting', url: REPORT_M2 },
    { source: 'dt1', label: 'Judgement (how it’s assessed)', url: `${DT1_ASSESS}#judgement` },
    { source: 'result', label: 'Judgement', url: `${RESULT_M2}#judgement` },
    { source: 'hc', label: 'Rule 163', url: `${HC_ROAD}#rule163` },
    { source: 'ns', label: 'Element 4.1.2: cooperate with other road users', url: `${NS}#page=31` },
  ],
  'm2-judgement-crossing': [
    { source: 'report', label: 'Judgement: Crossing', url: REPORT_M2 },
    { source: 'dt1', label: 'Judgement (how it’s assessed)', url: `${DT1_ASSESS}#judgement` },
    { source: 'result', label: 'Judgement', url: `${RESULT_M2}#judgement` },
    { source: 'hc', label: 'Rule 180', url: `${HC_ROAD}#rule180` },
    { source: 'ns', label: 'Element 3.1.3: junctions and crossings', url: `${NS}#page=27` },
  ],

  'm2-positioning-normal': [
    { source: 'report', label: 'Positioning: Normal riding', url: REPORT_M2 },
    { source: 'dt1', label: 'Positioning (how it’s assessed)', url: `${DT1_ASSESS}#positioning` },
    { source: 'result', label: 'Positioning', url: `${RESULT_M2}#positioning` },
    { source: 'hc', label: 'Rule 160', url: `${HC_ROAD}#rule160` },
    { source: 'ns', label: 'Element 3.1.1: position on the road', url: `${NS}#page=25` },
  ],
  'm2-positioning-lanes': [
    { source: 'report', label: 'Positioning: Lane discipline', url: REPORT_M2 },
    { source: 'dt1', label: 'Positioning (how it’s assessed)', url: `${DT1_ASSESS}#positioning` },
    { source: 'result', label: 'Positioning', url: `${RESULT_M2}#positioning` },
    { source: 'hc', label: 'Rules 184–186', url: `${HC_ROAD}#rule184` },
    { source: 'hc', label: 'Rules 133–134', url: `${HC_GENERAL}#rule133` },
  ],

  'm2-pedestrian-crossings': [
    { source: 'report', label: 'Pedestrian crossings', url: REPORT_M2 },
    { source: 'dt1', label: 'Pedestrian crossings (how it’s assessed)', url: `${DT1_ASSESS}#pedestrian-crossings` },
    { source: 'result', label: 'Pedestrian crossings', url: `${RESULT_M2}#pedestrian-crossings` },
    { source: 'hc', label: 'Rules 191–199', url: `${HC_ROAD}#rule191` },
    { source: 'ns', label: 'Element 3.1.3: junctions and crossings', url: `${NS}#page=27` },
  ],
  'm2-normal-stop': [
    { source: 'report', label: 'Position / normal stop', url: REPORT_M2 },
    { source: 'dt1', label: 'Position / normal stops (how it’s assessed)', url: `${DT1_ASSESS}#positionnormal-stops` },
    { source: 'result', label: 'Position / normal stops', url: `${RESULT_M2}#position--normal-stops` },
    { source: 'hc', label: 'Rules 239 and 243', url: `${HC_PARKING}#rule239` },
    { source: 'ns', label: 'Element 2.1.4: park the machine', url: `${NS}#page=17` },
  ],
  'm2-awareness-planning': [
    { source: 'report', label: 'Awareness planning', url: REPORT_M2 },
    { source: 'dt1', label: 'Awareness / planning (how it’s assessed)', url: `${DT1_ASSESS}#awareness--planning` },
    { source: 'result', label: 'Awareness and planning', url: `${RESULT_M2}#awareness-and-planning` },
    { source: 'hc', label: 'Rule 146', url: `${HC_GENERAL}#rule146` },
    { source: 'ns', label: 'Element 4.2.1: identify and respond to hazards', url: `${NS}#page=32` },
  ],
  'm2-bends': [
    { source: 'report', label: 'Bends', url: REPORT_M2 },
    // TODO(verify): no "Bends" section on the Mod 2 result page, and no bends section in DT1
    // chapter 11; the only DT1 definition is the one-liner in chapter 2's Mod 2 fault list.
    { source: 'dt1', label: 'Mod 2 fault definitions (bends)', url: `${DT1_MC}#definitions-of-recorded-faults-on-digital-test-report--module-2` },
    { source: 'hc', label: 'Rule 154', url: `${HC_GENERAL}#rule154` },
    { source: 'hc', label: 'Rule 160', url: `${HC_ROAD}#rule160` },
    { source: 'ns', label: 'Element 3.1.2: negotiate bends', url: `${NS}#page=26` },
  ],
}

// The CBT course's areas have their own guidance, under "cbt-<area>": the CBT syllabus and ATB
// manual, then the area's Highway Code and National standard links. Nothing about the tests.
for (const [area, { refs, dropHighwayCode }] of Object.entries(cbtAreaGuidance)) {
  const keep = dropHighwayCode ? ['ns'] : ['hc', 'ns']
  itemRefs[cbtRefsId(area)] = [...refs, ...itemRefs[area].filter((ref) => keep.includes(ref.source))]
}

/** An item's guidance: its own, or the set `refsId` names (the CBT course's lessons). */
export const refsOf = (item) => itemRefs[item.refsId ?? item.id] ?? []
