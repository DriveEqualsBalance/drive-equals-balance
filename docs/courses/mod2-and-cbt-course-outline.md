# Mod 2 and CBT courses: outline

Status: built (Beta), on the same pattern as the Module 1 course (`docs/courses/mod1-course-outline.md`). The Mod 1 decisions carry over to both:

- members only
- lessons open in any order
- progress shared with the Pass Plan
- a badge on the members page for passing the final quiz
- starting a course is the member's choice, as for Mod 1

**Before these go live, Dan needs to check the reading lessons.** The facts to check are listed under each course.

## Module 2 course (`/courses/mod2/`)

**Who it's for:** riders who have passed Module 1 and are training for the road test.

**What it uses:** all 43 Mod 2 Pass Plan areas, each with its video or chapter, its guidance and its 10-question quiz, plus whole videos for the safety questions, the pillion questions and full route rides. Fifty-two lessons in eight units, then a 40-question final quiz across all 43 areas (32 to pass).

| Unit | Lessons |
|---|---|
| 0. Before you start | How Module 2 works (reading) · Booking and the day (reading) · A real Mod 2 test (video: R1 real Mod 2) |
| 1. Before you ride | Eyesight check · Safety and balance questions · Show me, tell me part 2 (video) · Pillion questions (video) · Precautions |
| 2. Moving off and control | Moving off safely · Moving off under control · Throttle · Clutch · Gears · Front brake · Rear brake · Steering · Slow control · Ancillary controls |
| 3. Mirrors and signals | Mirrors before signalling · Lifesavers before turning · Mirrors before changing speed · When to signal · Signalling correctly · Timing signals |
| 4. Junctions and roundabouts | Approach speed · Looking properly · Turning left · Turning right · Not cutting corners · Turning across traffic · Lanes and roundabouts |
| 5. Position, speed and space | Road position · Clearance · Speed limits · Following distance · Making progress · Undue hesitation · Bends · Pulling up on the left |
| 6. Reading the road | Traffic signs · Road markings · Traffic lights · Traffic controllers · Other road users' signals · Pedestrian crossings · Overtaking and filtering · Meeting traffic · Awareness and planning |
| 7. Test day | Independent riding (reading) · Ride a test route (video: Mitcham route) · Spot the faults (video: R1 mock fail at Mitcham) · More test routes (reading: the eight route rides by centre) |

**Facts for Dan to check (Unit 0 and 7):**
- the test lasts about 40 minutes, with about 10 minutes of independent riding
- the examiner follows on a bike and speaks to you by radio
- you pass with up to 10 riding faults and no serious or dangerous faults
- the eyesight check is a number plate at 20 metres
- one "show me" and one "tell me" question, plus the pillion question
- you bring your licence and your Mod 1 pass certificate

**Video gaps:** no stand-alone roundabout, hill start or pulling-over videos. Those lessons play the matching chapters of the route rides, as the Pass Plan does. The safety, pillion and show me tell me videos are from 2021, so Dan should check they still match the DVSA's questions.

## CBT course (`/courses/cbt/`)

**Who it's for:** anyone booked on, or thinking about, their CBT (compulsory basic training).

**What it can't do:** replace the CBT. CBT is done with an approved training body and signed off by its instructor. The course says this on its first page and in its disclaimer. It prepares learners for the day so they get more from it.

**What it uses:** the syllabus's five elements (A to E) in place of numbered units, with lessons in syllabus order, with Mod 1 and Mod 2 Pass Plan areas where they match, and reading lessons for the rest. Fifty lessons in five elements, then a 40-question final quiz across the 31 areas it uses (32 to pass). The videos, quizzes and any links shared with the Mod 1 and Mod 2 courses count in all of them; each course's own links still need opening.

**What it refers to (Craig, 26 December 2026):** only the Highway Code, the National riding standard, DVSA's CBT syllabus and the ATB manual. It never uses the examiners' guidance (DT1) or the test reports (DL25). The syllabus and manual are written for instructors, so the course says what they mean for the learner.

