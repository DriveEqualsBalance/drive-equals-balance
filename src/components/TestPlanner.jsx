'use client'

import { Fragment, useCallback, useEffect, useRef, useState } from 'react'
import { PARTNER_EMAIL } from '@/lib/site-constants'
import { passPlanFinalQuizUrl, passPlanQuizUrl, passPlanStepUrl, passPlanUrl } from '@/lib/site-urls'
import {
  CHANNEL_URL,
  fullLabel,
  marksFor,
  moduleNames,
  passRules,
  reportItems,
  videoFor,
} from '@/lib/test-feedback-data'
import { itemRefs, sources } from '@/lib/test-feedback-sources'
import TextLink from '@/components/TextLink'
import Dialog from '@/components/members/Dialog'
import { loginRedirectUrl } from '@/lib/api'
import { fetchSavedPlan, passPlanToken, savePlan } from '@/lib/pass-plan-account'
import {
  FINAL_QUIZ,
  areaProgress,
  finalUnlocked,
  guideKey,
  isFinished,
  nextTask,
  planProgress,
  quizBlockers,
  quizKey,
  videoKey,
} from '@/lib/pass-plan-progress'
import { AREA_QUIZ_SIZE, finalQuizSize } from '@/lib/pass-plan-quiz'
import DoneMark from '@/components/DoneMark'
import PlanStep from '@/components/PlanStep'
import PlanQuiz from '@/components/PlanQuiz'
import PlanVideoDialog from '@/components/PlanVideoDialog'
import {
  LEVEL_RANK,
  LEVELS,
  MAX_RIDING,
  MODULES,
  buildPlan,
  builtPlan,
  emptyState,
  hasAnswers,
  isMarked,
  normaliseEntry,
  normaliseSaved,
} from '@/lib/pass-plan'

const OGL_URL = 'https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/'

const STORAGE_KEY = 'deb.testFeedback.v1'
/** @returns {State} */
function loadState() {
  try {
    return normaliseSaved(JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null'))
  } catch {
    return emptyState()
  }
}


function saveState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  } catch {
    /* Private mode or storage full: the tool still works, it just won't remember. */
  }
}

/**
 * Uncommon items that stay visible in "common items only" mode: the ones marked when the
 * checklist was last laid out. Like the Vite version, a row doesn't vanish while you unmark it.
 */
function revealedIds(state) {
  return new Set(
    reportItems[state.module].filter((item) => isItemMarked(state, item)).map((item) => item.id)
  )
}

/** Has the rider marked this item on the current path (faults on retest, a level on first)? */
function isItemMarked(state, item) {
  return state.path === 'first'
    ? Boolean(state.struggles[state.module][item.id])
    : isMarked(state.entries[state.module][item.id])
}

/* ——— Helpers ——— */

const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

function scrollToEl(el, block = 'start') {
  el.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block })
}

const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

/** Official guidance refs for an item; unknown sources are skipped. @returns {import('@/lib/test-feedback-sources').SourceRef[]} */
const refsFor = (item) => (itemRefs[item.id] ?? []).filter((ref) => ref && sources[ref.source])

/** The "You picked 3 areas you're really struggling with and 2 you're unsure about." sentence, as parts. */
function struggleSummary(items) {
  const s = items.filter(({ level }) => level === 'struggling').length
  const u = items.length - s
  if (s && u) {
    return [
      ['You picked ', false],
      [`${plural(s, 'area')} you’re really struggling with`, true],
      [' and ', false],
      [`${u} you’re unsure about`, true],
      ['.', false],
    ]
  }
  if (s) return [['You picked ', false], [`${plural(s, 'area')} you’re really struggling with`, true], ['.', false]]
  if (u) return [['You picked ', false], [`${plural(u, 'area')} you’re unsure about`, true], ['.', false]]
  return [['You didn’t pick any areas, so your plan is built from your notes.', false]]
}

const LEVEL_NAMES = { struggling: 'Struggling', unsure: 'Unsure' }

/** Consecutive items with the same `group` share a labelled wrapper. */
function groupItems(items) {
  const segments = []
  for (const item of items) {
    const group = item.group || null
    const last = segments[segments.length - 1]
    if (last && last.group === group) last.items.push(item)
    else segments.push({ group, items: [item] })
  }
  return segments
}

/* ——— Pieces ——— */

const NoMark = () => (
  <span className="report-row__none" aria-hidden="true">
    –
  </span>
)

function ReportRow({ item, entry, hidden, draft, onUpdate, onDraft, onDraftDone }) {
  const name = fullLabel(item)
  const marks = marksFor(item)
  return (
    <div className={`report-row${isMarked(entry) ? ' report-row--marked' : ''}`} data-item={item.id} hidden={hidden}>
      <span className="report-row__label" id={`label-${item.id}`}>
        {item.label}
      </span>
      {marks.includes('riding') ? (
        <span className="stepper">
          <button
            type="button"
            className="stepper__btn"
            data-step="-1"
            aria-label={`Fewer riding faults for ${name}`}
            onClick={() => onUpdate(item, { riding: entry.riding - 1 })}
          >
            −
          </button>
          <input
            type="number"
            className="stepper__input"
            min="0"
            max={MAX_RIDING}
            step="1"
            inputMode="numeric"
            value={draft ?? String(entry.riding)}
            data-field="riding"
            aria-label={`Riding faults for ${name}`}
            onChange={(event) => {
              onDraft(item.id, event.target.value)
              onUpdate(item, { riding: event.target.value }, { keepDraft: true })
            }}
            // Normalise the typed value (e.g. "-3" or "4.5") once the user leaves the field.
            onBlur={() => onDraftDone(item.id)}
          />
          <button
            type="button"
            className="stepper__btn"
            data-step="1"
            aria-label={`More riding faults for ${name}`}
            onClick={() => onUpdate(item, { riding: entry.riding + 1 })}
          >
            +
          </button>
        </span>
      ) : (
        <NoMark />
      )}
      {marks.includes('serious') ? (
        <label className="report-row__flag report-row__flag--serious">
          <input
            type="checkbox"
            data-field="serious"
            checked={entry.serious}
            aria-label={`Serious fault for ${name}`}
            onChange={(event) => onUpdate(item, { serious: event.target.checked })}
          />
          <span aria-hidden="true">S</span>
        </label>
      ) : (
        <NoMark />
      )}
      {marks.includes('dangerous') ? (
        <label className="report-row__flag report-row__flag--dangerous">
          <input
            type="checkbox"
            data-field="dangerous"
            checked={entry.dangerous}
            aria-label={`Dangerous fault for ${name}`}
            onChange={(event) => onUpdate(item, { dangerous: event.target.checked })}
          />
          <span aria-hidden="true">D</span>
        </label>
      ) : (
        <NoMark />
      )}
    </div>
  )
}

const STRUGGLE_OPTIONS = [
  { value: 'fine', label: 'Fine' },
  { value: 'unsure', label: 'A bit unsure' },
  { value: 'struggling', label: 'Really struggling' },
]

