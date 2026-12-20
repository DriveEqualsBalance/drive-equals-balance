/**
 * Pass Plan tool content (/pass-plan/).
 *
 * Category names and order mirror the DVSA test reports. Mod 2 is checked against the
 * blank MC-Mod2 form (Version 1.0/022020). Mod 1 is still a DRAFT until checked against a
 * real Mod 1 report.
 * The "lookingFor" and "drills" copy is placeholder advice for Dan (ideally with a
 * qualified instructor) to review. See docs/specs/test-feedback-fix.md §4.3.
 *
 * @typedef {object} ReportItem
 * @property {string} id Stable kebab-case id (used in saved plans, so don't rename casually)
 * @property {string} label Row label as written on the report (sub-item label when grouped)
 * @property {string} [plain] Plain-English name of the skill for riders before their first test (≤ ~40 chars, sentence case)
 * @property {string} [group] Parent heading on the report, e.g. "Junctions"
 * @property {string} lookingFor What the examiner wants to see (1–2 sentences)
 * @property {string[]} drills 1–3 concrete practice ideas
 * @property {boolean} [common] Shown in the shorter "common faults" view
 * @property {Array<'riding' | 'serious' | 'dangerous'>} [marks] Boxes the report has for this item (default: all three)
 * @property {keyof typeof videos} [video] Best-matching channel video; falls back to defaultVideo for the module
 */

/**
 * Drive Equals Balance YouTube videos used by the plan (youtube.com/@driveequalsbalance).
 * Titles are tidied versions of the YouTube titles. Add new videos here, then point items at them.
 * An optional `start` (seconds) links to a chapter; use a separate key for each timestamped use.
 * An optional `end` (seconds) says where that chapter stops, for counting it watched; without one it
 * runs to the next chapter listed here for the same video, or to the end of the video.
 */
