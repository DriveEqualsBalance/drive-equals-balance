/**
 * The Module 2 course (/courses/mod2/): every Mod 2 Pass Plan area, grouped as the test runs, with
 * whole videos for the questions and full routes. Outline: docs/courses/mod2-and-cbt-course-outline.md.
 * The reading lessons are a first draft for Dan to check.
 */
import { courseMeta } from './course-list'

/** An area lesson: the Pass Plan area's video, guidance and quiz. */
const area = (id, title, summary) => ({ slug: id, kind: 'area', area: id, title, summary })

const HOW_MOD2_WORKS = [
  {
    heading: 'What happens',
    paragraphs: [
      'Module 2 is the road part of the motorcycle test. It takes about 40 minutes and starts at the test centre, where the examiner checks your documents and your eyesight.',
      'Then:',
    ],
    list: [
      'An eyesight check: reading a number plate from 20 metres',
      'Safety and balance questions: a “show me” and a “tell me” question about your bike, and a question about carrying a pillion',
      'A road ride of about 40 minutes, with the examiner following on a bike and talking to you by radio',
      'About 10 minutes of independent riding, following traffic signs or directions you’re given',
      'Normal stops, an angled start (pulling out from behind a parked vehicle) and a hill start',
    ],
  },
  {
    heading: 'How it’s marked',
    paragraphs: [
      'Faults are riding faults (minor), serious or dangerous. You pass with 10 riding faults or fewer and no serious or dangerous faults.',
      'Most faults come from a handful of areas: rear observation, junctions, positioning and making progress. Units 3 to 6 cover each one.',
    ],
  },
]

const MOD2_DAY = [
  {
    heading: 'Before you book',
    paragraphs: [
      'You need to have passed Module 1, and your theory test certificate must still be valid. Book through GOV.UK or let your training school book for you.',
    ],
  },
  {
    heading: 'What to bring',
    list: [
      'Your photocard driving licence',
      'Your Module 1 pass certificate',
      'A bike that meets the test rules for your licence, with L plates (D plates in Wales)',
      'The right kit: helmet, gloves, boots, a jacket and trousers made for riding',
    ],
  },
  {
    heading: 'On the day',
    paragraphs: [
      'Ride to the centre with time to spare, so you arrive warm and settled. If you don’t hear or understand a direction over the radio, carry on safely: the examiner will repeat it or find another route. Taking a wrong turn isn’t a fault.',
    ],
  },
]

const INDEPENDENT_RIDING = [
  {
    heading: 'What it is',
    paragraphs: [
      'For about 10 minutes the examiner stops giving turn-by-turn directions. You follow traffic signs to a place, or a series of directions you’re given before you set off.',
    ],
  },
  {
    heading: 'How to ride it',
    list: [
      'Read signs early: you need time for mirrors, signal and position before the junction',
      'If you go the wrong way, carry on safely. Going the wrong way isn’t a fault; a late lane change is',
      'If you forget a direction, ask. You can be reminded',
      'Keep riding to the same standard: the examiner is still marking every junction',
    ],
  },
]

const TEST_ROUTES = [
  {
    heading: 'Route rides by test centre',
    paragraphs: [
      'Dan has ridden full Mod 2 routes with commentary at these test centres. Find yours on the Drive Equals Balance YouTube channel and watch it before your test:',
    ],
    list: ['Mitcham', 'Tolworth', 'Enfield', 'Uxbridge', 'Wakefield', 'Warwickshire', 'Redditch', 'Garretts Green'],
  },
  {
    heading: 'How to watch them',
    paragraphs: [
      'Pause before each junction and say what you would do: mirrors, signal, position, speed, look. Then watch what Dan does and why. Routes change, so use them to learn the kind of roads you’ll meet, not to memorise turns.',
    ],
  },
]

