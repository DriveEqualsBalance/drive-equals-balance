'use client'

import { NotOpen } from '@/components/Course'
import StageBadge from '@/components/StageBadge'
import { useAlpha } from '@/hooks/useAlpha'
import { hasSignedInHint } from '@/lib/pass-plan-account'
import { hazardPerceptionUrl, theoryPracticeUrl, theoryTestUrl } from '@/lib/site-urls'

const GOV = 'https://www.gov.uk/'

/** A GOV.UK page, for the facts on this page. */
function Gov({ path, children }) {
  return (
    <a className="link" href={`${GOV}${path}`}>
      {children}
    </a>
  )
}

/**
 * What happens in the real motorcycle theory test (Alpha), from booking to the result, in our own
 * words from GOV.UK's guide (checked 22 December 2026), and how our practice differs.
 */
export default function WhatToExpect() {
  const alpha = useAlpha()
  if (alpha === false) return <NotOpen signedIn={hasSignedInHint()} title="The theory test isn’t open yet" />

  return (
    <main className="feedback-page plan-step theory theory-expect" id="main" tabIndex={-1}>
      <div className="plan-step__inner theory__inner">
        <p className="theory__eyebrow">
          <a className="link" href={theoryTestUrl}>
            Theory test
          </a>{' '}
          <StageBadge stage="alpha" />
        </p>
        <h1 className="theory__title">What to expect in the theory test</h1>
        <p className="theory__lede">
          The motorcycle theory test has two parts, taken one after the other at a test centre: multiple-choice questions, then hazard
          perception. You need to pass both on the same day.
        </p>

        {alpha === null ? (
          <p className="plan-step__loading" role="status">
            Loading…
          </p>
        ) : (
          <>
            <section aria-labelledby="expect-booking">
              <h2 className="theory__subtitle" id="expect-booking">
                Booking
              </h2>
              <ul className="theory-rules">
                <li>You need a provisional licence. You can take the test from your 17th birthday.</li>
                <li>
                  It costs £23. Book it on <Gov path="book-theory-test">GOV.UK’s booking service</Gov> with your licence number, an email address
                  and a card.
                </li>
                <li>
                  If you have a reading difficulty, a disability or a health condition, say so when you book: see{' '}
                  <a className="link" href="#expect-support">
                    Help you can ask for
                  </a>
                  .
                </li>
              </ul>
            </section>

            <section aria-labelledby="expect-day">
              <h2 className="theory__subtitle" id="expect-day">
                On the day
              </h2>
              <ul className="theory-rules">
                <li>Get there 15 minutes before your start time. If you’re late you can’t sit the test, and you lose the fee.</li>
                <li>
                  Take your UK photocard driving licence. Without it the test is cancelled and you don’t get your money back. (With an old paper
                  licence, take your passport too.)
                </li>
                <li>Staff check your face against your licence photo, and check that you aren’t carrying anything you could cheat with.</li>
                <li>
                  Phones, smart watches and fitness trackers must be switched off. Bags, coats, phones, watches and anything in your pockets go in a
                  locker.
                </li>
              </ul>
            </section>

            <section aria-labelledby="expect-mcq">
              <h2 className="theory__subtitle" id="expect-mcq">
                Part 1: multiple-choice questions
              </h2>
              <ul className="theory-rules">
                <li>You get instructions and a practice question first. The practice question isn’t scored.</li>
                <li>Then 50 questions in 57 minutes. Each has four answers to choose from.</li>
                <li>Three of the questions are about a short video clip with no sound, which you can watch as many times as you like.</li>
                <li>You can flag questions, go back and change any answer. You can finish early once every question is answered.</li>
                <li>
                  <strong>To pass: 43 of 50.</strong>
                </li>
              </ul>
              <p className="theory__note">Then there’s a break of up to 3 minutes before part 2.</p>
            </section>

            <section aria-labelledby="expect-hazard">
              <h2 className="theory__subtitle" id="expect-hazard">
                Part 2: hazard perception
              </h2>
              <ul className="theory-rules">
                <li>A short video explains how this part works before it starts.</li>
                <li>
                  You watch 14 clips of everyday roads. Each has at least one developing hazard: something that would make you change speed or
                  direction. One clip has two, so there are 15 to find.
                </li>
                <li>Click as soon as you see a hazard starting to develop. The earlier you spot it, the more you score: up to 5 points for each.</li>
                <li>
                  Extra clicks don’t lose you points, but clicking all the time or in a pattern scores 0 for that clip. Each clip plays once, and
                  you can’t go back.
                </li>
                <li>
                  <strong>To pass: 44 of 75.</strong>
                </li>
              </ul>
            </section>

            <section aria-labelledby="expect-result">
              <h2 className="theory__subtitle" id="expect-result">
                Your result
              </h2>
              <ul className="theory-rules">
                <li>You find out at the test centre, straight after the test.</li>
                <li>
                  If you pass both parts you get a pass certificate number. You need it to book your motorcycle practical tests, and it lasts 2
                  years.
                </li>
                <li>
                  If you don’t pass, a letter tells you where you lost marks. You take the whole test again, even if you passed one part, and you
                  must wait at least 3 working days.
                </li>
              </ul>
            </section>

            <section aria-labelledby="expect-support">
              <h2 className="theory__subtitle" id="expect-support">
                Help you can ask for
              </h2>
              <ul className="theory-rules">
                <li>Listening to the test through headphones, in English or Welsh.</li>
                <li>Extra time for the multiple-choice part.</li>
                <li>The test in British Sign Language, or a BSL interpreter or lip speaker at no extra cost.</li>
                <li>Someone to read the questions to you and record your answers. For this and extra time, DVSA asks for evidence, such as a letter from a teacher or doctor.</li>
              </ul>
            </section>

            <section aria-labelledby="expect-ours">
              <h2 className="theory__subtitle" id="expect-ours">
                How our practice differs
              </h2>
              <ul className="theory-rules">
                <li>
                  <a className="link" href={theoryPracticeUrl}>
                    Our practice test
                  </a>{' '}
                  is set out the same way, 50 questions in 57 minutes with the same pass mark, but has no video clip questions yet.
                </li>
                <li>Our questions are our own, written from the Highway Code and DVSA’s guidance. They aren’t the DVSA’s questions.</li>
                <li>
                  <a className="link" href={hazardPerceptionUrl}>
                    Our hazard perception clip
                  </a>{' '}
                  is one computer-made trial, scored the same way. The real test has 14 filmed clips.
                </li>
              </ul>
            </section>

            <p className="theory__note theory-expect__source">
              From GOV.UK’s guide to the <Gov path="theory-test">theory test</Gov>, checked 22 December 2026. GOV.UK has the final word: check
              it before your test.
            </p>
          </>
        )}
      </div>
    </main>
  )
}
