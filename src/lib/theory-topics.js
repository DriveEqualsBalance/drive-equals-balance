/**
 * The theory test's 14 topics: id -> DVSA's title, in DVSA's order (Go's theory.Topics in
 * backend/internal/theory/topics.go). Plain data, so server-rendered pages can import it.
 */
export const TOPIC_TITLES = {
  alertness: 'Alertness',
  attitude: 'Attitude',
  'safety-motorcycle': 'Safety and your motorcycle',
  'safety-margins': 'Safety margins',
  'hazard-awareness': 'Hazard awareness',
  'vulnerable-road-users': 'Vulnerable road users',
  'other-vehicles': 'Other types of vehicle',
  'road-conditions': 'Road conditions and motorcycle handling',
  'motorway-rules': 'Motorway rules',
  'rules-of-the-road': 'Rules of the road',
  signs: 'Road and traffic signs',
  documents: 'Essential documents',
  incidents: 'Incidents, accidents and emergencies',
  loading: 'Motorcycle loading',
}

/** The 14 topic ids, in order. */
export const TOPIC_IDS = Object.keys(TOPIC_TITLES)

/**
 * What each topic is about, in our own words: a sentence or two, and what its questions cover.
 * Shown at the top of the topic's page.
 */
export const TOPIC_INTROS = {
  alertness: {
    summary: 'Staying switched on: seeing what’s happening around you early, and noticing when tiredness, distraction or your own mood is eating into that.',
    covers: ['Observation and rear checks before you change speed or position', 'Lifesavers and blind spots', 'Fatigue and when to stop for a break', 'Phones, sat navs and other distractions'],
  },
  attitude: {
    summary: 'How you ride around other people: patience, courtesy and leaving others room, even when they get it wrong.',
    covers: ['Following distances and not pressuring the vehicle ahead', 'Giving way and letting others merge', 'Horn and headlight flashes: what they mean and don’t', 'Riding in a group'],
  },
  'safety-motorcycle': {
    summary: 'Keeping your bike roadworthy and yourself protected, and riding in a way that’s kinder to the environment.',
    covers: ['Tyres, brakes, chain and lights', 'Helmets, visors and protective clothing', 'Being seen by day and at night', 'Fuel use, noise and emissions'],
  },
  'safety-margins': {
    summary: 'The space and time you need to stop or react, and how weather and road surfaces change them.',
    covers: ['Stopping distances and the two-second rule', 'Riding in rain, ice, fog and wind', 'Braking and cornering on poor surfaces', 'Contraflows and lane closures'],
  },
  'hazard-awareness': {
    summary: 'Spotting what could go wrong before it does, and how alcohol, drugs, medicine and your health affect that.',
    covers: ['Reading the road ahead for developing hazards', 'What other road users might do next', 'Alcohol, drugs and medicines', 'Eyesight and health'],
  },
  'vulnerable-road-users': {
    summary: 'People who are easily hurt or easily missed: pedestrians, cyclists, horse riders, children, older people and other riders.',
    covers: ['Crossings and pedestrians in the road', 'Passing cyclists and horse riders safely', 'Schools, buses and ice-cream vans', 'Learner and new drivers'],
  },
  'other-vehicles': {
    summary: 'Sharing the road with vehicles that behave differently from yours: lorries, buses, trams, tractors and more.',
    covers: ['Large vehicles’ blind spots and wide turns', 'Turbulence and spray when overtaking', 'Trams, buses and slow-moving vehicles', 'Vehicles with flashing amber lights'],
  },
  'road-conditions': {
    summary: 'How the road under your wheels and the weather around you change how a motorcycle handles.',
    covers: ['Wet, icy, gravelly and painted surfaces', 'Cornering, counter-steering and road camber', 'Riding at night and in poor visibility', 'Traffic calming and road works'],
  },
  'motorway-rules': {
    summary: 'Joining, riding on and leaving motorways safely, and what to do when something goes wrong on one.',
    covers: ['Joining, lane discipline and overtaking', 'Motorway signals and smart motorways', 'Breakdowns and the hard shoulder', 'Who can and can’t use motorways'],
  },
  'rules-of-the-road': {
    summary: 'The everyday rules: speed limits, junctions, roundabouts, lanes, overtaking, parking and towing.',
    covers: ['Speed limits for different roads', 'Junctions, roundabouts and right of way', 'Where you mustn’t overtake, stop or park', 'Lane markings and one-way streets'],
  },
  signs: {
    summary: 'Reading signs, road markings and signals: what they mean, and what shape and colour tell you before you can read them.',
    covers: ['Orders, warnings and information signs', 'Road markings and lines', 'Traffic lights and signals from police and others', 'Signs on motorways and at road works'],
  },
  documents: {
    summary: 'The paperwork for riding legally: your licence, insurance, tax and MOT, and what a learner rider may and may not do.',
    covers: ['Provisional licences, CBT and licence categories', 'Insurance, vehicle tax and MOT', 'Registering and buying a motorcycle', 'Penalty points and new-rider rules'],
  },
  incidents: {
    summary: 'What to do if you come across, or are involved in, a crash, a breakdown or another emergency.',
    covers: ['Making the scene safe and calling for help', 'Basic first aid, and not removing a rider’s helmet', 'Breakdowns, tunnels and level crossings', 'What you must report, and to whom'],
  },
  loading: {
    summary: 'Carrying a passenger, luggage or a trailer, and how the extra weight changes the way your bike behaves.',
    covers: ['Carrying a passenger safely', 'Packing luggage and keeping weight low and central', 'Tyre pressures, suspension and headlights when loaded', 'Towing a trailer'],
  },
}
