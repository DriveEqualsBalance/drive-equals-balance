/**
 * The CBT course (/courses/cbt/): getting ready for compulsory basic training, in the order of its
 * five elements (A to E), which are its units. Uses Mod 1 and Mod 2 Pass Plan areas where they match, each with a note on
 * what CBT asks for (`onCbt`), and reading lessons for the rest. It prepares learners for the day;
 * it can't replace CBT.
 *
 * Checked against DVSA's CBT syllabus and guidance notes (December 2016), the ATB manual (March
 * 2023) and GOV.UK (December 2026). What covers what: docs/courses/mod2-and-cbt-course-outline.md.
 * Dan still needs to check the reading lessons and the notes.
 */
import { courseMeta } from './course-list'

/** An area lesson: the Pass Plan area's video, guidance and quiz, and what CBT asks for (`onCbt`). */
const area = (id, title, summary, onCbt) => ({ slug: id, kind: 'area', area: id, title, summary, onCbt })

/** A reading lesson. */
const text = (slug, title, summary, body) => ({ slug, kind: 'text', title, summary, body })

const WHAT_CBT_IS = [
  {
    heading: 'What it is',
    paragraphs: [
      'CBT (compulsory basic training) is the course most people must complete before they ride a moped or motorcycle on the road. You do it with an approved training school. It gives you the skills to ride on your own while you prepare for your full tests.',
      'It isn’t a test you pass or fail. Your instructor signs you off when they’re confident you’re ready to ride on the road alone.',
    ],
  },
  {
    heading: 'The five elements',
    list: [
      'A. Introduction: what the day involves, your kit and an eyesight check',
      'B. On-site training: the controls, basic checks, the stand, wheeling the bike and starting the engine',
      'C. On-site riding: moving off, stopping, slow control, gears, U-turns and looking behind',
      'D. On-road training: a talk about the law, being seen, speed, space and hazards',
      'E. On-road riding: at least two hours on real roads with your instructor',
    ],
  },
  {
    heading: 'How you move through it',
    paragraphs: [
      'CBT is split into five elements, and they always run in that order. You start the next one when your instructor is happy with the last. If you’ve ridden before you may move faster, but nobody skips one, and everyone does the full two hours on the road.',
      'Plan for a full day. Some people need longer, and that’s normal.',
    ],
  },
  {
    heading: 'This course and your CBT',
    paragraphs: [
      'This course is arranged by the same five elements, so you arrive knowing what to expect. It can’t replace CBT: only an approved training school can sign you off.',
    ],
  },
]

const CBT_RULES = [
  {
    heading: 'Before CBT',
    list: [
      'You need a licence that lets you ride as a learner, such as a GB provisional. You don’t need a theory test first.',
      'You can take CBT from 16 to ride a moped, and from 17 to ride a motorcycle.',
    ],
  },
  {
    heading: 'After CBT',
    list: [
      'From 16 you can ride a moped. From 17 you can ride a motorcycle up to 125cc and 11kW.',
      'Show L plates on the front and back. In Wales you can use L plates, D plates or both.',
      'As a learner you can’t carry a passenger or ride on a motorway.',
      'Pass your theory test and full test within two years, or take CBT again to keep riding.',
    ],
  },
  {
    heading: 'If you drive a car',
    list: [
      'Passed your car test before 1 February 2001? You can ride a moped up to 50cc without CBT. You need CBT for anything bigger.',
      'Passed on or after that date? Once you’ve done CBT you can ride a moped up to 50cc without L plates, for as long as your car licence lasts.',
      'On a 125cc motorcycle you’re still a learner: L plates, no passengers and the two-year limit.',
    ],
  },
  {
    heading: 'Check before you ride',
    paragraphs: ['These rules can change, and a few people are exempt. Check GOV.UK before you book.'],
  },
]

