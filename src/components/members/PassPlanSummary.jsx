import { Group } from '@visx/group'
import { Pie } from '@visx/shape'
import { builtPlan, normaliseSaved } from '@/lib/pass-plan'
import { areaProgress, nextTask, planProgress } from '@/lib/pass-plan-progress'
import { BOOK_LESSON_URL } from '@/lib/site-links'
import { iconHref, passPlanStepUrl, passPlanUrl } from '@/lib/site-urls'
import { defaultVideo, fullLabel, moduleNames, passRules, reportItems, videoFor, videos } from '@/lib/test-feedback-data'
import { resultGuideUrls } from '@/lib/test-feedback-sources'
import ContentCard from './ContentCard'
import PlanNextUp from './PlanNextUp'
import TestCountdown from './TestCountdown'

const SIZE = 176
const THICKNESS = 18

const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

/** A thin progress bar as SVG (member pages' CSP allows no inline styles). */
function Bar({ className, done, total }) {
  const width = total ? (done / total) * 100 : 0
  return (
    <svg className={className} viewBox="0 0 100 4" preserveAspectRatio="none" aria-hidden="true" focusable="false">
      <rect className="bar__track" width="100" height="4" rx="2" />
      {width ? <rect className="bar__fill" width={width} height="4" rx="2" /> : null}
    </svg>
  )
}

/**
 * The progress doughnut: done in the action colour, the rest a faint track, the percentage in
 * the middle. Drawn on the server with visx, so it's plain SVG with no script. Before the first
 * tick, a dot marks where the ring starts and the middle says "Let's start".
 */
function Doughnut({ done, total }) {
  const percent = total ? Math.round((done / total) * 100) : 0
  const radius = SIZE / 2
  const slices = [
    { key: 'done', value: done },
    { key: 'left', value: total - done },
  ].filter((slice) => slice.value > 0)
  return (
    <svg
      className="plan-doughnut"
      width={SIZE}
      height={SIZE}
      viewBox={`0 0 ${SIZE} ${SIZE}`}
      role="img"
      aria-label={done ? `${percent}% of your pass plan done` : 'Your pass plan is ready to start'}
    >
      <Group top={radius} left={radius}>
        <Pie
          data={slices}
          pieValue={(slice) => slice.value}
          pieSort={null}
          outerRadius={radius}
          innerRadius={radius - THICKNESS}
          cornerRadius={slices.length > 1 ? THICKNESS / 2 : 0}
          padAngle={slices.length > 1 ? 0.03 : 0}
        >
          {(pie) =>
            pie.arcs.map((arc) => (
              <path key={arc.data.key} className={`plan-doughnut__${arc.data.key}`} d={pie.path(arc) || ''} />
            ))
          }
        </Pie>
        {done ? (
          <>
            <text className="plan-doughnut__percent" textAnchor="middle" dy="0.1em" aria-hidden="true">
              {percent}%
            </text>
            <text className="plan-doughnut__label" textAnchor="middle" dy="1.9em" aria-hidden="true">
              complete
            </text>
          </>
        ) : (
          <>
            <circle className="plan-doughnut__start" cy={-(radius - THICKNESS / 2)} r={THICKNESS / 2} />
            <text className="plan-doughnut__ready" textAnchor="middle" dy="0.35em" aria-hidden="true">
              Let’s start
            </text>
          </>
        )}
      </Group>
    </svg>
  )
}

/** One "▶ Videos 1/5" row with a small bar: the doughnut's legend. */
function Stat({ icon, label, done, total, verb }) {
  return (
    <li className="plan-stat">
      <svg className="plan-stat__icon" aria-hidden="true">
        <use href={iconHref(icon)}></use>
      </svg>
      <span className="plan-stat__label">{label}</span>
      <span className="plan-stat__count">
        {done}/{total}
        <span className="visually-hidden"> {verb}</span>
      </span>
      <Bar className="plan-stat__bar" done={done} total={total} />
    </li>
  )
}