export const videos = {
  // Mod 1
  mod1Tips: { id: '9nMNcVSNirk', title: 'Pass your Mod 1 first time: 16 tips' },
  manualHandling: { id: 'NJ5Tj8oeJBc', title: 'Mod 1 manual handling' },
  slalomFigureEight: { id: '42WVzo9OBtU', title: 'Slalom and figure of 8 for the Mod 1 test' },
  slowControl: { id: 'hETF6-u5HWQ', title: 'Slow control Mod 1 exercise explained' },
  uTurn: { id: 'f2rfOIckHlA', title: 'Master the U-turn in 5 minutes' },
  controlledStop: { id: '6rhTLAgyv_E', title: 'Mod 1: Controlled stop explained' },
  emergencyStop: { id: '7MFGcqXNNSQ', title: 'Mod 1: Emergency stop explained' },
  avoidance: { id: 'uDNUTPWyJFo', title: 'Mod 1: Avoidance explained' },
  counterSteering: { id: 'uDNUTPWyJFo', title: 'Mod 1: Avoidance explained (counter-steering)', start: 10 },
  mod1Observations: { id: 'hT9yL29KX5A', title: 'Mod 1: You’re still being marked' },
  // Mod 1 course only (src/lib/courses.js)
  mod1RealTest: { id: 'Y1rD2bHDNos', title: 'Real Mod 1 test failed on a Yamaha R1', start: 49, end: 295 },
  mod1MockArchie: { id: 'FsaibJXlrG0', title: 'Mod 1 mock test: Lunch on the line' },
  mod1MockZack: { id: 'YM_sZvys3cE', title: 'Mod 1 mock test: Double or quits' },
  // Controls
  controls: { id: 'zDgrKI7jG9g', title: 'Motorcycle controls explained' },
  // Whole videos for the Mod 2 and CBT courses (src/lib/courses-mod2.js, courses-cbt.js).
  mod2RealTest: { id: 'bWbnchSlmgs', title: 'Yamaha R1 on a real Mod 2 test: what can go wrong?' },
  mod2MockMitcham: { id: 'Q68MKBWmVb8', title: 'Yamaha R1 fails a Mod 2 mock test at Mitcham' },
  showMeTellMe2: { id: 'xb3ZrO0oppk', title: 'Show me, tell me (part 2)' },
  pillionQuestions: { id: 'NOQt7U-240I', title: 'Pillion questions (part 3)' },
  driverMistakes: { id: 'oSPGhqg6iWE', title: 'Driver to motorcyclist: Common mistakes' },
  firstJacket: { id: '97q1CcCVouU', title: 'Your first motorcycle jacket: what to buy' },
  cbtChanges: { id: 'E0ImST6dF1g', title: 'DVSA changes could affect your CBT and licence' },
  throttle: { id: 'yLqY9RBxPM4', title: 'Moto controls: Throttle' },
  clutch: { id: 'icX1C5pw2v8', title: 'Moto controls: Use the clutch' },
  rearBrakeSlow: { id: '0d8RCvi-tWo', title: 'Moto controls: Less is more (rear brake)' },
  gears: { id: 'cJLLzgq4lzY', title: 'Stop guessing! Know when to change gear' },
  // Mod 2
  showMeTellMe: { id: 'FxTKuOzO-vU', title: 'Show me, tell me (part 1)' },
  lifesavers: { id: 'Ut5UfP4HY9I', title: 'Why motorcyclists need lifesavers' },
  mod2Junctions: { id: 'vtoilikFYng', title: 'Mod 2 junctions explained' },
  junctionsLeft: { id: 'vtoilikFYng', title: 'Mod 2 junctions explained (turning left)', start: 29 },
  junctionsMajorMinorRight: { id: 'vtoilikFYng', title: 'Mod 2 junctions explained (turning right, major to minor)', start: 107 },
  junctionsIndicators: { id: 'vtoilikFYng', title: 'Mod 2 junctions explained (leaving your indicators on)', start: 467 },
  driverFollowingDistance: { id: 'oSPGhqg6iWE', title: 'Driver to motorcyclist: Common mistakes (following distance)', start: 106 },
  driverClearance: { id: 'oSPGhqg6iWE', title: 'Driver to motorcyclist: Common mistakes (clearance from parked cars)', start: 144 },
  driverSpeedLimits: { id: 'oSPGhqg6iWE', title: 'Driver to motorcyclist: Common mistakes (speed limits and signs)', start: 240 },
  driverPositioning: { id: 'oSPGhqg6iWE', title: 'Driver to motorcyclist: Common mistakes (road positioning)', start: 324 },
  driverProgress: { id: 'oSPGhqg6iWE', title: 'Driver to motorcyclist: Common mistakes (making progress)', start: 374 },
  mod2Route: { id: 'kMJP8ZeJJ1Q', title: 'Mitcham Mod 2 test route explained' },
  mitchamStopLeft: { id: 'kMJP8ZeJJ1Q', title: 'Mitcham Mod 2 test route explained (stopping on the left)', start: 240 },
  mitchamHillStart: { id: 'kMJP8ZeJJ1Q', title: 'Mitcham Mod 2 test route explained (hill and angled starts)', start: 758 },
  mitchamRoundaboutLanes: { id: 'kMJP8ZeJJ1Q', title: 'Mitcham Mod 2 test route explained (roundabout lane positioning)', start: 1274 },
  enfieldYellowBox: { id: 'hsbBJNQRsak', title: 'Enfield Mod 2 test route (yellow box junction)', start: 237 },
  tolworthBends: { id: 'N9mx7dkJZvg', title: 'Tolworth Mod 2 commentary ride (reading bends)', start: 622 },
  tolworthMeeting: { id: 'N9mx7dkJZvg', title: 'Tolworth Mod 2 commentary ride (meeting traffic on narrow roads)', start: 702 },
  tolworthCommentary: { id: 'N9mx7dkJZvg', title: 'Tolworth Mod 2 commentary ride (commentary riding)', start: 1517 },
  tolworthTrafficLights: { id: 'N9mx7dkJZvg', title: 'Tolworth Mod 2 commentary ride (traffic light decisions)', start: 1720 },
  tolworthCrossings: { id: 'N9mx7dkJZvg', title: 'Tolworth Mod 2 commentary ride (pedestrian crossings)', start: 1882 },
  tolworthFiltering: { id: 'N9mx7dkJZvg', title: 'Tolworth Mod 2 commentary ride (safe filtering)', start: 2167 },
}