const THE_DAY = [
  {
    heading: 'What to bring',
    list: [
      'Your driving licence. The school has to check who you are and what you’re allowed to ride.',
      'Your glasses or contact lenses, if you need them to read a number plate at 20 metres.',
      'Riding kit, or the clothes the school asks for. They can stop the course, and charge you to come back, if yours isn’t suitable.',
      'Food, water and warm layers. You’ll be outside for most of the day.',
    ],
  },
  {
    heading: 'Before you book',
    list: [
      'Ask what the price includes: bike hire, kit, insurance, and any extra training if you need more than a day.',
      'Ask for the terms in writing, including what happens if you’re late or the weather is bad.',
      'Decide whether to train on a geared bike or an automatic. The lesson “Geared or automatic” explains the difference.',
    ],
  },
  {
    heading: 'How many learners there’ll be',
    list: [
      'On the practice pad: up to four learners to each instructor.',
      'On the road: up to two learners to each instructor.',
      'If there are more than that, or your road ride is under two hours, the course isn’t being run properly. You can tell DVSA.',
    ],
  },
  {
    heading: 'Get the most from it',
    list: [
      'Say if you don’t understand. Your instructor has to know that you’ve got it, not just that the group has.',
      'Ask to see something again, or for more time on it.',
      'Ask for a break when you need one. You learn badly when you’re cold, tired or hungry.',
    ],
  },
]

const WHAT_TO_WEAR = [
  {
    heading: 'Your helmet',
    list: [
      'The law says you must wear one that meets safety standards. The label shows it: a BSI Kitemark or a UN “E” mark.',
      'It should fit snugly all round and stay put when you shake your head. Fasten the strap every time.',
      'Never buy a second-hand helmet. Damage doesn’t always show.',
      'Replace it after any serious knock, even if it looks fine.',
      'Clean it the way the maker says. Only use paint or stickers the maker allows, as some weaken the shell.',
    ],
  },
  {
    heading: 'Your visor or goggles',
    list: [
      'They keep wind, rain, insects and grit out of your eyes. They must meet safety standards too.',
      'Clean them with warm soapy water, never petrol or solvents.',
      'Don’t wear a tinted visor, goggles or glasses in the dark or when it’s hard to see.',
    ],
  },
  {
    heading: 'The rest of your kit',
    list: [
      'Gloves: cold, wet hands lose control of the levers, and hands go down first in a fall.',
      'Boots that support and cover your ankles.',
      'A jacket and trousers made for riding, with armour. Some schools accept heavy denim for CBT, but riding kit protects you far better.',
    ],
  },
  {
    heading: 'Being easy to see',
    list: [
      'Wear a light or bright helmet, and a fluorescent jacket, bib or belt, in daylight.',
      'Fluorescent doesn’t work at night. Add reflective strips for the dark.',
      'Check you can be seen from the side as well as the front and back.',
    ],
  },
]

const GEARED_OR_AUTOMATIC = [
  {
    heading: 'Geared bikes',
    list: [
      'Left hand: clutch. Left foot: gear lever.',
      'Right hand: throttle and front brake. Right foot: rear brake.',
      'You change gear yourself, so there’s more to learn on the day.',
    ],
  },
  {
    heading: 'Automatic (“twist and go”) scooters',
    list: [
      'No clutch and no gear lever. Twist the throttle and it goes.',
      'On most, the left hand lever is the rear brake and the right hand lever is the front brake.',
      'The bike can move as soon as you open the throttle, so hold a brake on whenever the engine is running and you’re stopped.',
    ],
  },
  {
    heading: 'Which to train on',
    paragraphs: [
      'Your CBT certificate covers both. If you plan to ride a geared bike, train on one, so you learn the gears with an instructor beside you. If you train on an automatic, ask to be shown how gears work.',
    ],
  },
  {
    heading: 'Find these on your bike',
    paragraphs: ['Bikes differ. Before you ride any bike, find each of these without the engine running:'],
    list: [
      'Throttle, front brake and rear brake',
      'Clutch and gear lever, if it has them',
      'Ignition, starter and engine cut-off (kill) switch',
      'Indicators, horn and light switches',
      'Fuel tap, choke and kick starter, on some older bikes',
      'Speedometer and warning lights',
    ],
  },
]