/** "Built from your test report · 3 days ago" */
function builtLine(state, plan) {
  const areas = plural(plan.items.length, 'area')
  const from = plan.path === 'first' ? 'from what you find hard' : 'from your test report'
  const at = state.built?.at
  if (!at) return `${areas} to work on · built ${from}`
  const days = Math.floor((Date.now() - at) / (24 * 60 * 60 * 1000))
  const when = days <= 0 ? 'today' : days === 1 ? 'yesterday' : `${days} days ago`
  return `${areas} to work on · built ${when} ${from}`
}

/** Channel videos for this module that the plan doesn't already use (one per video, no chapters). */
function moreVideosFor(plan) {
  const inPlan = new Set(plan.items.map(({ item }) => videoFor(item, plan.module).id))
  const seen = new Set()
  const out = []
  for (const item of reportItems[plan.module]) {
    const video = videoFor(item, plan.module)
    if (inPlan.has(video.id) || seen.has(video.id)) continue
    seen.add(video.id)
    // Prefer the video's own title over a chapter's ("… (turning left)").
    const whole = Object.values(videos).find((v) => v.id === video.id && !v.start) || video
    out.push({ id: video.id, title: whole.title, url: `https://www.youtube.com/watch?v=${video.id}` })
  }
  const fallback = videos[defaultVideo[plan.module]]
  if (!inPlan.has(fallback.id) && !seen.has(fallback.id)) {
    out.unshift({ id: fallback.id, title: fallback.title, url: `https://www.youtube.com/watch?v=${fallback.id}` })
  }
  return out.slice(0, 4)
}

function MemberLessons({ items }) {
  if (!items.length) return null
  return (
    <section className="member-block" aria-labelledby="lessons-title">
      <h2 id="lessons-title">From Drive Equals Balance</h2>
      <ul className="member-catalogue__list member-catalogue__list--compact">
        {items.map((item) => (
          <li key={item.slug}>
            <ContentCard item={item} />
          </li>
        ))}
      </ul>
    </section>
  )
}

/**
 * The members area's home (/members/): the member's Pass Plan from GET /api/pass-plan's `state`
 * (progress doughnut, next step, areas, test countdown, lesson prompt, more videos, what a pass
 * needs), then the member lessons. Without a built plan, the invitation to make one.
 * @param {{ savedState: object | null, lessons: object[], course?: import('react').ReactNode }} props `course`: the
 *   course card (CourseSummary), shown after the plan and before the lessons
 */