/** Used when an item has no specific video. */
export const defaultVideo = { mod1: 'mod1Tips', mod2: 'mod2Route' }

export { YOUTUBE_VIDEOS_URL as CHANNEL_URL } from './site-links'

const OFF_ROAD = 'Practise in a safe off-road area or at your training school’s site.'

// `plain` labels are placeholder copy for Dan to review, like lookingFor and drills.
/** @type {{ mod1: ReportItem[], mod2: ReportItem[] }} */
export const reportItems = {
  mod1: [
    {
      id: 'm1-stand',
      label: 'Use of stand',
      plain: 'Getting the bike on and off its stand',
      lookingFor: 'Taking the bike on and off its stand safely and under control, without dropping it or strain.',
      drills: ['Practise rolling the bike off and onto the centre stand ten times in a row, using body weight rather than arm strength.'],
    },
    {
      id: 'm1-manual-handling', video: 'manualHandling',
      label: 'Manual handling',
      plain: 'Wheeling the bike without the engine',
      lookingFor: 'Wheeling the bike in a semicircle and into a bay without the engine, keeping it upright and balanced.',
      drills: ['Walk the bike in figure-of-eights with the engine off, holding the bars and leaning it slightly into you.', 'Use the front brake gently to stop it rolling, without snatching.'],
    },
    {
      id: 'm1-slalom', video: 'slalomFigureEight',
      label: 'Slalom',
      plain: 'Weaving through the cones',
      common: true,
      lookingFor: 'Smooth, rhythmic steering through the cones with steady speed, eyes up and looking ahead to the next gap.',
      drills: ['Set five markers about 4 m apart and ride through them, looking two cones ahead.', 'Keep a little throttle on and control speed with the clutch and rear brake. ' + OFF_ROAD],
    },
    {
      id: 'm1-figure-eight', video: 'slalomFigureEight',
      label: 'Figure of eight',
      plain: 'Riding a tight figure of eight',
      common: true,
      lookingFor: 'Tight, controlled turns in both directions without putting a foot down, using head turn and clutch control.',
      drills: ['Ride figure-of-eights around two markers, starting wide and tightening gradually.', 'Turn your head fully to look at where you want to go next. ' + OFF_ROAD],
    },
    {
      id: 'm1-slow-ride', video: 'slowControl',
      label: 'Slow ride',
      plain: 'Riding slowly in a straight line',
      common: true,
      lookingFor: 'Riding at walking pace in a straight line, upright and balanced, without stopping or putting a foot down.',
      drills: ['Ride a 10 m straight line as slowly as you can, slipping the clutch with a touch of rear brake.', 'Look at the end of the line, not the ground in front of the wheel.'],
    },
    {
      id: 'm1-u-turn', video: 'uTurn',
      label: 'U-turn',
      plain: 'Doing a U-turn inside the lines',
      common: true,
      lookingFor: 'A full U-turn within the marked area, with observation before starting and without touching the lines or putting a foot down.',
      drills: ['Mark a 6 m wide area and practise U-turns in both directions, rear observation first.', 'Turn your head early, keep the revs steady and control speed with the clutch and rear brake. ' + OFF_ROAD],
    },
    {
      id: 'm1-cornering', video: 'counterSteering',
      label: 'Cornering',
      plain: 'Riding the bend smoothly',
      common: true,
      lookingFor: 'Riding the circuit bend at a steady speed, set up before the bend, with the bike leant smoothly and under control.',
      drills: ['Practise slow-in, look-through, roll-on-throttle on a marked curve, building speed only when it feels smooth.', OFF_ROAD],
    },
    {
      id: 'm1-controlled-stop', video: 'controlledStop',
      label: 'Controlled stop',
      plain: 'Stopping smoothly at a set point',
      common: true,
      lookingFor: 'A planned, progressive stop with the front wheel inside the box, using both brakes smoothly.',
      drills: ['From about 20 mph, practise stopping with your front wheel on a chosen line, squeezing both brakes progressively.'],
    },
    {
      id: 'm1-emergency-stop', video: 'emergencyStop',
      label: 'Emergency stop',
      plain: 'Stopping quickly in an emergency',
      common: true,
      lookingFor: 'A quick, controlled stop in a straight line from at least 50 km/h (about 32 mph), using both brakes without locking up or losing control.',
      drills: ['Build up from 20 mph to test speed, squeezing the front brake progressively and keeping the bars straight and eyes up.', 'Get the timing and speed checked by your instructor. ' + OFF_ROAD],
    },
    {
      id: 'm1-avoidance', video: 'avoidance',
      label: 'Avoidance',
      plain: 'Swerving round an obstacle',
      common: true,
      lookingFor: 'A decisive swerve around the obstacle at at least 50 km/h (about 32 mph), without braking during the swerve, then stabilising the bike.',
      drills: ['Practise the swerve at lower speed, pressing the bar firmly in the direction you want to go and looking through the gap.', 'Increase speed only once the swerve is clean. ' + OFF_ROAD],
    },
    {
      id: 'm1-rear-observation', video: 'mod1Observations',
      label: 'Rear observation',
      plain: 'Checking over your shoulder',
      common: true,
      lookingFor: 'Clear, well-timed shoulder checks before moving off and before each exercise that needs one.',
      drills: ['Say “mirrors, shoulder” out loud before every move-off in practice until it becomes automatic.'],
    },
    { id: 'm1-control-throttle', video: 'throttle', group: 'Control', label: 'Throttle', plain: 'Smooth throttle at low speed', lookingFor: 'Smooth, steady throttle with no jerky surges, especially at low speed.', drills: ['Ride slow straight lines holding a fixed engine speed while you work the clutch.'] },
    { id: 'm1-control-clutch', video: 'clutch', group: 'Control', label: 'Clutch', plain: 'Controlling speed with the clutch', common: true, lookingFor: 'Fine clutch control at the friction point to manage speed and balance.', drills: ['Practise slow walking-pace riding using only the clutch friction point to change speed.'] },
    { id: 'm1-control-front-brake', video: 'controlledStop', group: 'Control', label: 'Front brake', plain: 'Using the front brake gently', lookingFor: 'Progressive use of the front brake, not grabbed and not used while turning at low speed.', drills: ['Practise squeeze-then-increase front brake stops from 15–20 mph in a straight line.'] },
    { id: 'm1-control-rear-brake', video: 'rearBrakeSlow', group: 'Control', label: 'Rear brake', plain: 'Using the rear brake at low speed', lookingFor: 'Light rear brake to steady the bike at low speed and to help with stops.', drills: ['Ride slow circles with a little rear brake dragging to feel how it stabilises the bike.'] },
    { id: 'm1-control-balance', video: 'slowControl', group: 'Control', label: 'Balance', plain: 'Keeping your balance at walking pace', common: true, lookingFor: 'Keeping the bike upright and stable without putting a foot down.', drills: ['Keep your knees against the tank, head up and eyes on the far point during slow exercises.'] },
  ],

  // Mod 2 matches the DVSA MC-Mod2 report (Version 1.0/022020), read column by column.
  mod2: [
    { id: 'm2-eyesight', label: 'Eyesight test', plain: 'Reading a number plate from 20 metres', marks: ['serious'], lookingFor: 'Reading a number plate from 20 m in good daylight, with glasses or contact lenses if you need them. Failing it ends the test.', drills: ['Check you can read a number plate from 20 m (about five car lengths) before your next test, and get your eyes tested if you can’t.'] },

    { id: 'm2-safety-questions', video: 'showMeTellMe', group: 'Safety questions', label: 'Safety / Balance questions', plain: 'Answering the bike safety questions', lookingFor: 'Correct answers to the safety questions and the balance (pillion) question.', drills: ['Go through the DVSA safety and balance questions and practise each one on your own bike.'] },
    { id: 'm2-precautions', group: 'Safety questions', label: 'Precautions', plain: 'Checking the bike before you start', lookingFor: 'Checking the bike is safe and set up (stand up, neutral, mirrors) before starting the engine.', drills: ['Use the same routine every time you get on: stand up, neutral, ignition, mirrors, start.'] },

    { id: 'm2-move-away-safety', video: 'lifesavers', group: 'Move away', label: 'Safety', plain: 'Checking it’s safe to move off', common: true, lookingFor: 'Mirrors and a shoulder check before moving away, and only going when it is safe.', drills: ['Make the routine “mirrors, signal if needed, shoulder check, go” on every single move-away.'] },
    { id: 'm2-move-away-control', video: 'mitchamHillStart', group: 'Move away', label: 'Control', plain: 'Moving off smoothly, even on hills', lookingFor: 'Moving away smoothly without stalling, rolling back or wobbling, including on hills and at angles.', drills: ['Practise uphill starts and moving away from behind a parked car.'] },

    { id: 'm2-control-throttle', video: 'throttle', group: 'Control', label: 'Throttle', plain: 'Smooth throttle, on and off', lookingFor: 'Smooth throttle with no snatching on or off, matched to the road and traffic.', drills: ['On quiet roads, practise rolling the throttle on smoothly out of bends and junctions.'] },
    { id: 'm2-control-clutch', video: 'controls', group: 'Control', label: 'Clutch', plain: 'Using the clutch without stalling', lookingFor: 'Smooth clutch use for moving away and changing gear, without stalling or jerking.', drills: ['Practise hill starts and slow-traffic clutch control in a quiet street.'] },
    { id: 'm2-control-gears', video: 'gears', group: 'Control', label: 'Gears', plain: 'Being in the right gear', common: true, lookingFor: 'The right gear for your speed and the road, and changing at the right time.', drills: ['Plan gear changes before junctions and bends: brake and gear down before, not during.'] },
    { id: 'm2-control-front-brake', video: 'controls', group: 'Control', label: 'Front brake', plain: 'Braking early and gently', lookingFor: 'Progressive front braking in good time, not left late or grabbed.', drills: ['Practise early, gentle braking for every stop so you never need to brake hard.'] },
    { id: 'm2-control-rear-brake', video: 'controls', group: 'Control', label: 'Rear brake', plain: 'Using the rear brake with the front', lookingFor: 'Using the rear brake with the front, and for low-speed control.', drills: ['Use both brakes on every stop during practice rides.'] },
    { id: 'm2-control-steering', video: 'counterSteering', group: 'Control', label: 'Steering', plain: 'Steering a smooth line', lookingFor: 'Steady, accurate steering with a smooth line through bends and turns.', drills: ['Look through bends to the exit and use gentle counter-steering to set your line.'] },
    { id: 'm2-control-balance', video: 'slowControl', group: 'Control', label: 'Balance / slow control', plain: 'Staying steady in slow traffic', common: true, lookingFor: 'Keeping the bike stable at low speed (in queues, at junctions and when stopping) without wobbling or putting a foot down early.', drills: ['Practise slow riding and tight turns in a car park, using the clutch friction point and a touch of rear brake.', 'In slow traffic, keep your head up and eyes ahead, not on the ground.'] },
    { id: 'm2-control-ancillary', video: 'controls', group: 'Control', label: 'Ancillary controls', plain: 'Using indicators, horn and lights', lookingFor: 'Using the indicators, horn, lights and kill switch correctly when needed.', drills: ['Find and use each control without looking down while stationary.'] },

    { id: 'm2-rear-obs-signalling', video: 'mod2Junctions', group: 'Rear observation', label: 'Signalling', plain: 'Checking mirrors before you signal', common: true, lookingFor: 'Checking mirrors before giving a signal.', drills: ['On every practice ride, say “mirrors” out loud before touching the indicator.'] },
    { id: 'm2-rear-obs-direction', video: 'lifesavers', group: 'Rear observation', label: 'Change direction', plain: 'Checking behind before you turn', common: true, lookingFor: 'Mirrors and a shoulder check before turning, changing lanes or moving out.', drills: ['Before every turn and lane change, check the blind spot on the side you are moving to.'] },
    { id: 'm2-rear-obs-speed', video: 'mod2Junctions', group: 'Rear observation', label: 'Change speed', plain: 'Checking mirrors before changing speed', common: true, lookingFor: 'Checking mirrors before slowing down or speeding up.', drills: ['Make a mirror check before every brake or throttle change a habit you could do without thinking.'] },

    { id: 'm2-signals-necessary', group: 'Signals', label: 'Necessary', plain: 'Knowing when to signal', lookingFor: 'Signalling when it helps or warns another road user, and not when it could confuse.', drills: ['On practice rides, ask yourself before each manoeuvre: who would benefit from a signal?'] },
    { id: 'm2-signals-correctly', video: 'junctionsIndicators', group: 'Signals', label: 'Correctly', plain: 'Using the right signal, then cancelling', common: true, lookingFor: 'The right signal, cancelled after the manoeuvre.', drills: ['Glance at the indicator light after every turn until cancelling is automatic.'] },
    { id: 'm2-signals-timed', group: 'Signals', label: 'Timed', plain: 'Signalling at the right time', lookingFor: 'Signals given early enough to be useful, and not so early they mislead (e.g. before the wrong side road).', drills: ['Practise timing signals for side roads, starting just after the last junction you are not taking.'] },

    { id: 'm2-clearance', video: 'driverClearance', label: 'Clearance / obstructions', plain: 'Leaving room round parked cars', lookingFor: 'Enough room when passing parked cars, cyclists and obstructions, around a door’s width.', drills: ['On practice rides, aim for at least a car door’s width when passing parked vehicles.'] },

    { id: 'm2-signs-traffic-signs', video: 'driverSpeedLimits', group: 'Response to signs / signals', label: 'Traffic signs', plain: 'Spotting and obeying road signs', common: true, lookingFor: 'Seeing and obeying speed limits, no-entry, give-way and other signs.', drills: ['Name every sign out loud as you pass it on a practice ride.'] },
    { id: 'm2-signs-road-markings', video: 'enfieldYellowBox', group: 'Response to signs / signals', label: 'Road markings', plain: 'Following lane arrows and road markings', lookingFor: 'Following lane arrows, stop lines and box junction rules.', drills: ['On a route with multi-lane junctions, read the lane arrows early and pick your lane in good time.'] },
    { id: 'm2-signs-traffic-lights', video: 'tolworthTrafficLights', group: 'Response to signs / signals', label: 'Traffic lights', plain: 'Dealing with traffic lights', lookingFor: 'Stopping at the stop line on red and amber when safe, and moving on green only when the way is clear.', drills: ['Approach lights expecting them to change, so you are ready to stop smoothly.'] },
    { id: 'm2-signs-traffic-controllers', group: 'Response to signs / signals', label: 'Traffic controllers', plain: 'Obeying police and crossing patrols', lookingFor: 'Obeying police, school crossing patrols and roadworks staff.', drills: ['Talk through with your instructor how to respond to each type of controller.'] },
    { id: 'm2-signs-other-road-users', group: 'Response to signs / signals', label: 'Other road users', plain: 'Reading other road users’ signals', lookingFor: 'Reading and responding to signals from other road users, without assuming what they mean.', drills: ['Treat a flashing headlight as information, not an invitation: check it is safe before you go.'] },

    { id: 'm2-use-of-speed', video: 'driverSpeedLimits', label: 'Use of speed', plain: 'Keeping to the speed limit', common: true, lookingFor: 'Keeping to the speed limit and riding at a safe speed for the conditions.', drills: ['Glance at the speedometer after every speed limit change, and on any downhill stretch.'] },
    { id: 'm2-following-distance', video: 'driverFollowingDistance', label: 'Following distance', plain: 'Keeping a safe gap behind', common: true, lookingFor: 'At least a two-second gap in good conditions, more in the wet, and space when stopped in traffic.', drills: ['Practise the two-second rule: say “only a fool breaks the two-second rule” as the vehicle ahead passes a marker.'] },

    { id: 'm2-progress-speed', video: 'driverProgress', group: 'Progress', label: 'Appropriate speed', plain: 'Keeping up with traffic', common: true, lookingFor: 'Riding at a speed that keeps up with traffic where safe, not too slowly.', drills: ['On faster roads you know, practise reaching the limit promptly when it is safe.'] },
    { id: 'm2-progress-hesitation', group: 'Progress', label: 'Undue hesitation', plain: 'Going when there’s a safe gap', common: true, lookingFor: 'Taking safe gaps at junctions and roundabouts without waiting unnecessarily.', drills: ['At roundabouts, watch the traffic as you approach and plan to keep moving if a safe gap appears.'] },

    { id: 'm2-junctions-approach', video: 'mod2Junctions', group: 'Junctions', label: 'Approach speed', plain: 'Slowing down early for junctions', common: true, lookingFor: 'Slowing down early enough to look properly and stop if needed.', drills: ['Brake earlier than you think you need to on the approach to every junction for one whole ride.'] },
    { id: 'm2-junctions-observation', video: 'mod2Junctions', group: 'Junctions', label: 'Observation', plain: 'Looking properly at junctions', common: true, lookingFor: 'Looking properly right, left and right again before emerging, especially where the view is limited.', drills: ['At closed junctions, creep and peep: stop, then edge forward until you can see.'] },
    { id: 'm2-junctions-right', video: 'junctionsMajorMinorRight', group: 'Junctions', label: 'Turning right', plain: 'Turning right at junctions', common: true, lookingFor: 'The correct position (just left of centre), and waiting for a safe gap in oncoming traffic.', drills: ['Practise right turns on a quiet loop, focusing on position and a lifesaver check.'] },
    { id: 'm2-junctions-left', video: 'junctionsLeft', group: 'Junctions', label: 'Turning left', plain: 'Turning left at junctions', lookingFor: 'Keeping to the left, checking for cyclists and pedestrians, and not swinging wide.', drills: ['Check your left mirror and shoulder for cyclists before every left turn.'] },
    { id: 'm2-junctions-corners', video: 'mod2Junctions', group: 'Junctions', label: 'Cutting corners', plain: 'Not cutting the corner turning right', lookingFor: 'Not cutting across the corner when turning right.', drills: ['Pick a point in the new road and ride to it, keeping to your side.'] },

    { id: 'm2-judgement-overtaking', video: 'tolworthFiltering', group: 'Judgement', label: 'Overtaking / Filtering', plain: 'Overtaking and filtering safely', common: true, lookingFor: 'Only overtaking or filtering when it is safe, legal and necessary, at a sensible speed, with enough space to finish and rejoin.', drills: ['Talk through overtakes with your instructor before doing them: view, space, plan and return.', 'When filtering, keep your speed low and watch for gaps where cars might change lane or pedestrians might cross.'] },
    { id: 'm2-judgement-meeting', video: 'tolworthMeeting', group: 'Judgement', label: 'Meeting', plain: 'Passing oncoming traffic on narrow roads', lookingFor: 'Dealing with oncoming traffic safely in narrow roads or past parked cars.', drills: ['In narrow streets, plan where to wait before you reach the gap.'] },
    { id: 'm2-judgement-crossing', video: 'junctionsMajorMinorRight', group: 'Judgement', label: 'Crossing', plain: 'Turning across oncoming traffic', lookingFor: 'Turning across oncoming traffic only when it is safe, without making others slow down or swerve.', drills: ['At right turns, judge the gap by the oncoming vehicle’s speed and distance, not just its distance.'] },

    { id: 'm2-positioning-normal', video: 'driverPositioning', group: 'Positioning', label: 'Normal riding', plain: 'Riding in the right part of the lane', common: true, lookingFor: 'A safe, sensible position, usually in the centre of the lane, adjusting for view and hazards.', drills: ['On practice rides, choose a position that lets you see furthest and be seen best.'] },
    { id: 'm2-positioning-lanes', video: 'mitchamRoundaboutLanes', group: 'Positioning', label: 'Lane discipline', plain: 'Picking and keeping the right lane', lookingFor: 'Staying in the right lane and not straddling lanes, especially on roundabouts and multi-lane roads.', drills: ['Study roundabouts on your test routes and practise lane choice for each exit.'] },

    { id: 'm2-pedestrian-crossings', video: 'tolworthCrossings', label: 'Pedestrian crossings', plain: 'Stopping for pedestrian crossings', lookingFor: 'Spotting crossings early and stopping for people on or waiting at zebras.', drills: ['Scan the pavement as you approach every crossing and cover the brakes.'] },
    { id: 'm2-normal-stop', video: 'mitchamStopLeft', label: 'Position / normal stop', plain: 'Pulling up safely at the kerb', lookingFor: 'Pulling up safely and legally when asked, with mirror and shoulder checks.', drills: ['Practise pulling up on the left in different streets, picking a safe and legal spot each time.'] },
    { id: 'm2-awareness-planning', video: 'tolworthCommentary', label: 'Awareness planning', plain: 'Spotting hazards and planning ahead', common: true, lookingFor: 'Looking well ahead, spotting hazards early and planning for what others might do.', drills: ['Commentary ride: say out loud every hazard you see and what you plan to do about it.'] },
    { id: 'm2-bends', video: 'tolworthBends', label: 'Bends', plain: 'Taking bends at the right speed', common: true, lookingFor: 'Setting your speed and gear before the bend, a safe position for the view, and a smooth, steady line through it.', drills: ['Use “slow in, look through, roll on”: finish braking before the bend, look to the exit, then roll the throttle on gently.', 'On a route with varied bends, practise reading the limit point (where the road edges seem to meet) to judge your speed.'] },
  ],
}