const BASIC_CHECKS = [
  {
    heading: 'Why you check',
    paragraphs: [
      'A fault can cause a crash, and riding a bike that isn’t roadworthy, with worn tyres for example, can get you prosecuted. If you can’t do a check yourself, ask someone who knows how to do it regularly.',
    ],
  },
  {
    heading: 'Tyres',
    list: [
      'Look for cuts, bulges and anything stuck in the rubber.',
      'Motorcycle: at least 1mm of tread across three-quarters of the width, all the way round.',
      'Moped: you must be able to see the tread pattern.',
      'Check pressures when the tyres are cold, against the figures in the handbook.',
    ],
  },
  {
    heading: 'Lights and electrics',
    list: [
      'Headlight, tail light and indicators, front and back.',
      'The brake light, using each brake on its own.',
      'The horn, somewhere it won’t disturb anyone.',
    ],
  },
  {
    heading: 'Fluids, brakes and chain',
    list: [
      'Engine oil, and coolant if the bike is liquid cooled.',
      'Fuel: enough for the trip.',
      'Brake fluid level, and that both brakes feel firm.',
      'The chain, if it has one: not loose, not dry and not worn.',
    ],
  },
  {
    heading: 'What you’ll do on CBT',
    paragraphs: [
      'Everyone needs to say what they’re looking for on the tyres and check that the electrics work. Your instructor also shows you the other checks.',
    ],
  },
]

const START_AND_STOP = [
  {
    heading: 'Starting the engine',
    list: [
      'Get into a balanced position, holding the front brake.',
      'Check the stand is up. Many bikes won’t run in gear with the side stand down.',
      'Turn the ignition on. Turn the fuel tap on if the bike has one.',
      'Check it’s in neutral: look for the green light, then roll the bike slightly to be sure. On an automatic, hold the brake on.',
      'Check the kill switch is set to run, then press the starter. Keep the throttle closed.',
    ],
  },
  {
    heading: 'Stopping and leaving the bike',
    list: [
      'Stop, find neutral and switch the engine off with the key, or with the kill switch and then the key.',
      'Hold the front brake while you get off.',
      'Put the bike on its stand on firm, level ground.',
      'Turn the fuel tap off if it has one, lock the steering and take the key.',
    ],
  },
  {
    heading: 'Try not to',
    list: [
      'Blip the throttle as you start: in gear, the bike will jump forward.',
      'Leave the ignition on after using the kill switch. It drains the battery.',
      'Park on soft ground or facing downhill, where the bike can roll off its stand.',
    ],
  },
]

const OSM_PSL = [
  {
    heading: 'One routine for every hazard',
    paragraphs: [
      'OSM-PSL is the order you do things in before you turn, change lane or pass something. You learn it on the practice pad and use it all the time on the road.',
    ],
    list: [
      'Observation: check your mirrors, and over your shoulder if you need to.',
      'Signal: if it would help anyone.',
      'Manoeuvre: this is where PSL comes in.',
      'Position: move to the right place in the road.',
      'Speed: slow down, and pick the right gear.',
      'Look: check it’s clear, including a last look over your shoulder, before you go.',
    ],
  },
  {
    heading: 'Turning right into a side road',
    list: [
      'Check your mirrors and right shoulder, then signal right.',
      'Move to just left of the centre line when it’s safe.',
      'Slow down and choose your gear.',
      'Look for oncoming traffic, and for people crossing the road you’re turning into: give way to them.',
      'Take a lifesaver look over your right shoulder, then turn.',
      'Cancel your signal. Most bikes don’t do it for you.',
    ],
  },
  {
    heading: 'Why mirrors aren’t enough',
    paragraphs: [
      'Mirrors, your helmet and the way you sit all leave blind spots big enough to hide a car or a bike. Set your mirrors once you’re sitting on the bike, then look over your shoulder for what they miss.',
      'Riders miss people too. Look for cyclists and pedestrians as carefully as you want drivers to look for you.',
    ],
  },
  {
    heading: 'On the practice pad',
    paragraphs: [
      'You’ll ride pretend left and right turns using the routine. It doesn’t need to be perfect yet. Your instructor wants to see you trying to look every time, and checks it properly on the road.',
    ],
  },
]