/** First path: one native radio group per item (one Tab stop, arrow keys change level). "Fine" is stored as no entry. */
function StruggleRow({ item, module, level, hidden, onChange }) {
  const name = `struggle-${module}-${item.id}`
  return (
    <fieldset className={`struggle-row${level ? ' struggle-row--marked' : ''}`} data-item={item.id} hidden={hidden}>
      <legend className="struggle-row__label">
        <span className="struggle-row__plain">{item.plain || item.label}</span>
        <span className="struggle-row__report">{item.label}</span>
      </legend>
      <div className="struggle">
        {STRUGGLE_OPTIONS.map((option) => (
          <label className={`struggle__option struggle__option--${option.value}`} key={option.value}>
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={(level || 'fine') === option.value}
              onChange={() => onChange(item, option.value)}
            />{' '}
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

const PATH_CARDS = [
  {
    path: 'first',
    title: 'I’m getting ready for my first test',
    text: 'Pick the skills you find hard. You don’t need a test report.',
  },
  { path: 'retest', title: 'I’ve done a test before', text: 'Copy the faults from your test report.' },
]

const PATH_BAR_TEXT = {
  first: 'You’re preparing for your first test',
  retest: 'You’ve done a test before',
}

const LEDES = {
  none: 'Tell us where you’re up to and get a plan of what to practise for Module 1 or Module 2.',
  first: 'Pick the skills you find hard and get a plan of what to practise before your Module 1 or Module 2 test.',
  retest:
    'Copy the faults from your Module 1 or Module 2 report and get a practice plan that tackles the serious ones first.',
}

/** The two start cards. Buttons, not radios: choosing is an action that reveals the form. */
function PathStart({ current, cardsRef, onChoose, notice }) {
  return (
    <div className="path-start" id="path-start" role="group" aria-labelledby="path-title" ref={cardsRef}>
      {/* Polite live region, always present so "cleared" is announced when it appears. */}
      <p className="status path-start__notice" role="status" aria-live="polite">
        {notice}
      </p>
      <h2 id="path-title" className="path-start__title" tabIndex={-1}>
        Where are you up to?
      </h2>
      <ul className="path-start__cards">
        {PATH_CARDS.map((card) => (
          <li key={card.path}>
            <button
              type="button"
              className="path-card"
              data-path={card.path}
              aria-current={current === card.path ? 'true' : undefined}
              onClick={() => onChoose(card.path)}
            >
              <span className="path-card__title">{card.title}</span>
              <span className="path-card__text">{card.text}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

function FaultBadges({ entry }) {
  return (
    <>
      {entry.dangerous ? <span className="badge badge--danger">Dangerous</span> : null}
      {entry.serious ? <span className="badge badge--serious">Serious</span> : null}
      {entry.riding > 0 ? <span className="badge">{plural(entry.riding, 'riding fault')}</span> : null}
    </>
  )
}

/** A plan item's badges: how hard the rider finds it (first test), or its faults (retest). */
function ItemBadges({ first, level, entry }) {
  if (!first) return <FaultBadges entry={entry} />
  return <span className={`badge${level === 'struggling' ? ' badge--struggling' : ''}`}>{LEVEL_NAMES[level]}</span>
}

/** "a, b and c" */
function listOf(parts) {
  return parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`
}

/** Retest: what stands between the report and a pass, e.g. "2 serious faults and 1 riding fault over the limit". */
function passGap(sum, maxRiding) {
  const over = sum.riding - maxRiding
  return listOf([
    sum.dangerous ? plural(sum.dangerous, 'dangerous fault') : '',
    sum.serious ? plural(sum.serious, 'serious fault') : '',
    over > 0 ? `${plural(over, 'riding fault')} over the limit` : '',
  ].filter(Boolean))
}

/** What "Carry on" does next: watch the area's video, read one of its guidance pages, or take its quiz. */
function taskLine(task) {
  if (task.kind === 'quiz') return 'Take the quiz'
  if (task.kind === 'final') return 'Take the final quiz'
  return task.kind === 'video' ? `Watch “${task.title}”` : `Read ${task.from}: ${task.title}`
}

/** Where a task is done: the area's page, its quiz, or the final quiz. */
const taskUrl = (task) =>
  task.kind === 'final' ? passPlanFinalQuizUrl : task.kind === 'quiz' ? passPlanQuizUrl(task.item.id) : passPlanStepUrl(task.item.id)

/**
 * The plan's areas as a short numbered index: each row is one link to that area's own page, with
 * its badges and how much of it is done. The detail (video, drills, guidance) lives on that page.
 */
function AreaIndex({ plan, done }) {
  const first = plan.path === 'first'
  return (
    <ol className="plan-list">
      {areaProgress(plan, done).map(({ item, level, entry, done: count, total }, index) => {
        const complete = total > 0 && count === total
        const classes = ['plan-row', first && level === 'struggling' ? 'plan-row--struggling' : '', complete ? 'plan-row--done' : '']
        return (
          <li className={classes.filter(Boolean).join(' ')} key={item.id}>
            <a className="plan-row__link" id={`plan-${item.id}`} href={passPlanStepUrl(item.id)}>
              <span className="plan-row__num" aria-hidden="true">
                {index + 1}
              </span>
              <span className="plan-row__main">
                <span className="plan-row__title">{fullLabel(item)}</span>
                {first && item.plain ? <span className="plan-row__plain">{item.plain}</span> : null}
              </span>
              <span className="plan-row__badges">
                <ItemBadges first={first} level={level} entry={entry} />
              </span>
              <span className="plan-row__progress">
                {complete ? (
                  <DoneMark label="Done" />
                ) : (
                  <>
                    <span>
                      {count} of {total} done
                    </span>
                    <progress className="plan-row__bar" max={total} value={count} aria-hidden="true"></progress>
                  </>
                )}
              </span>
              <span className="plan-row__chevron" aria-hidden="true">
                ›
              </span>
            </a>
          </li>
        )
      })}
    </ol>
  )
}

/** The next unticked video or guidance page in plan order, as one button to that area's page. */
function CarryOn({ plan, done }) {
  const task = nextTask(plan, done)
  if (!task) {
    return (
      <div className="carry-on carry-on--done">
        <h3 className="carry-on__title">You’ve worked through every area</h3>
        <p className="carry-on__text">
          Every video, guidance page and quiz in your plan is done, final quiz included. Keep practising the drills,
          and update your plan after your next lesson or test.
        </p>
      </div>
    )
  }
  if (task.kind === 'final') {
    return (
      <div className="carry-on">
        <p className="carry-on__kicker">Last step</p>
        <h3 className="carry-on__title">Final quiz</h3>
        <p className="carry-on__text">
          Every area is done. {finalQuizSize(plan.items.length)} questions across your whole plan.
        </p>
        <a className="button button--primary carry-on__button" href={passPlanFinalQuizUrl}>
          Take the final quiz
        </a>
      </div>
    )
  }
  const index = plan.items.findIndex(({ item }) => item.id === task.item.id)
  const area = areaProgress(plan, done)[index]
  const { videos, guides, quizzes } = planProgress(plan, done)
  const started = videos.done + guides.done + quizzes.done > 0
  return (
    <div className="carry-on">
      <p className="carry-on__kicker">{started ? 'Carry on' : 'Start here'}</p>
      <h3 className="carry-on__title">
        {index + 1}. {fullLabel(task.item)}
      </h3>
      <p className="carry-on__text">
        Next: {taskLine(task)} · {area.done} of {area.total} done in this area
      </p>
      <a className="button button--primary carry-on__button" href={taskUrl(task)}>
        {task.kind === 'quiz' ? 'Take the quiz' : started ? 'Carry on' : 'Start'}
        <span className="visually-hidden"> with {fullLabel(task.item)}</span>
      </a>
    </div>
  )
}

/** Official guidance links, each labelled with the document it comes from (right column).
 *  Each opens the overlay (SourceDialog); the overlay has the button to the full page. */
function SourceLinks({ item, onOpen, done }) {
  const refs = (itemRefs[item.id] ?? []).map((ref, index) => ({ ref, index })).filter(({ ref }) => ref && sources[ref.source])
  if (!refs.length) return null
  const headingId = `src-${item.id}`
  return (
    <div className="plan-item__sources">
      <strong id={headingId} className="plan-item__sources-title">
        Official guidance
      </strong>
      <ul aria-labelledby={headingId}>
        {refs.map(({ ref, index }) => (
          <li key={`${ref.source}-${ref.label}-${ref.url}`} className="plan-source">
            <span className="plan-source__from" aria-hidden="true">
              {sources[ref.source].shortName}
            </span>
            <button
              type="button"
              className="link plan-source__link"
              aria-haspopup="dialog"
              data-href={ref.url}
              onClick={() => onOpen({ itemId: item.id, index })}
            >
              <span className="visually-hidden">{sources[ref.source].shortName}: </span>
              {ref.label}
            </button>
            {done.has(guideKey(ref)) ? <DoneMark label="Read" /> : null}
          </li>
        ))}
      </ul>
    </div>
  )
}

const isPdf = (url) => new URL(url).pathname.endsWith('.pdf')

/** What to say about a PDF ref, which has no section to show. */
function pdfNote(ref) {
  const page = new URL(ref.url).hash.match(/page=(\d+)/)?.[1]
  if (ref.source === 'report') {
    return `This fault is marked in the “${ref.label}” box of the DVSA motorcycle Module 2 test report (form MC-Mod2). The form is a two-page PDF, so it opens in its own tab.`
  }
  return `${ref.label} in the National standard for riding mopeds and motorcycles, which sets out what a safe rider must be able to do and understand. The standard is a PDF, so it opens in its own tab${page ? ` at page ${page}` : ''}.`
}

/** Excerpts already loaded this visit, by "itemId:index". */
const excerptCache = new Map()

/** The overlay for one "Official guidance" link: the gov.uk section, or a note for PDFs. */
function SourceDialog({ target, onClose }) {
  const ref = target ? itemRefs[target.itemId]?.[target.index] : null
  const key = target ? `${target.itemId}:${target.index}` : ''
  const [loaded, setLoaded] = useState({ key: '', excerpt: null, failed: false })

  useEffect(() => {
    if (!ref || isPdf(ref.url) || excerptCache.has(key)) return undefined
    const controller = new AbortController()
    const url = `${passPlanUrl}excerpt/?item=${encodeURIComponent(target.itemId)}&ref=${target.index}`
    fetch(url, { signal: controller.signal })
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error(String(response.status)))))
      .then((excerpt) => {
        excerptCache.set(key, excerpt)
        setLoaded({ key, excerpt, failed: false })
      })
      .catch((error) => {
        if (error.name !== 'AbortError') setLoaded({ key, excerpt: null, failed: true })
      })
    return () => controller.abort()
  }, [ref, key, target])

  const source = ref ? sources[ref.source] : null
  const pdf = ref ? isPdf(ref.url) : false
  const excerpt = excerptCache.get(key) ?? (loaded.key === key ? loaded.excerpt : null)
  const failed = loaded.key === key && loaded.failed
  const loading = Boolean(ref) && !pdf && !excerpt && !failed

  return (
    <Dialog
      open={Boolean(ref)}
      onClose={onClose}
      labelledBy="source-dialog-title"
      initialFocusId="source-dialog-close"
      className="source-dialog"
      closeOnBackdrop
    >
      {ref ? (
        <div className="source-dialog__inner">
          <header className="source-dialog__head">
            <div>
              <p className="source-dialog__from">{source.name}</p>
              <h2 id="source-dialog-title">{ref.label}</h2>
              {excerpt?.pageTitle ? <p className="source-dialog__page">From “{excerpt.pageTitle}” on gov.uk</p> : null}
            </div>
            <button type="button" id="source-dialog-close" className="source-dialog__close" onClick={onClose}>
              <span aria-hidden="true">×</span>
              <span className="visually-hidden">Close</span>
            </button>
          </header>

          <div className="source-dialog__body" tabIndex={0} aria-busy={loading} aria-label={`${ref.label}, excerpt`}>
            {pdf ? <p>{pdfNote(ref)}</p> : null}
            {loading ? <p className="source-dialog__status">Loading this section from gov.uk…</p> : null}
            {failed ? (
              <p className="source-dialog__status">
                We couldn’t load this section from gov.uk just now. You can still read it on gov.uk.
              </p>
            ) : null}
            {excerpt ? (
              <>
                <div className="source-excerpt" dangerouslySetInnerHTML={{ __html: excerpt.html }} />
                {excerpt.truncated ? (
                  <p className="source-dialog__status">This section continues on gov.uk.</p>
                ) : null}
              </>
            ) : null}
          </div>

          <footer className="source-dialog__foot">
            {/* Reading it here is the point, so "Done" leads; gov.uk is there for the full page. */}
            <div className="source-dialog__actions">
              <button type="button" className="button button--primary" onClick={onClose}>
                Done
              </button>
              <TextLink href={ref.url} external>
                {pdf ? 'Open the PDF' : 'Read it on gov.uk'}
              </TextLink>
            </div>
            <p className="source-dialog__licence">
              {pdf ? '' : 'Excerpt from gov.uk, which has the latest version. '}Contains public sector information
              licensed under the{' '}
              <TextLink href={OGL_URL} external>
                Open Government Licence v3.0
              </TextLink>
              .
            </p>
          </footer>
        </div>
      ) : null}
    </Dialog>
  )
}

/* ——— Planner ——— */

const EMPTY_ENTRY = { riding: 0, serious: false, dangerous: false }

/** The /pass-plan/ "Pass Plan" tool. State lives in this browser's localStorage only. */
/** Signed out: the plan is built but shown only after signing up or in (it then opens again). */
function PlanGate({ plan, checking, headingRef, next = `${passPlanUrl}#skill-results` }) {
  const areas = plan.items.length + (plan.note ? 1 : 0)
  const href = loginRedirectUrl(next)
  return (
    <div className="plan-gate">
      <h2 id="results-title" tabIndex={-1} ref={headingRef}>
        Your {moduleNames[plan.module]} pass plan is ready
      </h2>
      {checking ? (
        <p className="plan-gate__lede">Checking whether you’re signed in…</p>
      ) : (
        <>
          <p className="plan-gate__lede">
            <strong>{plural(areas, 'area')} to work on.</strong> Sign up free or sign in to see your plan. It’s saved to
            your account, so you can pick it up on any device, and it tracks the videos you watch and the guidance you read.
          </p>
          <div className="results-actions">
            <a className="button button--primary" href={href}>
              Sign up free
            </a>
            <a className="button button--secondary" href={href}>
              Sign in
            </a>
          </div>
        </>
      )}
    </div>
  )
}

const SYNC_TEXT = {
  saving: 'Saving to your account…',
  saved: 'Saved to your account.',
  error: 'Couldn’t save to your account just now. Your plan is still saved in this browser.',
}

/** "7% done", a bar, "Videos: 0 of 4 watched · Guidance: 1 of 11 read", and the save status. */
function PlanProgress({ progress, sync }) {
  const { videos, guides, quizzes } = progress
  const total = videos.total + guides.total + quizzes.total
  const done = videos.done + guides.done + quizzes.done
  if (!total) return null
  // Rounded the same way as the members area's doughnut, so both say the same number.
  const percent = Math.round((done / total) * 100)
  return (
    <div className="plan-progress">
      <p className="plan-progress__headline">
        <strong className="plan-progress__percent">{percent}% done</strong>
        <span className="plan-progress__of">
          {done} of {total} videos, guidance pages and quizzes
        </span>
      </p>
      <progress className="plan-progress__bar" max={total} value={done} aria-label="Your progress through this plan">
        {percent}%
      </progress>
      <p className="plan-progress__text">
        <span>
          <strong>Videos:</strong> {videos.done} of {videos.total} watched
        </span>
        {guides.total ? (
          <span>
            <strong>Guidance:</strong> {guides.done} of {guides.total} read
          </span>
        ) : null}
        <span>
          <strong>Quizzes:</strong> {quizzes.done} of {quizzes.total} passed
        </span>
      </p>
      <p className="plan-progress__hint">
        A video counts once you’ve watched it to the end, and guidance once you’ve opened it. Each area’s quiz unlocks
        when its video and guidance are done, and the final quiz when every area is.
      </p>
      <p className={`plan-progress__sync${sync === 'error' ? ' plan-progress__sync--error' : ''}`} role="status">
        {SYNC_TEXT[sync] || ''}
      </p>
    </div>
  )
}

/** The licence line for the gov.uk guidance links. */
function GuidanceAttribution() {
  return (
    <p className="plan-attribution">
      Official guidance links go to gov.uk. Contains public sector information licensed under the{' '}
      <TextLink href={OGL_URL} external>
        Open Government Licence v3.0
      </TextLink>
      . © Crown copyright.
    </p>
  )
}

/** An area's quiz page: locked until its video and guidance are done. */
function AreaQuizPage({ plan, index, done, result, onResult }) {
  const { item } = plan.items[index]
  const blockers = quizBlockers(item, plan.module, done)
  const next = plan.items[index + 1]?.item
  const after = (primary) => {
    const className = `button button--${primary ? 'primary' : 'secondary'}`
    if (next) {
      return (
        <a className={className} href={passPlanStepUrl(next.id)}>
          Next area: {fullLabel(next)}
        </a>
      )
    }
    if (finalUnlocked(plan, done)) {
      return (
        <a className={className} href={passPlanFinalQuizUrl}>
          Take the final quiz
        </a>
      )
    }
    return (
      <a className={className} href={`${passPlanUrl}#skill-results`}>
        Back to my pass plan
      </a>
    )
  }
  return (
    <>
      <header className="plan-step__head">
        <a className="link plan-step__back" href={passPlanStepUrl(item.id)}>
          <span aria-hidden="true">← </span>
          {fullLabel(item)}
        </a>
        <p className="plan-step__count">
          {moduleNames[plan.module]} · Area {index + 1} of {plan.items.length} · Quiz
        </p>
        <h1 id="step-title">Quiz: {fullLabel(item)}</h1>
      </header>
      <PlanQuiz
        scope={item.id}
        size={AREA_QUIZ_SIZE}
        intro="Questions on this area, from its video, practice tips and official guidance."
        locked={
          blockers.length ? (
            <>
              <p className="quiz__locked-lede">Finish this area first to unlock its quiz. Still to do:</p>
              <ul className="quiz__todo">
                {blockers.map((task) => (
                  <li key={task.key}>{taskLine(task)}</li>
                ))}
              </ul>
              <a className="button button--primary" href={passPlanStepUrl(item.id)}>
                Go to {fullLabel(item)}
              </a>
            </>
          ) : null
        }
        best={result}
        passed={done.has(quizKey(item.id))}
        onResult={(r) => onResult(item.id, r)}
        after={after}
      />
    </>
  )
}

/** The final quiz page: every area of the plan, once each one is done, quiz included. */
function FinalQuizPage({ plan, done, result, onResult }) {
  const areas = areaProgress(plan, done)
  const left = areas.filter((area) => area.done < area.total)
  return (
    <>
      <header className="plan-step__head">
        <a className="link plan-step__back" href={`${passPlanUrl}#skill-results`}>
          <span aria-hidden="true">← </span>All areas
        </a>
        <p className="plan-step__count">{moduleNames[plan.module]} · Final quiz</p>
        <h1 id="step-title">Final quiz</h1>
      </header>
      <PlanQuiz
        scope={FINAL_QUIZ}
        areas={plan.items.map(({ item }) => item.id)}
        size={finalQuizSize(plan.items.length)}
        intro={`Questions across all ${plan.items.length === 1 ? 'of your plan' : `${plan.items.length} areas of your plan`}.`}
        locked={
          finalUnlocked(plan, done) ? null : (
            <>
              <p className="quiz__locked-lede">
                The final quiz unlocks when every area is done, its quiz included. Areas still to finish:
              </p>
              <ul className="quiz__todo">
                {left.map(({ item, done: count, total }) => (
                  <li key={item.id}>
                    <a className="link" href={passPlanStepUrl(item.id)}>
                      {fullLabel(item)}
                    </a>{' '}
                    ({count} of {total} done)
                  </li>
                ))}
              </ul>
              <a className="button button--primary" href={`${passPlanUrl}#skill-results`}>
                Back to my pass plan
              </a>
            </>
          )
        }
        best={result}
        passed={done.has(quizKey(FINAL_QUIZ))}
        onResult={(r) => onResult(FINAL_QUIZ, r)}
        after={(primary) => (
          <a className={`button button--${primary ? 'primary' : 'secondary'}`} href={`${passPlanUrl}#skill-results`}>
            Back to my pass plan
          </a>
        )}
      />
    </>
  )
}

/** A step page with nothing to show: no plan here, or this area isn't in it. */
function StepMissing({ hasPlan, signedIn, next }) {
  return (
    <div className="plan-step__missing">
      <h1 id="step-title">{hasPlan ? 'This area isn’t in your pass plan' : 'We couldn’t find your pass plan'}</h1>
      <p>
        {hasPlan
          ? 'Your plan may have changed since you opened this link.'
          : signedIn
            ? 'Build a plan first, then each area gets its own page.'
            : 'Sign in if you’ve already made one, or build a plan now.'}
      </p>
      <div className="results-actions">
        <a className="button button--primary" href={hasPlan ? `${passPlanUrl}#skill-results` : passPlanUrl}>
          {hasPlan ? 'Open my pass plan' : 'Build my pass plan'}
        </a>
        {hasPlan || signedIn ? null : (
          <a className="button button--secondary" href={loginRedirectUrl(next)}>
            Sign in
          </a>
        )}
      </div>
    </div>
  )
}

/**
 * @param {{ stepId?: string, quiz?: 'area' | 'final' }} props `stepId`: show just that area of the built
 *   plan (PlanStep), for /pass-plan/<item id>/; with `quiz` "area", that area's quiz
 *   (/pass-plan/<item id>/quiz/). `quiz` "final" alone: the final quiz (/pass-plan/final-quiz/).
 *   Without either, the whole planner.
 */
export default function TestPlanner({ stepId, quiz }) {
  const [state, setState] = useState(emptyState)
  const [revealed, setRevealed] = useState(() => new Set())
  const [drafts, setDrafts] = useState({})
  const [status, setStatusState] = useState({ message: '', kind: 'info' })
  const [severityOpen, setSeverityOpen] = useState(false)
  const [plan, setPlan] = useState(null) // snapshot taken on submit
  const [openSource, setOpenSource] = useState(null) // { itemId, index } shown in SourceDialog
  const closeSource = useCallback(() => setOpenSource(null), [])
  const [playing, setPlaying] = useState(null) // the video open in PlanVideoDialog
  const closeVideo = useCallback(() => setPlaying(null), [])
  const stateRef = useRef(state)
  stateRef.current = state
  const [resultsStale, setResultsStale] = useState(false)
  // Back on a page with a plan already built, the form starts collapsed. It stays open once opened.
  const [formOpen, setFormOpen] = useState(true)
  const formOpenedRef = useRef(false)
  const [focusRequest, setFocusRequest] = useState(null)
  const [ready, setReady] = useState(false) // saved state has been read
  const [picking, setPicking] = useState(false) // "Change" pressed: the start cards are showing
  const [startNotice, setStartNotice] = useState('') // shown above the start cards, e.g. after clearing
  const [account, setAccountState] = useState('checking') // 'checking' | 'out' | 'in': can the plan be shown?
  const [sync, setSync] = useState('') // '' | 'saving' | 'saved' | 'error': saving to the account
  const accountRef = useRef('checking')
  const saveTimerRef = useRef(null)
  const latestRef = useRef(null) // the newest state committed on this page, if any since load

  const checklistRef = useRef(null)
  const rowsRef = useRef(null)
  const toggleAllRef = useRef(null)
  const resultsHeadingRef = useRef(null)
  const pathBarRef = useRef(null)
  const cardsRef = useRef(null)

  const first = state.path === 'first'
  const entries = state.entries[state.module]
  const levels = state.struggles[state.module]
  const notes = first ? state.firstNotes : state.notes
  const isError = status.kind === 'error' && Boolean(status.message)

  const setAccount = (value) => {
    accountRef.current = value
    setAccountState(value)
  }

  /** Show a loaded state, reopening the plan that was last built if it's for this path and module. */
  function applyLoaded(next) {
    setState(next)
    setRevealed(revealedIds(next))
    const built = builtPlan(next)
    setPlan(built)
    setFormOpen(!built || formOpenedRef.current)
    setResultsStale(false)
  }

  // Saved state can only be read in the browser, after the server-rendered empty checklist.
  // Signed in, the account's copy is fetched too, and the newer of the two wins.
  useEffect(() => {
    const local = loadState()
    applyLoaded(local)
    setReady(true)
    let cancelled = false
    ;(async () => {
      const token = await passPlanToken()
      if (cancelled) return
      if (!token) {
        setAccount('out')
        return
      }
      let current = local
      try {
        const saved = await fetchSavedPlan(token)
        if (cancelled) return
        const savedAt = saved.updatedAt ? Date.parse(saved.updatedAt) : 0
        // An edit made while this was loading is newer than either copy: keep it.
        const edited = latestRef.current
        if (edited) {
          current = edited
          accountRef.current = 'in'
          queueSave(edited)
        } else if (saved.state && (savedAt > local.savedAt || !hasAnswers(local))) {
          current = { ...normaliseSaved(saved.state), savedAt: savedAt || Date.now() }
          saveState(current)
          applyLoaded(current)
        } else if (hasAnswers(local) || local.built) {
          savePlan(local).catch(() => setSync('error'))
        }
      } catch (error) {
        if (cancelled) return
        if (error?.status === 401) {
          setAccount('out')
          return
        }
        setSync('error')
      }
      setAccount('in')
      // Back from signing in through the plan's gate: take them straight to it.
      const hash = window.location.hash
      if (!current.built) return
      if (hash === '#skill-results' || hash.startsWith('#plan-')) setFocusRequest(hash.slice(1))
      // From the members area's "Next up": play that item's video, or open that guidance.
      const built = builtPlan(current)
      const watchId = hash.match(/^#watch-(.+)$/)?.[1]
      const readMatch = hash.match(/^#read-(.+)-(\d+)$/)
      const item = built?.items.find(({ item: it }) => it.id === (watchId ?? readMatch?.[1]))?.item
      if (item && watchId) {
        setFocusRequest(`plan-${item.id}`)
        const video = videoFor(item, built.module)
        setPlaying({ ...video, key: videoKey(video) })
      } else if (item && readMatch && itemRefs[item.id]?.[Number(readMatch[2])]) {
        setFocusRequest(`plan-${item.id}`)
        setOpenSource({ itemId: item.id, index: Number(readMatch[2]) })
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  // A reload collapses the form, so the old scroll position would land far past the plan: start at the top.
  const hasPlan = Boolean(plan)
  useEffect(() => {
    window.history.scrollRestoration = hasPlan && !stepId ? 'manual' : 'auto'
  }, [hasPlan, stepId])

  /** Signed in: save this state to the account shortly after the last change. */
  function queueSave(next) {
    if (accountRef.current !== 'in') return
    clearTimeout(saveTimerRef.current)
    setSync('saving')
    saveTimerRef.current = setTimeout(async () => {
      try {
        const saved = await savePlan(next)
        if (!saved) {
          setSync('')
          setAccount('out')
          return
        }
        setSync('saved')
      } catch {
        setSync('error')
      }
    }, 800)
  }

  // Focus and scroll after the DOM reflects the change that asked for it.
  useEffect(() => {
    if (!focusRequest) return
    setFocusRequest(null)
    if (focusRequest.startsWith('plan-')) {
      // From the members area's list of areas: that area of the plan.
      const target = document.getElementById(focusRequest)
      if (target) {
        scrollToEl(target)
        target.focus({ preventScroll: true })
        return
      }
    }
    if (focusRequest === 'results' || focusRequest === 'skill-results' || focusRequest.startsWith('plan-')) {
      const heading = resultsHeadingRef.current
      if (!heading) return
      scrollToEl(heading)
      heading.focus({ preventScroll: true })
    } else if (focusRequest === 'first-row') {
      const row = rowsRef.current?.querySelector(
        '.report-row:not([hidden]) input, .struggle-row:not([hidden]) input:checked'
      )
      row?.focus({ preventScroll: true })
      if (row) scrollToEl(row, 'center')
    } else if (focusRequest === 'checklist') {
      const checklist = checklistRef.current
      if (!checklist) return
      scrollToEl(checklist)
      const target = first
        ? checklist.querySelector('.struggle-row:not([hidden]) input:checked')
        : checklist.querySelector('.report-row:not([hidden]) input')
      target?.focus({ preventScroll: true })
    } else if (focusRequest === 'path-bar') {
      pathBarRef.current?.focus()
    } else if (focusRequest === 'path-title') {
      const title = document.getElementById('path-title')
      title?.focus({ preventScroll: true })
      if (title) scrollToEl(title, 'center')
    } else if (focusRequest === 'path-card') {
      cardsRef.current?.querySelector('.path-card[aria-current="true"]')?.focus()
    } else if (focusRequest === 'toggle-all') {
      toggleAllRef.current?.focus()
    }
  }, [focusRequest])

  /** @param {string} message @param {'info' | 'error'} [kind] */
  const setStatus = (message, kind = 'info') => setStatusState({ message, kind })

  function commit(next) {
    const stamped = { ...next, savedAt: Date.now() }
    latestRef.current = stamped
    stateRef.current = stamped
    setState(stamped)
    saveState(stamped)
    queueSave(stamped)
  }

  /** Tick a guidance page read (it was opened), everywhere it appears. */
  function markDone(key) {
    const current = stateRef.current
    if (current.done.includes(key)) return
    commit({ ...current, done: [...current.done, key] })
  }

  /** A finished quiz: keep the best score, and tick it off when passed. A pass is never undone. */
  function recordQuiz(scope, result) {
    const current = stateRef.current
    const before = current.quiz[scope]
    const best = !before || result.score / result.total >= before.score / before.total
    const key = quizKey(scope)
    const done = result.passed && !current.done.includes(key) ? [...current.done, key] : current.done
    if (!best && done === current.done) return
    commit({
      ...current,
      quiz: best ? { ...current.quiz, [scope]: { score: result.score, total: result.total, at: Date.now() } } : current.quiz,
      done,
    })
  }

  /** Progress from the video player; watched to the end ticks it, everywhere it appears. */
  function setWatch(key, progress) {
    const current = stateRef.current
    const before = current.watch[key]
    const at = Math.max(progress.at, before?.at ?? 0) // rewatching the start doesn't lose progress
    const next = { at, len: progress.len }
    const finished = isFinished(at, progress.len)
    if (before && before.at === next.at && before.len === next.len) return
    const done = finished && !current.done.includes(key) ? [...current.done, key] : current.done
    commit({ ...current, watch: { ...current.watch, [key]: next }, done })
  }

  // Opening a guidance excerpt is reading it.
  useEffect(() => {
    if (!openSource) return
    const ref = itemRefs[openSource.itemId]?.[openSource.index]
    if (ref && sources[ref.source]) markDone(guideKey(ref))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openSource])

  function hideResults() {
    setPlan(null)
    setResultsStale(false)
  }

  /** After an edit: clear a validation error, and flag an existing plan as out of date. */
  function afterEdit() {
    if (isError) setStatus('')
    if (plan && !resultsStale) {
      setResultsStale(true)
      setStatus(
        `You’ve changed your ${first ? 'answers' : 'entries'}. Select “Build my pass plan” to update the plan below.`
      )
    }
  }

  function updateEntry(item, patch, { keepDraft = false } = {}) {
    const current = entries[item.id] || EMPTY_ENTRY
    const nextEntry = normaliseEntry({ ...current, ...patch }, item)
    const moduleEntries = { ...entries }
    if (isMarked(nextEntry)) moduleEntries[item.id] = nextEntry
    else delete moduleEntries[item.id]
    commit({ ...state, entries: { ...state.entries, [state.module]: moduleEntries } })
    if (!keepDraft) clearDraft(item.id)
    afterEdit()
  }

  function setDraft(id, value) {
    setDrafts((current) => ({ ...current, [id]: value }))
  }

  function clearDraft(id) {
    setDrafts((current) => {
      if (!(id in current)) return current
      const next = { ...current }
      delete next[id]
      return next
    })
  }

  function updateStruggle(item, value) {
    const moduleLevels = { ...levels }
    if (value === 'fine') delete moduleLevels[item.id]
    else moduleLevels[item.id] = value
    commit({ ...state, struggles: { ...state.struggles, [state.module]: moduleLevels } })
    afterEdit()
  }

  function changeModule(module) {
    const next = { ...state, module }
    commit(next)
    setRevealed(revealedIds(next))
    setDrafts({})
    hideResults()
    setStatus(
      first
        ? `Showing the ${moduleNames[module]} skills. Your answers for each module are kept separately.`
        : `Showing the ${moduleNames[module]} report items. Your entries for each module are kept separately.`
    )
  }

  function choosePath(path) {
    setPicking(false)
    setStartNotice('')
    setFocusRequest('path-bar')
    if (path === state.path) return
    const next = { ...state, path }
    commit(next)
    setRevealed(revealedIds(next))
    setDrafts({})
    hideResults()
    // The first choice reads back through the focused bar; only a switch needs saying.
    if (state.path) {
      setStatus(
        path === 'first'
          ? 'Showing the first-test checklist. Your answers for each path are kept separately.'
          : 'Showing the test report checklist. Your entries for each path are kept separately.'
      )
    } else {
      setStatus('')
    }
  }

  function showPathCards() {
    setPicking(true)
    setFocusRequest('path-card')
  }

  function toggleShowAll() {
    const next = { ...state, showAll: !state.showAll }
    commit(next)
    setRevealed(revealedIds(next))
    setFocusRequest('toggle-all')
  }

  function changeNotes(value) {
    commit({ ...state, [first ? 'firstNotes' : 'notes']: value })
    afterEdit()
  }

  /* ——— Results ——— */

  function submit(event) {
    event.preventDefault()
    const marked = first ? Object.keys(levels).length > 0 : Object.values(entries).some(isMarked)
    if (!marked && !notes.trim()) {
      hideResults()
      setStatus(
        first
          ? 'Pick at least one area you find hard, or add a note.'
          : 'Enter at least one fault from your report, or add a note.',
        'error'
      )
      setFocusRequest('first-row')
      return
    }
    const built = buildPlan(state)
    // A new plan needs a new final quiz: the last one covered the old plan's areas.
    const { [FINAL_QUIZ]: _oldFinal, ...quizResults } = state.quiz
    commit({
      ...state,
      done: state.done.filter((key) => key !== quizKey(FINAL_QUIZ)),
      quiz: quizResults,
      built: { path: state.path, module: state.module, at: Date.now() },
    })
    setPlan(built)
    setResultsStale(false)
    const areas = plural(built.items.length + (built.note ? 1 : 0), 'area')
    setStatus(
      accountRef.current === 'in'
        ? `Pass plan ready: ${areas}.`
        : `Pass plan ready: ${areas}. Sign up or sign in to see it.`
    )
    setFocusRequest('results')
  }

  /** Open the form (it may be collapsed) at the checklist. */
  function editPlan() {
    formOpenedRef.current = true
    setFormOpen(true)
    setFocusRequest('checklist')
  }

  /** Wipe everything this page saved (both paths, both modules, the chosen path) and start over. */
  function clearSaved() {
    if (!window.confirm('Clear everything saved here? This removes your answers for both tests and both paths.')) return
    const next = { ...emptyState(), savedAt: Date.now() }
    latestRef.current = next
    setState(next)
    try {
      localStorage.removeItem(STORAGE_KEY)
    } catch {
      /* Storage unavailable: nothing was saved. */
    }
    queueSave(next)
    setRevealed(revealedIds(next))
    setDrafts({})
    hideResults()
    setPicking(false)
    setStatus('')
    setStartNotice('Your saved plan has been cleared.')
    setFocusRequest('path-title')
  }

  /* ——— Checklist layout ——— */

  const isRowHidden = (item) => !state.showAll && !item.common && !revealed.has(item.id)
  const hiddenCount = reportItems[state.module].filter(isRowHidden).length
  const segments = groupItems(reportItems[state.module])

  const renderRow = (item) =>
    first ? (
      <StruggleRow
        key={item.id}
        item={item}
        module={state.module}
        level={levels[item.id]}
        hidden={isRowHidden(item)}
        onChange={updateStruggle}
      />
    ) : (
      <ReportRow
        key={item.id}
        item={item}
        entry={entries[item.id] || EMPTY_ENTRY}
        hidden={isRowHidden(item)}
        draft={drafts[item.id]}
        onUpdate={updateEntry}
        onDraft={setDraft}
        onDraftDone={clearDraft}
      />
    )

  const checklist = (
    <fieldset
      className="report-checklist"
      id="report-checklist"
      ref={checklistRef}
      aria-describedby={isError ? 'checklist-hint feedback-status' : 'checklist-hint'}
      aria-invalid={isError ? 'true' : undefined}
    >
      <legend id="checklist-title">{first ? 'Pick what you find hard' : 'Copy the faults from your report'}</legend>
      <p className="report-checklist__hint" id="checklist-hint">
        {first
          ? 'Leave anything you’re happy with on “Fine”. The smaller text is how each skill is written on the test report.'
          : 'For each item marked on your report, enter the number of riding faults and tick S (serious) or D (dangerous) if marked.'}
      </p>
      {first ? null : (
        <>
          <div className="report-checklist__head">
            <span className="report-checklist__head-item">
              <span aria-hidden="true">Item</span>
              <button
                type="button"
                className="severity-help"
                id="severity-help"
                aria-expanded={severityOpen}
                aria-controls="severity-key"
                onClick={() => setSeverityOpen((open) => !open)}
              >
                What do S and D mean?
              </button>
            </span>
            <span aria-hidden="true">Riding faults</span>
            <span aria-hidden="true">
              <span className="head-full">Serious</span>
              <span className="head-short">S</span>
            </span>
            <span aria-hidden="true">
              <span className="head-full">Dangerous</span>
              <span className="head-short">D</span>
            </span>
          </div>
          <p className="severity-key" id="severity-key" hidden={!severityOpen}>
            <strong>S</strong> = serious fault, <strong>D</strong> = dangerous fault. Either one means the test was
            failed.
          </p>
        </>
      )}
      <div id="checklist-rows" ref={rowsRef}>
        {segments.map((segment, index) =>
          segment.group ? (
            <div
              key={`${segment.group}-${index}`}
              className="report-group"
              role="group"
              aria-label={segment.group}
              // Hide a group heading when every row in it is hidden.
              hidden={segment.items.every(isRowHidden)}
            >
              <p className="report-group__title" aria-hidden="true">
                {segment.group}
              </p>
              {segment.items.map(renderRow)}
            </div>
          ) : (
            <Fragment key={`ungrouped-${index}`}>{segment.items.map(renderRow)}</Fragment>
          )
        )}
      </div>
      <button
        type="button"
        className="button button--quiet report-checklist__toggle"
        id="toggle-all"
        ref={toggleAllRef}
        aria-controls="checklist-rows"
        aria-expanded={state.showAll}
        hidden={!state.showAll && hiddenCount === 0}
        onClick={toggleShowAll}
      >
        {first
          ? state.showAll
            ? 'Show the most common areas only'
            : `Show all areas (${hiddenCount} more)`
          : state.showAll
            ? 'Show common items only'
            : `Show all items (${hiddenCount} more)`}
      </button>
    </fieldset>
  )

  const planRule = plan ? passRules[plan.module] : null
  const planModuleName = plan ? moduleNames[plan.module] : ''
  const planFirst = plan?.path === 'first'
  const gap = plan && !planFirst ? passGap(plan.sum, planRule.maxRiding) : ''
  const doneSet = new Set(state.done)
  const collapsed = Boolean(plan) && !formOpen
  const editLabel = first ? 'Change my answers' : 'Edit my faults'

  if (stepId || quiz === 'final') {
    const finalPage = quiz === 'final'
    const index = plan && stepId ? plan.items.findIndex(({ item }) => item.id === stepId) : -1
    const step = plan?.items[index]
    const stepPath = finalPage ? passPlanFinalQuizUrl : quiz ? passPlanQuizUrl(stepId) : passPlanStepUrl(stepId)
    const found = finalPage ? Boolean(plan?.items.length) : Boolean(step)
    return (
      <main className="feedback-page plan-step" id="main" tabIndex={-1} aria-labelledby={ready ? 'step-title' : undefined}>
        <div className="plan-step__inner">
          {!ready || account === 'checking' ? (
            <p className="plan-step__loading" id="step-title" role="status">
              Opening your plan…
            </p>
          ) : !found ? (
            <StepMissing hasPlan={Boolean(plan)} signedIn={account === 'in'} next={stepPath} />
          ) : account !== 'in' ? (
            <PlanGate plan={plan} checking={false} headingRef={resultsHeadingRef} next={stepPath} />
          ) : finalPage ? (
            <FinalQuizPage plan={plan} done={doneSet} result={state.quiz[FINAL_QUIZ]} onResult={recordQuiz} />
          ) : quiz ? (
            <AreaQuizPage plan={plan} index={index} done={doneSet} result={state.quiz[stepId]} onResult={recordQuiz} />
          ) : (
            <>
              <PlanStep
                plan={plan}
                index={index}
                done={doneSet}
                watch={state.watch}
                onProgress={setWatch}
                quizResult={state.quiz[step.item.id]}
                badges={<ItemBadges first={planFirst} level={step.level} entry={step.entry} />}
                guidance={<SourceLinks item={step.item} onOpen={setOpenSource} done={doneSet} />}
                footnote={refsFor(step.item).length ? <GuidanceAttribution /> : null}
              />
              {sync === 'error' ? (
                <p className="plan-progress__sync plan-progress__sync--error" role="status">
                  {SYNC_TEXT.error}
                </p>
              ) : null}
              <SourceDialog target={openSource} onClose={closeSource} />
            </>
          )}
        </div>
      </main>
    )
  }

  const betaNote = (
    <>
      This tool is in beta, so it may change as we improve it.
      {PARTNER_EMAIL ? (
        <>
          {' '}
          Spotted something wrong?{' '}
          <TextLink href={`mailto:${PARTNER_EMAIL}?subject=${encodeURIComponent('Pass Plan (beta)')}`}>
            Let us know
          </TextLink>
          .
        </>
      ) : null}
    </>
  )
  // Back at a plan they can see: their plan is the page, so the pitch for the tool steps aside.
  const returning = collapsed && account === 'in'

  return (
    <main className="feedback-page" id="main" tabIndex={-1}>
      {returning ? (
        <section className="feedback-hero feedback-hero--compact" aria-labelledby="feedback-title">
          <h1 id="feedback-title">Pass Plan</h1>
        </section>
      ) : (
        <section className="feedback-hero" aria-labelledby="feedback-title">
          <p className="feedback-hero__tag">
            <span className="badge badge--small badge--beta">Beta</span>
          </p>
          <h1 id="feedback-title">Get a practice plan for your bike test</h1>
          <p className="feedback-hero__lede">{LEDES[state.path ?? 'none']}</p>
          <p className="feedback-beta-note">{betaNote}</p>
        </section>
      )}

      <section className="feedback-panel" aria-label="Pass Plan practice planner">
        {/* Saved state can't be read on the server. Holding the space (not rendering the form first and
            collapsing it) keeps a returning rider from seeing the page jump. */}
        {!ready ? <div className="path-pending" aria-hidden="true" /> : null}

        {ready && (picking || !state.path) ? (
          <PathStart current={picking ? state.path : null} cardsRef={cardsRef} onChoose={choosePath} notice={startNotice} />
        ) : null}

        {ready && collapsed ? (
          <div className="path-bar">
            <p className="path-bar__text">
              {moduleNames[state.module]}: {first ? 'first test' : 'retest'}
            </p>
            <button type="button" className="button button--quiet" id="open-form" onClick={editPlan}>
              {editLabel}
            </button>
          </div>
        ) : null}

        {ready && state.path && !picking && !collapsed ? (
          <div className="path-bar">
            <p className="path-bar__text" id="path-bar-text" tabIndex={-1} ref={pathBarRef}>
              {PATH_BAR_TEXT[state.path]}
            </p>
            <button type="button" className="button button--quiet" onClick={showPathCards}>
              Change<span className="visually-hidden"> where you’re up to</span>
            </button>
          </div>
        ) : null}

        {ready && state.path && !collapsed ? (
        <form id="report-form" noValidate onSubmit={submit}>
          <fieldset className="choices module-choice">
            <legend className="choices__legend">{first ? 'Which test are you getting ready for?' : 'Which test did you take?'}</legend>
            {['mod1', 'mod2'].map((module) => (
              <label className="choice" key={module}>
                <input
                  type="radio"
                  name="module"
                  value={module}
                  checked={state.module === module}
                  onChange={() => changeModule(module)}
                />{' '}
                {moduleNames[module]}
              </label>
            ))}
          </fieldset>

          {checklist}

          <div className="field custom-notes">
          <label className="field__label" htmlFor="custom-notes">
            {first ? (
              <>
                Anything else you’re worried about? <span>(optional)</span>
              </>
            ) : (
              <>
                Examiner’s fault descriptions or other notes <span>(optional; on the back of your report)</span>
              </>
            )}
          </label>
          <textarea
            id="custom-notes"
            className="input"
            maxLength={500}
            rows={3}
            placeholder={first ? 'For example: “Nervous at big roundabouts”' : 'For example: “Hesitant at roundabouts”'}
            value={notes}
            onChange={(event) => changeNotes(event.target.value)}
          ></textarea>
          </div>

          <p
            className={`status status--reserve feedback-status${isError ? ' status--error' : ''}`}
            id="feedback-status"
            role="status"
            aria-live="polite"
          >
            {status.message}
          </p>
          <div className="feedback-actions">
            <button className="button button--primary" type="submit">
              Build my pass plan
            </button>
            <button className="button button--quiet" type="button" id="clear-plan" onClick={clearSaved}>
              Clear saved plan
            </button>
          </div>
        </form>
        ) : null}

        <section
          id="skill-results"
          className={`skill-results${resultsStale ? ' skill-results--stale' : ''}`}
          aria-labelledby="results-title"
          hidden={!plan}
        >
          {plan && account !== 'in' ? (
            <PlanGate plan={plan} checking={account === 'checking'} headingRef={resultsHeadingRef} />
          ) : plan ? (
            <>
              <h2 id="results-title" tabIndex={-1} ref={resultsHeadingRef}>
                Your {planModuleName} pass plan
              </h2>
              <PlanProgress progress={planProgress(plan, doneSet)} sync={sync} />
              {plan.items.length ? <CarryOn plan={plan} done={doneSet} /> : null}
              {planFirst ? (
                <>
                  <p className="skill-results__totals">
                    {struggleSummary(plan.items).map(([text, bold], i) =>
                      bold ? <strong key={i}>{text}</strong> : <Fragment key={i}>{text}</Fragment>
                    )}
                  </p>
                  <p className="skill-results__intro">
                    {plan.items.some(({ level }) => level === 'struggling')
                      ? 'The areas you’re struggling with come first. '
                      : ''}
                    On the day, a {planModuleName} pass allows up to {planRule.maxRiding} riding faults and no serious
                    or dangerous faults.
                  </p>
                </>
              ) : (
                <>
                  <p className="skill-results__totals">
                    You recorded <strong>{plural(plan.sum.riding, 'riding fault')}</strong>,{' '}
                    <strong>{plural(plan.sum.serious, 'serious fault')}</strong> and{' '}
                    <strong>{plural(plan.sum.dangerous, 'dangerous fault')}</strong>.
                  </p>
                  <p className="skill-results__intro">
                    {gap ? `Between you and a pass: ${gap}. ` : ''}
                    {planModuleName}: a pass allows up to {planRule.maxRiding} riding faults and no serious or
                    dangerous faults.
                    {plan.items.length
                      ? ' Your areas are in order: serious and dangerous faults first, then the most riding faults.'
                      : ''}
                  </p>
                </>
              )}
              {plan.items.length ? (
                <>
                  <h3 className="plan-list__title">Your areas</h3>
                  <AreaIndex plan={plan} done={doneSet} />
                </>
              ) : null}
              {/* The members area's "Watch now" and "Read now" open these here (#watch-…, #read-…). */}
              <SourceDialog target={openSource} onClose={closeSource} />
              <PlanVideoDialog
                video={playing}
                progress={playing ? state.watch[playing.key] : undefined}
                onProgress={setWatch}
                onClose={closeVideo}
              />
              <p className="plan-channel">
                More practice videos on the{' '}
                <TextLink href={CHANNEL_URL} external>
                  Drive Equals Balance YouTube channel
                </TextLink>
                .
              </p>
              {plan.note ? (
                <div className="plan-notes">
                  <h3>Your notes</h3>
                  <p>{plan.note}</p>
                  <p className="plan-notes__hint">Ask your instructor to turn these into specific drills.</p>
                </div>
              ) : null}
            </>
          ) : null}
        </section>
        <p className="feedback-disclaimer">
          {state.path === 'retest'
            ? 'Use this as a practice aid and check the faults against your report. It doesn’t replace advice from your instructor or the DVSA.'
            : 'Use this as a practice aid alongside lessons with your instructor. It doesn’t replace their advice or the DVSA’s.'}{' '}
          {account === 'in'
            ? 'Your plan is saved to your account and in this browser.'
            : 'Your answers are saved in this browser until you sign in; then your plan is saved to your account.'}
          {returning ? <> {betaNote}</> : null}
        </p>
      </section>
    </main>
  )
}