/** Faults allowed for a pass. Confirm against current DVSA guidance. */
export const passRules = {
  mod1: { maxRiding: 5 },
  mod2: { maxRiding: 10 },
}

export const ALL_MARKS = ['riding', 'serious', 'dangerous']

/** @param {ReportItem} item */
export const marksFor = (item) => item.marks || ALL_MARKS

export const moduleNames = { mod1: 'Module 1', mod2: 'Module 2' }

/**
 * @param {ReportItem} item
 * @param {'mod1' | 'mod2'} module
 * @returns {{ id: string, title: string, start?: number, end?: number, url: string, specific: boolean }} url starts at
 *   `start` when set. `end` (seconds) is where a chapter stops: its own `end` if set, else where the next
 *   chapter of the same video listed here starts; none for a whole video or the last chapter (it runs to the end).
 */
export function videoFor(item, module) {
  const key = item.video && videos[item.video] ? item.video : defaultVideo[module]
  const video = videos[key]
  const time = video.start ? `&t=${video.start}s` : ''
  return { ...video, end: chapterEnd(video), url: `https://www.youtube.com/watch?v=${video.id}${time}`, specific: key === item.video }
}

/** Where a chapter ends (see videoFor), or undefined. */
function chapterEnd(video) {
  if (video.end) return video.end
  if (!video.start) return undefined
  const later = Object.values(videos)
    .filter((other) => other.id === video.id && (other.start || 0) > video.start)
    .map((other) => other.start)
  return later.length ? Math.min(...later) : undefined
}

/** @param {ReportItem} item */
export function fullLabel(item) {
  return item.group ? `${item.group}: ${item.label}` : item.label
}