const LEGAL_TO_RIDE = [
  {
    heading: 'You',
    list: [
      'A valid licence for the bike, and your CBT certificate.',
      'A helmet, fastened.',
      'Glasses or contact lenses, if you need them to meet the eyesight rule.',
    ],
  },
  {
    heading: 'The bike',
    list: [
      'Registered, and taxed even if the tax costs nothing.',
      'Insured for you and for how you use it. Third party is the legal minimum. Commuting and paid delivery work need cover that includes them.',
      'A current MOT once it’s more than three years old.',
      'L plates front and back that can be seen clearly and haven’t been cut down.',
      'Roadworthy: tyres, brakes and lights all working.',
    ],
  },
  {
    heading: 'Lights',
    list: [
      'Ride with a dipped headlight in the day, or daytime running lights if your bike has them. It helps drivers see you.',
      'Use your headlight at night and whenever it’s hard to see.',
      'Only use fog lights when you can’t see more than about 100 metres, and turn them off when it clears.',
    ],
  },
  {
    heading: 'The Highway Code',
    paragraphs: [
      'Read it before CBT: your instructor asks you questions on it. Rules 83 to 88 are for motorcyclists. The rest tells you what other people on the road should do, which helps you predict them.',
    ],
  },
]

const FIT_TO_RIDE = [
  {
    heading: 'Alcohol and drugs',
    list: [
      'Don’t drink at all if you’re going to ride. There’s a legal limit, and it’s lower in Scotland than in England and Wales, but any alcohol slows you down and affects your balance.',
      'You can still be over the limit the next morning.',
      'Never ride after taking illegal drugs.',
    ],
  },
  {
    heading: 'Medicines',
    paragraphs: [
      'Some prescription and over-the-counter medicines, such as certain hay fever and cold remedies, make you drowsy. Read the leaflet, and ask your pharmacist if you can ride.',
    ],
  },
  {
    heading: 'Your mood',
    list: [
      'Anger, grief, worry and even excitement take your mind off the road.',
      'If you’ve just had an argument, wait until you’ve calmed down.',
      'If a driver cuts you up, drop back and let them go. Reacting puts you at risk, not them.',
    ],
  },
  {
    heading: 'Tired or cold',
    paragraphs: [
      'Both slow your reactions. Stop, warm up and rest. On CBT, tell your instructor: they need to know you’re fit to go out on the road.',
    ],
  },
]

const BEING_SEEN = [
  {
    heading: 'Why riders are at risk',
    paragraphs: [
      'You have no seat belt, airbag or metal around you, so a small bump for a car can badly hurt you. You’re also narrow and easy to miss, above all at junctions, where drivers often look straight past a bike.',
    ],
  },
  {
    heading: 'Where drivers miss you',
    list: [
      'Waiting to pull out of a side road, looking for something car-sized.',
      'Turning right across you.',
      'Changing lane, when you’re in their blind spot.',
      'When you’re hidden by a van, a parked car, a bend or low sun.',
    ],
  },
  {
    heading: 'What you can do',
    list: [
      'Ride where you can be seen in mirrors and from side roads, usually the middle of your lane.',
      'Assume a driver hasn’t seen you, even if they’ve looked at you. Slow down and be ready to stop.',
      'Don’t sit beside or close behind large vehicles.',
      'Keep space around you: ahead, behind and to the sides. If someone follows too closely, leave a bigger gap in front.',
      'Look behind before you change speed or direction, early enough to change your plan.',
    ],
  },
]

