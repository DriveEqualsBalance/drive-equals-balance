/**
 * The CBT course (/courses/cbt/): getting ready for compulsory basic training, in the order of its
 * five parts (A to E). Uses Mod 1 and Mod 2 Pass Plan areas where they match, and reading lessons
 * where there's no video yet (parts A and D). It prepares learners for the day; it can't replace CBT.
 * Outline: docs/courses/mod2-and-cbt-course-outline.md. The reading lessons are a first draft for Dan to check.
 */
import { courseMeta } from './course-list'

/** An area lesson: the Pass Plan area's video, guidance and quiz. */
const area = (id, title, summary) => ({ slug: id, kind: 'area', area: id, title, summary })

const WHAT_CBT_IS = [
  {
    heading: 'What it is',
    paragraphs: [
      'CBT (compulsory basic training) is the course you must complete before you ride a moped or motorcycle on the road. You do it in a day with an approved training school, on their bike or your own.',
      'It isn’t a test you pass or fail. Your instructor signs you off when they’re happy you can ride safely on your own. If you need more time, you come back for more training.',
    ],
  },
  {
    heading: 'The five parts',
    list: [
      'A. Introduction: your eyesight, the kit and what the day involves',
      'B. Practical on-site training: the controls, checks and the stand',
      'C. Practical on-site riding: moving off, stopping, slow control, U-turns and gears',
      'D. Practical on-road training briefing: being seen, speed, space and riding defensively',
      'E. Practical on-road riding: at least two hours on real roads with your instructor',
    ],
  },
  {
    heading: 'This course and your CBT',
    paragraphs: [
      'This course follows those five parts so you arrive knowing what to expect and get more out of the day. It can’t replace CBT: only an approved training school can sign you off.',
    ],
  },
]

const CBT_RULES = [
  {
    heading: 'Before CBT',
    list: [
      'You need a provisional licence. You don’t need a theory test for CBT.',
      'You can take CBT from 16 for a moped, and from 17 for a motorcycle.',
    ],
  },
  {
    heading: 'After CBT',
    list: [
      'You can ride a moped (from 16) or a motorcycle up to 125cc and 11kW (from 17) on the road.',
      'L plates front and back (D plates in Wales).',
      'No pillion passengers and no motorways.',
      'The bike needs insurance, road tax and, once it’s old enough, an MOT.',
      'Your certificate (DL196) lasts two years. Pass your full test within two years, or take CBT again.',
    ],
  },
  {
    heading: 'Check before you ride',
    paragraphs: ['These rules can change. Check the current ones on GOV.UK before you book.'],
  },
]

const WHAT_TO_WEAR = [
  {
    heading: 'What you need',
    list: [
      'A helmet that meets the UK standard. The law requires one; the training school may lend you one.',
      'Gloves made for riding, even in summer.',
      'Boots that cover your ankles.',
      'A jacket and trousers made for riding, with armour. Jeans and a hoodie give almost no protection in a fall.',
      'Something bright or reflective, so drivers see you.',
    ],
  },
  {
    heading: 'On the day',
    paragraphs: [
      'Ask the school what they lend and what you need to bring. Wear layers: you’ll be outside most of the day, and stopping and starting on the pad gets cold.',
    ],
  },
]

const BEING_SEEN = [
  {
    heading: 'Be seen',
    paragraphs: [
      'Most crashes with cars happen at junctions, where a driver “didn’t see” the rider. Ride where drivers will see you, use your lights, and wear something bright.',
    ],
  },
  {
    heading: 'Ride defensively',
    list: [
      'Assume a driver at a junction hasn’t seen you until you’re sure they have.',
      'Leave space ahead, so you have time to react, and room to the side when you can.',
      'Slow down for bad weather: wet roads, painted lines and drain covers are slippery.',
      'Never ride after drinking or taking drugs, or when you’re very tired.',
    ],
  },
  {
    heading: 'Your road ride',
    paragraphs: [
      'Your instructor talks to you by radio. If you miss an instruction, carry on safely: they’ll repeat it.',
    ],
  },
]

const SIGN_OFF = [
  {
    heading: 'Getting signed off',
    paragraphs: [
      'At the end of the road ride your instructor decides whether you’re safe to ride on your own. If you are, they give you your certificate (DL196). If not, they’ll tell you what to work on and book more training.',
    ],
  },
  {
    heading: 'What next',
    list: [
      'Keep riding with care: most new riders’ crashes happen in the first few months.',
      'Book your theory test when you’re ready to go for your full licence.',
      'Then take Module 1 and Module 2. The Module 1 and Module 2 courses here take you through both.',
    ],
  },
]

