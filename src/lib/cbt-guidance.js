/**
 * The CBT course's own guidance: what each part of DVSA's CBT syllabus and the ATB manual means for
 * a learner. Both documents are written for instructors, so the overlay shows these notes in place
 * of an excerpt, with a link to the original. The course refers only to these two, the Highway Code
 * and the National riding standard: never to the test reports or the examiners' guidance (DT1).
 *
 * Sources: "Compulsory basic training (CBT) syllabus and guidance notes" (December 2016) and the
 * ATB manual (March 2023; "Running a motorcycle training school" on gov.uk). Plain data.
 */
const SYLLABUS = 'https://www.gov.uk/guidance/compulsory-basic-training-cbt-syllabus-and-guidance-notes'
const ELEMENT = {
  A: `${SYLLABUS}/element-a-introduction`,
  B: `${SYLLABUS}/element-b-practical-on-site-training`,
  C: `${SYLLABUS}/element-c-practical-on-site-riding`,
  D: `${SYLLABUS}/element-d-practical-on-road-training-preparation`,
  E: `${SYLLABUS}/element-e-practical-on-road-riding`,
}
const ATB = 'https://www.gov.uk/guidance/running-a-motorcycle-approved-training-body-atb'
const HC_ANNEX_6 = 'https://www.gov.uk/guidance/the-highway-code/annex-6-vehicle-maintenance-safety-and-security'

/** The `#…` only keeps each section's progress key its own; the link opens the element's page. */
const syllabus = (section, title, forYou) => ({
  source: 'cbt',
  label: `${section}: ${title}`,
  url: `${ELEMENT[section[0]]}#${section.toLowerCase()}`,
  forYou,
})

/** @type {Record<string, import('./test-feedback-sources').SourceRef>} */
export const cbtSections = {
  A3: syllabus('A3', 'your eyesight', [
    'Your eyesight is tested before you ride. In good daylight you read a number plate from 20 metres (20.5 metres for an older style plate).',
    'You can wear glasses or contact lenses for it. If you do, wear them for all your training and every time you ride.',
    'Get your eyes tested at least every two years.',
    'Tinted and light-sensitive lenses can change how well you see in some conditions.',
  ]),
  B1: syllabus('B1', 'how your bike works', [
    'You’re shown every control on your bike, what it does and where to find it.',
    'You point the controls out and show how you’d use them, without riding.',
    'You learn how bikes differ, such as a “twist and go” scooter and a bike with gears.',
  ]),
  B2: syllabus('B2', 'basic checks', [
    'You learn how to check oil, coolant, electrics and tyres, and why it matters: a fault can cause a crash or get you prosecuted.',
    'You need to say what you’re looking for on the tyres, and check that the electrics work.',
    'If you can’t do some checks yourself, you need someone who knows how to do them regularly.',
  ]),
  B3: syllabus('B3', 'the stand', [
    'You learn where to stand and how to use your body to take the bike off its stand and put it back.',
    'You practise until you can do it without losing control or hurting yourself.',
    'If your bike has a side stand and a centre stand, you learn both.',
  ]),
  B4: syllabus('B4', 'wheeling the bike', [
    'You wheel the bike forwards and round to the left and right.',
    'You feel how its weight and balance change as you turn, and what braking in a turn does.',
    'You bring it to a controlled stop with the brake.',
  ]),
  C1: syllabus('C1', 'riding under control', [
    'This is where you start riding, off the road. You practise moving off, riding slowly, stopping, a figure of 8, a U-turn, an emergency stop, and pretend left and right turns.',
    'You learn to use both brakes together, to change gear smoothly, and what to do if you stall.',
    'You keep practising until you and your instructor are happy you’re ready for the road.',
  ]),
  C2: syllabus('C2', 'looking around you', [
    'You learn why you look behind before every manoeuvre, and where your blind spots are.',
    'You set your mirrors while sitting on the bike.',
    'You start using the OSM and PSL routines on pretend turns. They don’t need to be perfect until the road ride.',
  ]),
  D1: syllabus('D1', 'riding legally and safely', [
    'This is a talk before you go on the road. You need to understand it, not just hear it, so ask questions.',
    'It covers the law, being fit to ride, why riders are at risk and how to be seen.',
    'Be ready to explain how you’d judge a safe gap, and how the weather and your speed change it.',
    'Be ready to say what clues warn you of a hazard, and to answer questions on the Highway Code.',
  ]),
  E1: syllabus('E1', 'riding on the road', [
    'You ride on real roads for at least two hours, with your instructor in touch by radio.',
    'Your route includes traffic lights, roundabouts, junctions, pedestrian crossings, hills and bends.',
    'You also do a U-turn and an emergency stop.',
    'You show that you’re in control, look properly, take the right position, signal clearly, follow the signs, and know what to do when you’re unsure.',
  ]),
}