const READING_THE_ROAD = [
  {
    heading: 'Look for clues',
    paragraphs: ['Look as far ahead as you can and ask “what might happen next?” For example:'],
    list: [
      'A parked car with someone in it, or its wheels turned: a door may open, or it may pull out.',
      'A bus at a stop: people may step out from in front of it.',
      'A ball, or children on the pavement: someone may run out.',
      'A line of trees, hedges or lamp posts that curves: the road probably does too.',
      'Mud, or a farm sign: a tractor could be round the bend.',
    ],
  },
  {
    heading: 'Surfaces that catch riders out',
    list: [
      'Wet leaves, mud, gravel and spilt diesel, which can look like a rainbow on a wet road.',
      'Metal drain covers and painted lines, when they’re wet.',
      'Potholes and raised edges.',
      'Be upright, smooth and slow over them. Brake before, not on them.',
    ],
  },
  {
    heading: 'Weather and space',
    list: [
      'Dry: at least two seconds behind the vehicle in front. Pick a lamp post, and count from when they pass it.',
      'Wet: at least four seconds.',
      'Ice or snow: don’t ride. It can take ten times as far to stop.',
      'Side winds: watch for gusts at gaps in hedges and buildings, and when you pass lorries.',
    ],
  },
  {
    heading: 'The right speed',
    paragraphs: [
      'The limit is the most you can do, not a target. Always be able to stop, on your own side of the road, in the distance you can see is clear.',
    ],
  },
]

const ROAD_RIDE = [
  {
    heading: 'What happens',
    list: [
      'You ride for at least two hours, not counting breaks. There may be one other learner.',
      'Your instructor rides with you and talks to you by radio. They choose the route and set the pace.',
      'They start you somewhere manageable and build up as you gain confidence.',
    ],
  },
  {
    heading: 'What you’ll ride through',
    list: [
      'Junctions, roundabouts and traffic lights',
      'Pedestrian crossings',
      'Hills and bends',
      'Parked cars and other things in your way',
      'You’ll also do a U-turn and an emergency stop on the road.',
    ],
  },
  {
    heading: 'What your instructor looks for',
    list: [
      'You’re in control of the bike all the time.',
      'You look properly before you do anything.',
      'You’re in the right place on the road and move early for hazards.',
      'Other people can tell what you’re going to do.',
      'You follow signs, signals and road markings.',
    ],
  },
  {
    heading: 'If you’re not sure what to do',
    list: [
      'Don’t guess and don’t rush. Slow down, and if you need to, stop somewhere safe.',
      'If you miss an instruction or lose your instructor, carry on safely along the road you’re on. They’ll come back to you.',
      'If you’re in the wrong lane, go where the lane goes. You can always turn round later.',
      'If you stall: brake on, clutch in, restart, look all round, then go.',
    ],
  },
]