/** @type {import('./courses').Course} */
export const cbtCourse = {
  id: 'course-cbt',
  module: 'cbt',
  title: courseMeta('cbt').title,
  stage: courseMeta('cbt').stage,
  blurb: 'Get ready for your CBT: the controls, the practice pad and your first road ride.',
  lede: 'Get ready for your compulsory basic training, in the order of the day: the bike, the practice pad and your first road ride. It prepares you for CBT; it doesn’t replace it. Do the lessons in any order.',
  units: [
    {
      id: 'about',
      title: 'About CBT',
      lessons: [
        { slug: 'what-cbt-is', kind: 'text', title: 'What CBT is', summary: 'The five parts, and why it isn’t a test.', body: WHAT_CBT_IS },
        { slug: 'cbt-rules', kind: 'text', title: 'The rules on a CBT', summary: 'What you can ride, and for how long.', body: CBT_RULES },
        {
          slug: 'cbt-changes',
          kind: 'video',
          video: 'cbtChanges',
          title: 'Changes coming to CBT',
          summary: 'DVSA plans that could affect your CBT.',
          intro: 'Dan explains DVSA’s plans for CBT and learner licences. Check GOV.UK for what has changed since.',
        },
      ],
    },
    {
      id: 'getting-ready',
      title: 'Getting ready',
      lessons: [
        area('m2-eyesight', 'Eyesight check', 'Reading a number plate from 20 metres.'),
        { slug: 'what-to-wear', kind: 'text', title: 'What to wear', summary: 'Helmet, gloves, boots and protective kit.', body: WHAT_TO_WEAR },
        {
          slug: 'first-jacket',
          kind: 'video',
          video: 'firstJacket',
          title: 'Your first jacket',
          summary: 'What to look for in your first riding jacket.',
          intro: 'What protection a riding jacket gives and what to look for when you buy your first one.',
        },
      ],
    },
    {
      id: 'the-bike',
      title: 'The bike',
      lessons: [
        {
          slug: 'cbt-controls',
          kind: 'video',
          video: 'controls',
          title: 'The controls',
          summary: 'Every control on a motorcycle.',
          intro: 'Every control you’ll use on your CBT, on a 125cc bike. Learn where each one is before the day.',
        },
        area('m1-control-throttle', 'Throttle', 'Smooth, steady throttle.'),
        area('m1-control-clutch', 'Clutch and the friction point', 'Controlling speed with the clutch.'),
        area('m1-control-front-brake', 'Front brake', 'Squeezing it on gently.'),
        area('m1-control-rear-brake', 'Rear brake', 'Steadying the bike at low speed.'),
        area('m1-stand', 'Using the stand', 'Getting the bike on and off its stand.'),
        area('m1-manual-handling', 'Wheeling the bike', 'Moving the bike without the engine.'),
        area('m2-safety-questions', 'Basic checks', 'Tyres, brakes, lights and chain.'),
      ],
    },
    {
      id: 'practice-pad',
      title: 'On the practice pad',
      lessons: [
        area('m2-move-away-safety', 'Moving off safely', 'Mirrors and a shoulder check before you go.'),
        area('m1-control-balance', 'Balance at walking pace', 'Keeping your balance when you’re barely moving.'),
        area('m1-slow-ride', 'Slow riding', 'Riding slowly in a straight line.'),
        area('m1-figure-eight', 'Figure of 8', 'Turning both ways under control.'),
        {
          slug: 'cbt-gears',
          kind: 'video',
          video: 'gears',
          title: 'Gears',
          summary: 'Changing up and down, and which gear to be in.',
          intro: 'On CBT you’ll change up and down the gears on the pad before you ride on the road. This explains when to change.',
        },
        area('m1-controlled-stop', 'Stopping', 'Stopping smoothly where you mean to.'),
        area('m1-emergency-stop', 'Emergency stop', 'Stopping quickly and safely.'),
        area('m1-u-turn', 'U-turn', 'Turning in the road.'),
        area('m1-rear-observation', 'Lifesavers', 'Looking behind before you move.'),
      ],
    },
    {
      id: 'road-briefing',
      title: 'Before the road ride',
      lessons: [
        { slug: 'being-seen', kind: 'text', title: 'Being seen and riding defensively', summary: 'Junctions, space, weather and staying sharp.', body: BEING_SEEN },
        area('m2-use-of-speed', 'Speed', 'Riding at a safe speed for the road.'),
        area('m2-following-distance', 'Following distance', 'At least two seconds behind.'),
        {
          slug: 'what-drivers-get-wrong',
          kind: 'video',
          video: 'driverMistakes',
          title: 'What drivers get wrong',
          summary: 'Habits from driving that don’t work on a bike.',
          intro: 'If you already drive, some habits don’t work on a bike. Dan shows the common ones.',
        },
      ],
    },
    {
      id: 'road-ride',
      title: 'The road ride',
      lessons: [
        area('m2-junctions-approach', 'Junctions: approach', 'Slowing down early.'),
        area('m2-junctions-observation', 'Junctions: looking properly', 'Right, left and right again.'),
        area('m2-junctions-left', 'Turning left', 'Keeping left and checking for cyclists.'),
        area('m2-junctions-right', 'Turning right', 'Position and a safe gap.'),
        area('m2-positioning-normal', 'Road position', 'Riding where you can see and be seen.'),
        area('m2-signals-correctly', 'Signals', 'The right signal, then cancelling it.'),
        area('m2-bends', 'Bends', 'Slow in, look through, roll on.'),
        { slug: 'cbt-sign-off', kind: 'text', title: 'Getting signed off', summary: 'Your certificate, and what comes next.', body: SIGN_OFF },
      ],
    },
  ],
}
