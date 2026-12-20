# Mod 2 and CBT courses: outline

Status: built (Beta), on the same pattern as the Module 1 course (`docs/courses/mod1-course-outline.md`). The Mod 1 decisions carry over to both:

- members only
- lessons open in any order
- progress shared with the Pass Plan
- a badge on the members page for passing the final quiz
- starting a course is the member's choice, as for Mod 1

**Before these go live, Dan needs to check the reading lessons.** I wrote them from DVSA and GOV.UK rules as I know them. The facts to check are listed under each course.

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

**What it uses:** the five parts of the CBT (A to E) as units, with Mod 1 and Mod 2 Pass Plan areas where they match, and reading lessons where there are no videos (parts A and D). Thirty-five lessons in six units, then a 40-question final quiz across the 25 areas it uses (32 to pass). Areas shared with the Mod 1 and Mod 2 courses count in all of them.

| Unit | Lessons |
|---|---|
| 0. About CBT | What CBT is (reading) · The rules on a CBT (reading) · Changes coming to CBT (video) |
| A. Getting ready | Eyesight check · What to wear (reading) · Your first jacket (video) |
| B. The bike | The controls (video) · Throttle · Clutch · Front brake · Rear brake · Using the stand · Wheeling the bike · Basic checks (safety questions) |
| C. On the practice pad | Moving off safely · Balance at walking pace · Slow riding · Figure of 8 · Gears (video) · Stopping · Emergency stop · U-turn · Lifesavers |
| D. Before the road ride | Being seen and riding defensively (reading) · Speed · Following distance · What drivers get wrong (video) |
| E. The road ride | Junctions: approach · Junctions: looking properly · Turning left · Turning right · Road position · Signals · Bends · Getting signed off (reading) |

**Facts for Dan to check:**
- CBT is from 16 for a moped and 17 for a motorcycle
- after CBT, learners ride up to 125cc and 11kW, on L plates (D plates in Wales), with no pillion and no motorways
- the certificate (DL196) lasts two years
- you need a provisional licence, and no theory test, for CBT
- the road ride is at least two hours
- there's no pass or fail: the instructor signs you off when you're safe
- you need insurance, tax and an MOT to ride on the road afterwards

**Video gaps, as found in the review:** nothing on CBT day itself, the legal side, being seen, or a first road ride on a 125. Those are reading lessons for now. Three to five short new videos from Dan would fill them.

## How it's built

- One course list (`src/lib/course-list.js`) drives the routes, the member nav's Courses section and the members page.
- An area lesson uses the module its area belongs to (`m1-…` or `m2-…`), so a course can mix Mod 1 and Mod 2 areas.
- The members page shows a card for each course: the ones you've started or finished first.