- Every area lesson has its own advice: "On your CBT", "What you'll learn to do" and "Before the day". These replace the Pass Plan's examiner advice and drills, which are about the full tests.
- Its guidance links are the CBT syllabus, the ATB manual, and the area's Highway Code and riding standard sections (`src/lib/cbt-guidance.js`). The syllabus windows show learner wording, not the text for instructors.
- Its quizzes ask for the CBT set (`"set": "cbt"`): questions sourced to those four documents only, with at least 12 for each area. The ones written for CBT are in `backend/internal/quiz/bank/cbt.json`, and no other quiz asks them.
- A passed quiz still counts in the Pass Plan and the other courses, although CBT's leaves out the test's own rules.

| Element | Lessons |
|---|---|
| A. Introduction | What CBT is (reading) · The rules on a CBT (reading) · Booking and the day (reading) · Changes coming to CBT (video) · What to wear (reading) · Your first jacket (video) · Eyesight check |
| B. On-site training | The controls (video) · Geared or automatic (reading) · Throttle · Clutch · Front brake · Rear brake · Checks before you ride (reading) · Practise the checks · Using the stand · Wheeling the bike · Starting and stopping the engine (reading) |
| C. On-site riding | Moving off safely · Balance at walking pace · Slow riding · Figure of 8 · Gears (video) · Stopping · Emergency stop · U-turn · Lifesavers · The OSM-PSL routine (reading) |
| D. On-road training | Legal to ride (reading) · Fit to ride (reading) · Being seen and riding defensively (reading) · Reading the road (reading) · Spotting hazards · Speed · Following distance · What drivers get wrong (video) |
| E. On-road riding | What to expect on the road (reading) · Junctions: approach · Junctions: looking properly · Turning left · Turning right · Roundabouts and lanes · Traffic lights · Pedestrian crossings · Hills · Parked cars and obstructions · Road position · Signals · Bends · Getting signed off (reading) |

### Where each part of the DVSA syllabus is covered

Sources: DVSA's CBT syllabus and guidance notes (December 2016) and the ATB manual (March 2023), both in the project's files.

| Syllabus | Lessons |
|---|---|
| A1 Aims of CBT | What CBT is · The rules on a CBT · Booking and the day |
| A2 Equipment and clothing | What to wear · Your first jacket |
| A3 Eyesight | Eyesight check |
| B1 How the vehicle works | The controls · Geared or automatic · Throttle · Clutch · Front brake · Rear brake |
| B2 Basic checks | Checks before you ride · Practise the checks |
| B3 Stands | Using the stand |
| B4 Wheeling | Wheeling the bike |
| B5 Starting and stopping the engine | Starting and stopping the engine |
| C1 Manoeuvres | Moving off safely to U-turn |
| C2 Observation | Lifesavers · The OSM-PSL routine |
| D1 Legal, responsibility, riding safely | All of element D |
| E1 On-road riding | All of element E, including each situation the route must cover: traffic lights, roundabouts, junctions, crossings, gradients, bends and obstructions |

### Checked on GOV.UK (December 2026)

- CBT is from 16 for a moped and 17 for a motorcycle; then up to 125cc and 11kW on L plates (L, D or both in Wales), for two years
- car licence holders: the 1 February 2001 rule for mopeds up to 50cc
- up to four learners per instructor on the pad and two on the road, with at least two hours on the road
- what to bring and wear, helmet and visor standards, and tyre tread (1mm across three-quarters for motorcycles, visible tread for mopeds)
- DVSA's consultation on changing CBT closed on 11 May 2026; no decision found

The syllabus is from 2016. If DVSA changes CBT, check this course against the new one.

### For Dan to check

- the reading lessons, the advice in the area lessons and the questions in `cbt.json`, above all: the starting routine, hill starts, position on bends and lanes at roundabouts
- whether the U-turn and emergency stop on the road match how he runs CBT
- whether to mention heavy denim, which GOV.UK accepts for CBT

**Video gaps:** nothing on CBT day itself, the legal side, being seen, scooter controls, starting the engine, or a first road ride on a 125. Those are reading lessons for now. Three to five short new videos from Dan would fill them.

## How it's built

- One course list (`src/lib/course-list.js`) drives the routes, the member nav's Courses section and the members page.
- An area lesson uses the module its area belongs to (`m1-…` or `m2-…`), so a course can mix Mod 1 and Mod 2 areas.
- The members page shows a card for each course: the ones you've started or finished first.