/** @type {import('./courses').Course} */
export const mod2Course = {
  id: 'course-mod2',
  module: 'mod2',
  title: courseMeta('mod2').title,
  stage: courseMeta('mod2').stage,
  blurb: 'Every part of the Module 2 road test, with Dan’s videos, the official guidance and a quiz.',
  lede: 'Everything the examiner marks on the Module 2 road test, grouped the way you’ll meet it: Dan’s video, what the examiner looks for, how to practise and a quiz for each. Do the lessons in any order.',
  units: [
    {
      id: 'start',
      title: 'Before you start',
      lessons: [
        { slug: 'how-mod2-works', kind: 'text', title: 'How Module 2 works', summary: 'The eyesight check, the questions, the ride and how it’s marked.', body: HOW_MOD2_WORKS },
        { slug: 'mod2-booking', kind: 'text', title: 'Booking and the day', summary: 'What you need to book, what to bring, and the radio.', body: MOD2_DAY },
        {
          slug: 'real-mod2-test',
          kind: 'video',
          video: 'mod2RealTest',
          title: 'A real Mod 2 test',
          summary: 'What can go wrong on the day.',
          intro: 'A real Module 2 test on a Yamaha R1. Watch for the moments the test turns, and think about what you would do in each.',
        },
      ],
    },
    {
      id: 'before-you-ride',
      title: 'Before you ride',
      lessons: [
        area('m2-eyesight', 'Eyesight check', 'Reading a number plate from 20 metres.'),
        area('m2-safety-questions', 'Safety and balance questions', 'Show me, tell me: the questions about your bike.'),
        {
          slug: 'show-me-tell-me-2',
          kind: 'video',
          video: 'showMeTellMe2',
          title: 'Show me, tell me: part 2',
          summary: 'The rest of the safety questions.',
          intro: 'The second half of the show me, tell me questions. Try each one on your own bike as you watch.',
        },
        {
          slug: 'pillion-questions',
          kind: 'video',
          video: 'pillionQuestions',
          title: 'Pillion questions',
          summary: 'The balance question: carrying a passenger.',
          intro: 'How carrying a pillion changes the bike, and how to answer the balance question.',
        },
        area('m2-precautions', 'Precautions', 'Checking the bike before you start.'),
      ],
    },
    {
      id: 'control',
      title: 'Moving off and control',
      lessons: [
        area('m2-move-away-safety', 'Moving off safely', 'Mirrors and a shoulder check, every time.'),
        area('m2-move-away-control', 'Moving off under control', 'Smooth starts, on hills and at angles.'),
        area('m2-control-throttle', 'Throttle', 'Smooth throttle, on and off.'),
        area('m2-control-clutch', 'Clutch', 'Using the clutch without stalling.'),
        area('m2-control-gears', 'Gears', 'The right gear for the road.'),
        area('m2-control-front-brake', 'Front brake', 'Braking early and gently.'),
        area('m2-control-rear-brake', 'Rear brake', 'Using the rear brake with the front.'),
        area('m2-control-steering', 'Steering', 'A smooth line through bends and turns.'),
        area('m2-control-balance', 'Slow control', 'Staying steady in slow traffic.'),
        area('m2-control-ancillary', 'Ancillary controls', 'Indicators, horn and lights.'),
      ],
    },
    {
      id: 'mirrors-signals',
      title: 'Mirrors and signals',
      lessons: [
        area('m2-rear-obs-signalling', 'Mirrors before signalling', 'Check behind before you signal.'),
        area('m2-rear-obs-direction', 'Lifesavers before turning', 'A shoulder check before you change direction.'),
        area('m2-rear-obs-speed', 'Mirrors before changing speed', 'Check behind before you slow down or speed up.'),
        area('m2-signals-necessary', 'When to signal', 'Signalling when it helps someone.'),
        area('m2-signals-correctly', 'Signalling correctly', 'The right signal, then cancelling it.'),
        area('m2-signals-timed', 'Timing signals', 'Not too early, not too late.'),
      ],
    },
    {
      id: 'junctions',
      title: 'Junctions and roundabouts',
      lessons: [
        area('m2-junctions-approach', 'Approach speed', 'Slowing down early for junctions.'),
        area('m2-junctions-observation', 'Looking properly', 'Right, left and right again.'),
        area('m2-junctions-left', 'Turning left', 'Keeping left and checking for cyclists.'),
        area('m2-junctions-right', 'Turning right', 'Position and a safe gap.'),
        area('m2-junctions-corners', 'Not cutting corners', 'Keeping to your side as you turn right.'),
        area('m2-judgement-crossing', 'Turning across traffic', 'Judging the gap in oncoming traffic.'),
        area('m2-positioning-lanes', 'Lanes and roundabouts', 'Picking the right lane and keeping to it.'),
      ],
    },
    {
      id: 'position-speed',
      title: 'Position, speed and space',
      lessons: [
        area('m2-positioning-normal', 'Road position', 'Riding in the right part of the lane.'),
        area('m2-clearance', 'Clearance', 'Leaving room round parked cars.'),
        area('m2-use-of-speed', 'Speed limits', 'Keeping to the limit and the conditions.'),
        area('m2-following-distance', 'Following distance', 'At least two seconds behind.'),
        area('m2-progress-speed', 'Making progress', 'Keeping up with traffic where it’s safe.'),
        area('m2-progress-hesitation', 'Undue hesitation', 'Going when there’s a safe gap.'),
        area('m2-bends', 'Bends', 'Slow in, look through, roll on.'),
        area('m2-normal-stop', 'Pulling up on the left', 'Stopping safely and legally when asked.'),
      ],
    },
    {
      id: 'reading-the-road',
      title: 'Reading the road',
      lessons: [
        area('m2-signs-traffic-signs', 'Traffic signs', 'Spotting and obeying road signs.'),
        area('m2-signs-road-markings', 'Road markings', 'Lane arrows, stop lines and box junctions.'),
        area('m2-signs-traffic-lights', 'Traffic lights', 'Ready to stop, and going only when it’s clear.'),
        area('m2-signs-traffic-controllers', 'Traffic controllers', 'Police, crossing patrols and roadworks staff.'),
        area('m2-signs-other-road-users', 'Other road users’ signals', 'A flash of headlights is information, not an invitation.'),
        area('m2-pedestrian-crossings', 'Pedestrian crossings', 'Spotting crossings early.'),
        area('m2-judgement-overtaking', 'Overtaking and filtering', 'Only when it’s safe, legal and needed.'),
        area('m2-judgement-meeting', 'Meeting traffic', 'Narrow roads and parked cars.'),
        area('m2-awareness-planning', 'Awareness and planning', 'Spotting hazards early and planning for them.'),
      ],
    },
    {
      id: 'test-day',
      title: 'Test day',
      lessons: [
        { slug: 'independent-riding', kind: 'text', title: 'Independent riding', summary: 'Ten minutes following signs or directions.', body: INDEPENDENT_RIDING },
        {
          slug: 'test-route',
          kind: 'video',
          video: 'mod2Route',
          title: 'Ride a test route',
          summary: 'A whole Mitcham route, explained.',
          intro: 'A full Mitcham Mod 2 route with Dan’s commentary. Pause before each junction and say what you would do, then compare.',
        },
        {
          slug: 'spot-the-faults-mod2',
          kind: 'video',
          video: 'mod2MockMitcham',
          title: 'Spot the faults',
          summary: 'A mock test that fails: can you see why?',
          intro: 'Watch this Mod 2 mock test as if you were the examiner. Note each fault you see, then compare with the debrief.',
        },
        { slug: 'more-test-routes', kind: 'text', title: 'More test routes', summary: 'Route rides for eight test centres.', body: TEST_ROUTES },
      ],
    },
  ],
}
