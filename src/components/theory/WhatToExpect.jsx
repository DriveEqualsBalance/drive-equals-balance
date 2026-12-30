'use client'

import StageBadge from '@/components/StageBadge'
import { useStageAccess } from '@/hooks/useStageAccess'
import { THEORY_STAGE } from '@/lib/course-list'
import { theoryExpectUrl, theoryTestUrl } from '@/lib/site-urls'
import { EXPECT_LEDE, EXPECT_SECTIONS, EXPECT_SOURCE, textParts } from '@/lib/theory-expect'
import TheoryClosed from './TheoryClosed'

const basePath = process.env.NEXT_PUBLIC_BASE_PATH || ''

/** One line of src/lib/theory-expect.js, with its links and bold. */
function Rich({ text }) {
  return textParts(text).map((part, i) => {
    if (part.kind === 'bold') return <strong key={i}>{part.text}</strong>
    if (part.kind === 'text') return part.text
    return (
      <a key={i} className="link" href={part.href.startsWith('/') ? `${basePath}${part.href}` : part.href}>
        {part.text}
      </a>
    )
  })
}

/**
 * What happens in the real motorcycle theory test, from booking to the result, in our own
 * words from GOV.UK's guide (checked 22 December 2026), and how our practice differs.
 */
export default function WhatToExpect() {
  const open = useStageAccess(THEORY_STAGE)
  if (open === false) return <TheoryClosed title="What to expect in the theory test" next={theoryExpectUrl} />

  return (
    <main className="feedback-page plan-step theory theory-expect" id="main" tabIndex={-1}>
      <div className="plan-step__inner theory__inner">
        <p className="theory__eyebrow">
          <a className="link" href={theoryTestUrl}>
            Theory test
          </a>{' '}
          <StageBadge stage={THEORY_STAGE} />
        </p>
        <h1 className="theory__title">What to expect in the theory test</h1>
        <p className="theory__lede">{EXPECT_LEDE}</p>

        {open === null ? (
          <p className="plan-step__loading" role="status">
            Loading…
          </p>
        ) : (
          <>
            {EXPECT_SECTIONS.map((section) => (
              <section key={section.id} aria-labelledby={section.id}>
                <h2 className="theory__subtitle" id={section.id}>
                  {section.title}
                </h2>
                <ul className="theory-rules">
                  {section.items.map((item) => (
                    <li key={item}>
                      <Rich text={item} />
                    </li>
                  ))}
                </ul>
                {section.note ? <p className="theory__note">{section.note}</p> : null}
              </section>
            ))}
            <p className="theory__note theory-expect__source">
              <Rich text={EXPECT_SOURCE} />
            </p>
          </>
        )}
      </div>
    </main>
  )
}