const SIGN_OFF = [
  {
    heading: 'Are you ready? On the pad',
    paragraphs: ['Before the road ride, you should be able to say yes to these:'],
    list: [
      'I can find and use every control without looking down.',
      'I can start, stop and park the bike safely.',
      'I can move off, ride slowly, do a figure of 8 and a U-turn, and stop where I mean to.',
      'I can stop quickly using both brakes and stay in control.',
      'I can change gear smoothly, if my bike has gears.',
      'I look behind before I move, turn or stop.',
    ],
  },
  {
    heading: 'Are you ready? On the road',
    list: [
      'I use OSM-PSL without being told to.',
      'I can deal with junctions, roundabouts, lights and crossings.',
      'I can choose a safe speed and gap for the road and the weather.',
      'I know what to do when I’m unsure.',
      'I’d feel safe riding home on my own.',
    ],
  },
  {
    heading: 'Getting signed off',
    paragraphs: [
      'The instructor who took your road ride decides. If you’re ready, they sign and give you your certificate of completion (DL196) that day. Check your details are right before you leave, and keep it safe: you’ll need it for your tests. If you lose it, ask the school for a copy.',
      'If you’re not ready yet, they’ll tell you what to work on and you come back for more training. That isn’t a fail.',
    ],
  },
  {
    heading: 'What next',
    list: [
      'Start on quiet roads you know, in daylight and good weather, and build up.',
      'Consider more lessons before you try busy or fast roads. CBT only covers the basics.',
      'Book your theory test in good time. Your two years go quickly.',
      'Then take Module 1 and Module 2 for your full licence.',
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
      id: 'element-a',
      element: 'A',
      title: 'Introduction',
      lessons: [
        text('what-cbt-is', 'What CBT is', 'The five elements, and why it isn’t a test.', WHAT_CBT_IS),
        text('cbt-rules', 'The rules on a CBT', 'What you can ride, and for how long.', CBT_RULES),
        text('cbt-day', 'Booking and the day', 'What to ask, what to bring and how the day runs.', THE_DAY),
        {
          slug: 'cbt-changes',
          kind: 'video',
          video: 'cbtChanges',
          title: 'Changes coming to CBT',
          summary: 'DVSA plans that could affect your CBT.',
          intro: 'Dan explains DVSA’s plans for CBT and learner licences. The public consultation closed in May 2026. Check GOV.UK for what has been decided since.',
        },
        text('what-to-wear', 'What to wear', 'Helmet, visor, gloves, boots and protective kit.', WHAT_TO_WEAR),
        {
          slug: 'first-jacket',
          kind: 'video',
          video: 'firstJacket',
          title: 'Your first jacket',
          summary: 'What to look for in your first riding jacket.',
          intro: 'What protection a riding jacket gives and what to look for when you buy your first one.',
        },
        area('m2-eyesight', 'Eyesight check', 'Reading a number plate from 20 metres.', [
          'This is one of the first things you do on the day. If you wear glasses or contact lenses to pass it, you must wear them for the whole course and every time you ride.',
          'Get your eyes tested at least every two years, and sooner if your sight changes.',
        ]),
      ],
    },
    {
      id: 'element-b',
      element: 'B',
      title: 'On-site training',
      lessons: [
        {
          slug: 'cbt-controls',
          kind: 'video',
          video: 'controls',
          title: 'The controls',
          summary: 'Every control on a motorcycle.',
          intro: 'Every control you’ll use on your CBT, on a 125cc bike. Learn where each one is before the day: you’ll be asked to point them out and show how you’d use them.',
        },
        text('geared-or-automatic', 'Geared or automatic', 'How a scooter’s controls differ, and which to train on.', GEARED_OR_AUTOMATIC),
        area('m1-control-throttle', 'Throttle', 'Smooth, steady throttle.', [
          'Your instructor explains what the throttle does before you ride. Be ready to show how you’d open it gently and close it fully.',
        ]),
        area('m1-control-clutch', 'Clutch and the friction point', 'Controlling speed with the clutch.', [
          'If you’re training on a geared bike, finding the friction point is one of the first things you’ll practise. Automatics don’t have a clutch, so on one of those this lesson is just for interest.',
        ]),
        area('m1-control-front-brake', 'Front brake', 'Squeezing it on gently.', [
          'You need to know which control works which brake on your bike, and to use both brakes together for normal stops.',
        ]),
        area('m1-control-rear-brake', 'Rear brake', 'Steadying the bike at low speed.', [
          'On a geared bike it’s the right foot pedal. On most automatic scooters it’s the left hand lever. Find it before you move.',
        ]),
        text('basic-checks', 'Checks before you ride', 'Tyres, electrics, fluids and chain.', BASIC_CHECKS),
        area('m2-safety-questions', 'Practise the checks', 'Showing and explaining each check.', [
          'You don’t get marked questions on CBT, but your instructor will ask you to show and explain checks like these. They come up again on your Module 2 test.',
        ]),
        area('m1-stand', 'Using the stand', 'Getting the bike on and off its stand.', [
          'You’ll take the bike off its stand and put it back without losing control or hurting yourself. If it has a side stand and a centre stand, you’ll learn both.',
          'Use your body weight, not your back. Ask to be shown again if it feels heavy.',
        ]),
        area('m1-manual-handling', 'Wheeling the bike', 'Moving the bike without the engine.', [
          'You’ll wheel the bike forwards, turning left and right, and stop it with the brake.',
          'Feel how the weight shifts as you turn. Brake gently and with the bars straight: braking hard mid-turn can pull the bike over.',
        ]),
        text('start-and-stop', 'Starting and stopping the engine', 'A safe routine, every time.', START_AND_STOP),
      ],
    },
    {
      id: 'element-c',
      element: 'C',
      title: 'On-site riding',
      lessons: [
        area('m2-move-away-safety', 'Moving off safely', 'Mirrors and a shoulder check before you go.', [
          'This is your first time riding the bike. Your instructor may let you get steady first and add the looking a little later, or teach both together.',
          'If you stall, don’t panic: brake on, clutch in, restart, look round again, then go.',
        ]),
        area('m1-control-balance', 'Balance at walking pace', 'Keeping your balance when you’re barely moving.', [
          'Look where you want to go, not at the front wheel. Put a foot down if you need to: you’re here to learn it.',
        ]),
        area('m1-slow-ride', 'Slow riding', 'Riding slowly in a straight line.', [
          'You need to ride slowly under full control. It’s what gets you through queues and junctions later in the day.',
        ]),
        area('m1-figure-eight', 'Figure of 8', 'Turning both ways under control.', [
          'You’ll ride a figure of 8 on the pad. It doesn’t have to be as tight as in the video, which is for Module 1.',
        ]),
        {
          slug: 'cbt-gears',
          kind: 'video',
          video: 'gears',
          title: 'Gears',
          summary: 'Changing up and down, and which gear to be in.',
          intro: 'On CBT you’ll change up and down the gears on the pad before you ride on the road. This explains when to change. On an automatic you won’t change gear, but it’s worth knowing.',
        },
        area('m1-controlled-stop', 'Stopping', 'Stopping smoothly where you mean to.', [
          'You’ll ride in a straight line and stop at a planned point, using both brakes smoothly. There’s no set speed.',
          'Think about how you’d change it in the wet: start earlier and squeeze more gently.',
        ]),
        area('m1-emergency-stop', 'Emergency stop', 'Stopping quickly and safely.', [
          'You’ll do this on the pad, then again on the road. There’s no speed trap: the 50 km/h in the video is for Module 1.',
          'Use both brakes, squeeze progressively and keep the bike upright. Look all round before you move off again.',
        ]),
        area('m1-u-turn', 'U-turn', 'Turning in the road.', [
          'You’ll do this on the pad, then again on the road. What matters is control and looking all round before you turn.',
        ]),
        area('m1-rear-observation', 'Lifesavers', 'Looking behind before you move.', [
          'You need to know why you look behind before every manoeuvre and where your blind spots are, then do it as you ride.',
        ]),
        text('osm-psl', 'The OSM-PSL routine', 'The order to do things in before every turn.', OSM_PSL),
      ],
    },
    {
      id: 'element-d',
      element: 'D',
      title: 'On-road training',
      lessons: [
        text('legal-to-ride', 'Legal to ride', 'What you and the bike need to be on the road.', LEGAL_TO_RIDE),
        text('fit-to-ride', 'Fit to ride', 'Alcohol, medicines, mood and tiredness.', FIT_TO_RIDE),
        text('being-seen', 'Being seen and riding defensively', 'Why drivers miss riders, and what you can do.', BEING_SEEN),
        text('reading-the-road', 'Reading the road', 'Clues, surfaces, weather and space.', READING_THE_ROAD),
        area('m2-awareness-planning', 'Spotting hazards', 'Looking ahead and planning for what might happen.', [
          'Your instructor will ask what clues you’d look for and what they’d make you do. Practise as a passenger in a car or on a bus: name each hazard and your plan.',
        ]),
        area('m2-use-of-speed', 'Speed', 'Riding at a safe speed for the road.', [
          'Be ready to explain how you’d change your speed for the type of road, the traffic and the weather.',
        ]),
        area('m2-following-distance', 'Following distance', 'At least two seconds behind.', [
          'Be ready to explain how you’d measure a safe gap, and how it changes when it’s wet.',
        ]),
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
      id: 'element-e',
      element: 'E',
      title: 'On-road riding',
      lessons: [
        text('road-ride', 'What to expect on the road', 'Two hours, the radio, and what to do if you’re unsure.', ROAD_RIDE),
        area('m2-junctions-approach', 'Junctions: approach', 'Slowing down early.', [
          'Your first real junctions. Start OSM-PSL early so you’re never rushed.',
        ]),
        area('m2-junctions-observation', 'Junctions: looking properly', 'Right, left and right again.', [
          'Keep looking until you’re sure. Your instructor would rather you waited than took a gap you weren’t happy with.',
        ]),
        area('m2-junctions-left', 'Turning left', 'Keeping left and checking for cyclists.', [
          'Take a last look over your left shoulder for cyclists, and give way to people crossing the road you’re turning into.',
        ]),
        area('m2-junctions-right', 'Turning right', 'Position and a safe gap.', [
          'Get into position just left of the centre line, and take a lifesaver look over your right shoulder just before you turn.',
        ]),
        area('m2-positioning-lanes', 'Roundabouts and lanes', 'Choosing your lane early.', [
          'Your route should include roundabouts. Picture a clock, with you coming in at 6. Unless signs or markings say otherwise, use the left lane for exits up to 12 o’clock and the right lane for exits after it.',
          'Give way to traffic from your right. Signal left once you’ve passed the exit before yours, and check your left shoulder before you leave.',
        ]),
        area('m2-signs-traffic-lights', 'Traffic lights', 'Ready to stop, and safe to go.', [
          'Your route should include traffic lights. On green, check the junction is clear before you go.',
        ]),
        area('m2-pedestrian-crossings', 'Pedestrian crossings', 'Spotting them early and giving way.', [
          'Your route should include crossings. Look for people walking towards one, not just those already on it.',
        ]),
        area('m2-move-away-control', 'Hills', 'Moving off uphill without rolling back.', [
          'Your route should include hills. To move off uphill on a geared bike, hold the rear brake, find the friction point, then release the brake as the bike starts to pull.',
          'Going downhill, use a lower gear and brake earlier.',
        ]),
        area('m2-clearance', 'Parked cars and obstructions', 'Leaving room and moving out early.', [
          'Look behind, then move out early and smoothly. Leave at least a door’s width. If something is coming the other way and there isn’t room, wait.',
        ]),
        area('m2-positioning-normal', 'Road position', 'Riding where you can see and be seen.', [
          'Start from the middle of your lane, then move for hazards and to see better. Don’t ride in the gutter.',
        ]),
        area('m2-signals-correctly', 'Signals', 'The right signal, then cancelling it.', [
          'Forgetting to cancel is very common on CBT. A signal left on can make a driver pull out on you.',
        ]),
        area('m2-bends', 'Bends', 'Slow in, look through, roll on.', [
          'Slow down before the bend, not in it, and look where you want to go.',
          'On a right-hand bend, keep to the left of your lane: you see further and stay clear of oncoming traffic. On a left-hand bend, stay around the middle of your lane.',
        ]),
        text('cbt-sign-off', 'Getting signed off', 'Check you’re ready, and what comes next.', SIGN_OFF),
      ],
    },
  ],
}
