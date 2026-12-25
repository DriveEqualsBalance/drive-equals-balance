/**
 * What happens in the real motorcycle theory test, in our own words from GOV.UK's guide (checked
 * 22 December 2026). Plain data, shown at /theory-test/what-to-expect/ and in the phone app.
 *
 * Text may hold `**bold**` and `[label](address)`; an address is GOV.UK's, one of this site's
 * paths, or `#expect-…` for a section here. textParts splits it up.
 *
 * @typedef {{ id: string, title: string, items: string[], note?: string }} ExpectSection
 */
export const EXPECT_LEDE =
  'The motorcycle theory test has two parts, taken one after the other at a test centre: multiple-choice questions, then hazard perception. You need to pass both on the same day.'

/** @type {ExpectSection[]} */
export const EXPECT_SECTIONS = [
  {
    id: 'expect-booking',
    title: 'Booking',
    items: [
      'You need a provisional licence. You can take the test from your 17th birthday.',
      'It costs £23. Book it on [GOV.UK’s booking service](https://www.gov.uk/book-theory-test) with your licence number, an email address and a card.',
      'If you have a reading difficulty, a disability or a health condition, say so when you book: see [Help you can ask for](#expect-support).',
    ],
  },
  {
    id: 'expect-day',
    title: 'On the day',
    items: [
      'Get there 15 minutes before your start time. If you’re late you can’t sit the test, and you lose the fee.',
      'Take your UK photocard driving licence. Without it the test is cancelled and you don’t get your money back. (With an old paper licence, take your passport too.)',
      'Staff check your face against your licence photo, and check that you aren’t carrying anything you could cheat with.',
      'Phones, smart watches and fitness trackers must be switched off. Bags, coats, phones, watches and anything in your pockets go in a locker.',
    ],
  },
  {
    id: 'expect-mcq',
    title: 'Part 1: multiple-choice questions',
    items: [
      'You get instructions and a practice question first. The practice question isn’t scored.',
      'Then 50 questions in 57 minutes. Each has four answers to choose from.',
      'Three of the questions are about a short video clip with no sound, which you can watch as many times as you like.',
      'You can flag questions, go back and change any answer. You can finish early once every question is answered.',
      '**To pass: 43 of 50.**',
    ],
    note: 'Then there’s a break of up to 3 minutes before part 2.',
  },
  {
    id: 'expect-hazard',
    title: 'Part 2: hazard perception',
    items: [
      'A short video explains how this part works before it starts.',
      'You watch 14 clips of everyday roads. Each has at least one developing hazard: something that would make you change speed or direction. One clip has two, so there are 15 to find.',
      'Click as soon as you see a hazard starting to develop. The earlier you spot it, the more you score: up to 5 points for each.',
      'Extra clicks don’t lose you points, but clicking all the time or in a pattern scores 0 for that clip. Each clip plays once, and you can’t go back.',
      '**To pass: 44 of 75.**',
    ],
  },
  {
    id: 'expect-result',
    title: 'Your result',
    items: [
      'You find out at the test centre, straight after the test.',
      'If you pass both parts you get a pass certificate number. You need it to book your motorcycle practical tests, and it lasts 2 years.',
      'If you don’t pass, a letter tells you where you lost marks. You take the whole test again, even if you passed one part, and you must wait at least 3 working days.',
    ],
  },
  {
    id: 'expect-support',
    title: 'Help you can ask for',
    items: [
      'Listening to the test through headphones, in English or Welsh.',
      'Extra time for the multiple-choice part.',
      'The test in British Sign Language, or a BSL interpreter or lip speaker at no extra cost.',
      'Someone to read the questions to you and record your answers. For this and extra time, DVSA asks for evidence, such as a letter from a teacher or doctor.',
    ],
  },
  {
    id: 'expect-ours',
    title: 'How our practice differs',
    items: [
      '[Our practice test](/theory-test/practice/) is set out the same way, 50 questions in 57 minutes with the same pass mark, but has no video clip questions yet.',
      'Our questions are our own, written from the Highway Code and DVSA’s guidance. They aren’t the DVSA’s questions.',
      '[Our hazard perception clip](/theory-test/hazard-perception/) is one computer-made trial, scored the same way. The real test has 14 filmed clips.',
    ],
  },
]

export const EXPECT_SOURCE =
  'From GOV.UK’s guide to the [theory test](https://www.gov.uk/theory-test), checked 22 December 2026. GOV.UK has the final word: check it before your test.'

/**
 * @param {string} text
 * @returns {Array<{ kind: 'text' | 'bold', text: string } | { kind: 'link', text: string, href: string }>}
 */
export function textParts(text) {
  return text
    .split(/(\*\*[^*]+\*\*|\[[^\]]+\]\([^)]+\))/)
    .filter(Boolean)
    .map((part) => {
      const link = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/)
      if (link) return { kind: 'link', text: link[1], href: link[2] }
      if (part.startsWith('**')) return { kind: 'bold', text: part.slice(2, -2) }
      return { kind: 'text', text: part }
    })
}