const atbRoad = {
  source: 'atb',
  label: 'Section 4: your road ride',
  url: `${ATB}/4-providing-compulsory-basic-training-cbt-courses`,
  forYou: [
    'Everyone does at least two hours on the road, however much they’ve ridden before.',
    'There are no more than two learners to each instructor on the road, and four on the practice pad.',
    'Your instructor rides with you on another motorcycle and talks to you by radio.',
    'Everyone wears a fluorescent or reflective top showing the school’s name.',
  ],
}
const atbObstructions = {
  source: 'atb',
  label: 'Annex 2: what your road ride covers',
  url: `${ATB}/annexes`,
  forYou: [
    'Passing obstructions, such as parked cars, is one of the situations you have to deal with safely on your road ride.',
    'The others are roundabouts, junctions, pedestrian crossings, traffic lights, hills and bends.',
  ],
}
const tyresAndLights = {
  source: 'hc',
  label: 'Annex 6: looking after your bike',
  url: HC_ANNEX_6,
  forYou: [
    'A motorcycle’s tyres need at least 1mm of tread across three-quarters of the width, all the way round. A moped’s tread must be visible.',
    'Check tyre pressures every week, when the tyres are cold.',
    'Keep lights, indicators, reflectors and number plates clean and working.',
    'Check fluid levels, including brake fluid, at least once a week.',
  ],
}

/**
 * Each area's CBT guidance, shown before the Highway Code and National standard links it already has.
 * `dropHighwayCode` leaves those Highway Code links out where they aren't about CBT.
 * @type {Record<string, { refs: import('./test-feedback-sources').SourceRef[], dropHighwayCode?: boolean }>}
 */
export const cbtAreaGuidance = {
  'm2-eyesight': { refs: [cbtSections.A3] },
  'm1-control-throttle': { refs: [cbtSections.B1] },
  'm1-control-clutch': { refs: [cbtSections.B1] },
  'm1-control-front-brake': { refs: [cbtSections.B1] },
  'm1-control-rear-brake': { refs: [cbtSections.B1] },
  // The area's own Highway Code link is about carrying a passenger, which learners can't do.
  'm2-safety-questions': { refs: [cbtSections.B2, tyresAndLights], dropHighwayCode: true },
  'm1-stand': { refs: [cbtSections.B3] },
  'm1-manual-handling': { refs: [cbtSections.B4] },
  'm2-move-away-safety': { refs: [cbtSections.C1, cbtSections.C2] },
  'm1-control-balance': { refs: [cbtSections.C1] },
  'm1-slow-ride': { refs: [cbtSections.C1] },
  'm1-figure-eight': { refs: [cbtSections.C1] },
  'm1-controlled-stop': { refs: [cbtSections.C1] },
  'm1-emergency-stop': { refs: [cbtSections.C1] },
  'm1-u-turn': { refs: [cbtSections.C1] },
  'm1-rear-observation': { refs: [cbtSections.C2] },
  'm2-awareness-planning': { refs: [cbtSections.D1] },
  'm2-use-of-speed': { refs: [cbtSections.D1] },
  'm2-following-distance': { refs: [cbtSections.D1] },
  'm2-junctions-approach': { refs: [cbtSections.E1, atbRoad] },
  'm2-junctions-observation': { refs: [cbtSections.E1] },
  'm2-junctions-left': { refs: [cbtSections.E1] },
  'm2-junctions-right': { refs: [cbtSections.E1] },
  'm2-positioning-lanes': { refs: [cbtSections.E1] },
  'm2-signs-traffic-lights': { refs: [cbtSections.E1] },
  'm2-pedestrian-crossings': { refs: [cbtSections.E1] },
  'm2-move-away-control': { refs: [cbtSections.E1] },
  'm2-clearance': { refs: [cbtSections.E1, atbObstructions] },
  'm2-positioning-normal': { refs: [cbtSections.E1] },
  'm2-signals-correctly': { refs: [cbtSections.E1] },
  'm2-bends': { refs: [cbtSections.E1] },
}

/** The key of an area's CBT guidance in `itemRefs`. */
export const cbtRefsId = (area) => `cbt-${area}`
