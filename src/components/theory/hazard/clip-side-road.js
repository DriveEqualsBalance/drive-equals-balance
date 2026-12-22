/**
 * The trial hazard perception clip: a ride along a UK town road at about 25 mph. A car waits at a
 * side road on the left, indicating; it edges over the give-way line, its wheels turn, then it
 * pulls out ahead and the rider has to slow down.
 *
 * Everything moves as a function of clip time `t` (seconds), so the clip plays the same every
 * time and the scoring window is just these numbers. scene.js reads the timings below.
 */
export const clipSideRoad = {
  id: 'side-road',
  title: 'Car at a side road',
  duration: 60,
  hazards: [
    {
      // From the car's first movement over the line to the last moment to slow down comfortably.
      start: 33,
      end: 38,
      label: 'The car pulling out of the side road on the left',
    },
  ],
  explain:
    'The car waiting at the side road on the left was a potential hazard from the moment you could see it, indicating. ' +
    'It became a developing hazard at about 33 seconds, when its front edged over the give-way line and its wheels began to turn. ' +
    'Responding then scores the most. By about 38 seconds it was pulling out in front of you and you’d have had to brake hard.',

  /** The script the scene follows (metres and seconds). */
  script: {
    /** The rider's speed through the clip: [time, speed] points, linear between them. */
    riderSpeed: [
      [0, 11],
      [36, 11],
      [38.8, 4],
      [41, 4],
      [45.7, 11],
      [60, 11],
    ],
    /** The side road on the left: its centre line meets the main road here. */
    junctionZ: -418,
    hazardCar: {
      indicateFrom: 29,
      creep: { from: 33, to: 34.5, metres: 0.6 },
      steerFrom: 34.5,
      pullOut: { from: 35, accel: 2.5, topSpeed: 9 },
    },
    /** Oncoming cars pass the rider at about these times. */
    oncomingPasses: [6, 14, 21, 27.5, 33.5, 47, 55],
  },
}