export default function PassPlanSummary({ savedState, lessons, course = null }) {
  const state = savedState ? normaliseSaved(savedState) : null
  const plan = state ? builtPlan(state) : null

  if (!plan) {
    return (
      <>
        <section className="pass-summary pass-summary--empty" aria-labelledby="pass-summary-title">
          <h2 id="pass-summary-title">Your pass plan <span className="badge badge--small badge--beta">Beta</span></h2>
          <p className="pass-summary__lede">
            Tell us where you’re up to and get a plan of what to practise for Module 1 or Module 2, with a video and the
            official guidance for each area. Your progress shows here as you work through it.
          </p>
          <p>
            <a className="button button--primary" href={passPlanUrl}>
              Build my pass plan
            </a>
          </p>
        </section>
        {course}
      <MemberLessons items={lessons} />
      </>
    )
  }

  const done = new Set(state.done)
  const { videos: videoCount, guides, quizzes } = planProgress(plan, done)
  const total = videoCount.total + guides.total + quizzes.total
  const ticked = videoCount.done + guides.done + quizzes.done
  const next = nextTask(plan, done)
  const areas = areaProgress(plan, done)
  const moduleName = moduleNames[plan.module]
  const hardest = plan.items[0]?.item
  const moreVideos = moreVideosFor(plan)

  return (
    <>
      <section className="pass-summary" aria-labelledby="pass-summary-title">
        <header className="pass-summary__head">
          <h2 id="pass-summary-title">Your {moduleName} pass plan <span className="badge badge--small badge--beta">Beta</span></h2>
          <p className="pass-summary__built">{builtLine(state, plan)}</p>
        </header>
        <div className="pass-summary__body">
          <div className="pass-summary__chart">
            <Doughnut done={ticked} total={total} />
            <ul className="plan-stats">
              <Stat icon="youtube-icon" label="Videos" done={videoCount.done} total={videoCount.total} verb="watched" />
              {guides.total ? (
                <Stat icon="doc-icon" label="Guidance" done={guides.done} total={guides.total} verb="read" />
              ) : null}
              <Stat icon="quiz-icon" label="Quizzes" done={quizzes.done} total={quizzes.total} verb="passed" />
            </ul>
          </div>
          {next ? (
            <PlanNextUp task={next} area={next.item ? fullLabel(next.item) : 'Every area done'} progress={state.watch[next.key]} />
          ) : (
            <div className="next-up next-up--done">
              <div className="next-up__text">
                <p className="next-up__label">All done</p>
                <h3 className="next-up__task">You’ve watched, read and passed everything in your plan.</h3>
                <p className="next-up__hint">Keep practising, and rebuild your plan if your riding has moved on.</p>
                <div className="next-up__actions">
                  {plan.module === 'mod1' ? (
                    <a className="button button--primary" href={passPlanUrl}>
                      Build my Module 2 plan
                    </a>
                  ) : null}
                  <a className="button button--secondary" href={`${passPlanUrl}#skill-results`}>
                    Open my pass plan
                  </a>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      <div className="member-grid">
        <section className="member-block member-areas" aria-labelledby="areas-title">
          <h2 id="areas-title">Your areas</h2>
          <ol className="area-list">
            {areas.map(({ item, done: areaDone, total: areaTotal, level }) => (
              <li key={item.id} className={`area-row${areaTotal && areaDone === areaTotal ? ' area-row--done' : ''}`}>
                <a className="area-row__link" href={passPlanStepUrl(item.id)}>
                  <span className="area-row__name">
                    {fullLabel(item)}
                    {level === 'struggling' ? <span className="badge badge--small badge--struggling">Struggling</span> : null}
                  </span>
                  <span className="area-row__count">
                    {areaDone} of {areaTotal}
                    <span className="visually-hidden"> done</span>
                  </span>
                  <Bar className="area-row__bar" done={areaDone} total={areaTotal} />
                </a>
              </li>
            ))}
          </ol>
        </section>

        <div className="member-side">
          <section className="member-block member-card" aria-label="Your test date">
            <TestCountdown testDate={state.testDate} left={total - ticked} />
          </section>

          {hardest ? (
            <section className="member-block member-card member-card--lesson" aria-labelledby="lesson-title">
              <h2 id="lesson-title">Finding {fullLabel(hardest).toLowerCase()} hard?</h2>
              <p>A lesson with a qualified instructor at Pass Masters is the quickest way to sort it.</p>
              <a className="button button--primary" href={BOOK_LESSON_URL} target="_blank" rel="noopener noreferrer">
                Book a lesson
                <span className="visually-hidden"> (opens in new tab)</span>
              </a>
            </section>
          ) : null}

          <section className="member-block member-card" aria-labelledby="pass-rule-title">
            <h2 id="pass-rule-title">What a {moduleName} pass needs</h2>
            <p>
              Up to {passRules[plan.module].maxRiding} riding faults, and no serious or dangerous faults.
            </p>
            <a className="link" href={resultGuideUrls[plan.module]} target="_blank" rel="noopener noreferrer">
              How {moduleName} is marked (gov.uk)
              <span className="visually-hidden"> (opens in new tab)</span>
            </a>
          </section>
        </div>
      </div>

      {moreVideos.length ? (
        <section className="member-block" aria-labelledby="videos-title">
          <h2 id="videos-title">More {moduleName} videos</h2>
          <ul className="video-row">
            {moreVideos.map((video) => (
              <li key={video.id}>
                <a className="video-tile" href={video.url} target="_blank" rel="noopener noreferrer">
                  <span className="video-tile__thumb">
                    <img
                      src={`https://i.ytimg.com/vi/${video.id}/mqdefault.jpg`}
                      alt=""
                      width="320"
                      height="180"
                      loading="lazy"
                      decoding="async"
                    />
                  </span>
                  <span className="video-tile__title">{video.title}</span>
                  <span className="visually-hidden"> (opens in new tab)</span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {course}
      <MemberLessons items={lessons} />
    </>
  )
}
