'use client'

import { Fragment, useEffect, useRef, useState } from 'react'
import { PARTNER_EMAIL } from '@/lib/site-constants'
import { iconHref, testPlanUrl } from '@/lib/site-urls'
import {
  CHANNEL_URL,
  fullLabel,
  marksFor,
  moduleNames,
  passRules,
  reportItems,
  videoFor,
} from '@/lib/test-feedback-data'
import TextLink from '@/components/TextLink'

const STORAGE_KEY = 'deb.testFeedback.v1'
const MAX_PHOTO_BYTES = 12 * 1024 * 1024
const MAX_RIDING = 20
const UPLOAD_TITLE = 'Add a photo of your report'

/* ——— State ——— */

/** @typedef {{ riding: number, serious: boolean, dangerous: boolean }} Entry */
/** @typedef {{ module: 'mod1' | 'mod2', entries: { mod1: Record<string, Entry>, mod2: Record<string, Entry> }, notes: string, showAll: boolean }} State */

/** @returns {State} */
function emptyState() {
  return { module: 'mod1', entries: { mod1: {}, mod2: {} }, notes: '', showAll: false }
}

const isMarked = (entry) => Boolean(entry && (entry.riding > 0 || entry.serious || entry.dangerous))

/** Clamp values and drop any mark the report doesn't have for this item (e.g. Eyesight is S only). @returns {Entry} */
function normaliseEntry(entry, item) {
  const marks = marksFor(item)
  const riding = marks.includes('riding')
    ? Math.max(0, Math.min(MAX_RIDING, Math.floor(Number(entry?.riding) || 0)))
    : 0
  return {
    riding,
    serious: marks.includes('serious') && Boolean(entry?.serious),
    dangerous: marks.includes('dangerous') && Boolean(entry?.dangerous),
  }
}

/** @returns {State} */
function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null')
    if (!saved || typeof saved !== 'object') return emptyState()
    const state = emptyState()
    if (saved.module === 'mod1' || saved.module === 'mod2') state.module = saved.module
    for (const mod of ['mod1', 'mod2']) {
      const itemsById = new Map(reportItems[mod].map((item) => [item.id, item]))
      for (const [id, entry] of Object.entries(saved.entries?.[mod] || {})) {
        const item = itemsById.get(id)
        if (!item) continue
        const next = normaliseEntry(entry, item)
        if (isMarked(next)) state.entries[mod][id] = next
      }
    }
    if (typeof saved.notes === 'string') state.notes = saved.notes.slice(0, 500)
    state.showAll = Boolean(saved.showAll)
    return state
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
    reportItems[state.module].filter((item) => isMarked(state.entries[state.module][item.id])).map((item) => item.id)
  )
}

/* ——— Helpers ——— */

const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

function scrollToEl(el, block = 'start') {
  el.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block })
}

const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

const severityRank = (entry) => (entry.dangerous ? 2 : entry.serious ? 1 : 0)

function markedItems(state) {
  const entries = state.entries[state.module]
  return reportItems[state.module]
    .map((item, index) => ({ item, index, entry: entries[item.id] }))
    .filter(({ entry }) => isMarked(entry))
    .sort(
      (a, b) =>
        severityRank(b.entry) - severityRank(a.entry) || b.entry.riding - a.entry.riding || a.index - b.index
    )
}

function totals(items) {
  return items.reduce(
    (sum, { entry }) => ({
      riding: sum.riding + entry.riding,
      serious: sum.serious + (entry.serious ? 1 : 0),
      dangerous: sum.dangerous + (entry.dangerous ? 1 : 0),
    }),
    { riding: 0, serious: 0, dangerous: 0 }
  )
}

function planAsText(state) {
  const items = markedItems(state)
  const sum = totals(items)
  const lines = [
    `My ${moduleNames[state.module]} practice plan`,
    `${plural(sum.riding, 'riding fault')}, ${plural(sum.serious, 'serious fault')}, ${plural(sum.dangerous, 'dangerous fault')}`,
    '',
  ]
  items.forEach(({ item, entry }, i) => {
    const tags = [
      entry.dangerous && 'Dangerous',
      entry.serious && 'Serious',
      entry.riding && plural(entry.riding, 'riding fault'),
    ].filter(Boolean)
    lines.push(`${i + 1}. ${fullLabel(item)} (${tags.join(', ')})`)
    lines.push(`   Looking for: ${item.lookingFor}`)
    item.drills.forEach((drill) => lines.push(`   - ${drill}`))
    const video = videoFor(item, state.module)
    lines.push(`   Video: ${video.title} ${video.url}`)
    lines.push('')
  })
  if (state.notes.trim()) lines.push('My notes:', state.notes.trim(), '')
  lines.push(`Made with ${window.location.origin}${testPlanUrl}`)
  return lines.join('\n')
}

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

function FaultBadges({ entry }) {
  return (
    <>
      {entry.dangerous ? <span className="badge badge--danger">Dangerous</span> : null}
      {entry.serious ? <span className="badge badge--serious">Serious</span> : null}
      {entry.riding > 0 ? <span className="badge">{plural(entry.riding, 'riding fault')}</span> : null}
    </>
  )
}

function VideoLink({ item, module }) {
  const video = videoFor(item, module)
  const lead = video.specific ? 'Watch' : `More ${moduleNames[module]} advice`
  return (
    <a className="plan-item__video" href={video.url} target="_blank" rel="noopener">
      <svg className="plan-item__video-icon" aria-hidden="true">
        <use href={iconHref('youtube-icon')}></use>
      </svg>
      <span>
        {lead}: {video.title}
        <span className="visually-hidden"> (YouTube, opens in a new tab)</span>
      </span>
    </a>
  )
}

/* ——— Planner ——— */

const EMPTY_ENTRY = { riding: 0, serious: false, dangerous: false }

/** The /test-plan/ "Test feedback" tool. State lives in this browser's localStorage only. */
export default function TestPlanner() {
  const [state, setState] = useState(emptyState)
  const [revealed, setRevealed] = useState(() => new Set())
  const [drafts, setDrafts] = useState({})
  const [status, setStatusState] = useState({ message: '', kind: 'info' })
  const [severityOpen, setSeverityOpen] = useState(false)
  const [photo, setPhoto] = useState(null) // { url, name, failed }
  const [plan, setPlan] = useState(null) // snapshot taken on submit
  const [resultsStale, setResultsStale] = useState(false)
  const [focusRequest, setFocusRequest] = useState(null)

  const checklistRef = useRef(null)
  const rowsRef = useRef(null)
  const toggleAllRef = useRef(null)
  const imageInputRef = useRef(null)
  const resultsHeadingRef = useRef(null)
  const photoUrlRef = useRef('')

  const entries = state.entries[state.module]
  const isError = status.kind === 'error' && Boolean(status.message)

  // Saved state can only be read in the browser, after the server-rendered empty checklist.
  useEffect(() => {
    const saved = loadState()
    setState(saved)
    setRevealed(revealedIds(saved))
  }, [])

  useEffect(() => () => photoUrlRef.current && URL.revokeObjectURL(photoUrlRef.current), [])

  // Focus and scroll after the DOM reflects the change that asked for it.
  useEffect(() => {
    if (!focusRequest) return
    setFocusRequest(null)
    if (focusRequest === 'results') {
      const heading = resultsHeadingRef.current
      if (!heading) return
      scrollToEl(heading)
      heading.focus({ preventScroll: true })
    } else if (focusRequest === 'first-row') {
      const first = rowsRef.current?.querySelector('.report-row:not([hidden]) input')
      first?.focus({ preventScroll: true })
      if (first) scrollToEl(first, 'center')
    } else if (focusRequest === 'toggle-all') {
      toggleAllRef.current?.focus()
    }
  }, [focusRequest])

  /** @param {string} message @param {'info' | 'error'} [kind] */
  const setStatus = (message, kind = 'info') => setStatusState({ message, kind })

  function commit(next) {
    setState(next)
    saveState(next)
  }

  function hideResults() {
    setPlan(null)
    setResultsStale(false)
  }

  /** After an edit: clear a validation error, and flag an existing plan as out of date. */
  function afterEdit() {
    if (isError) setStatus('')
    if (plan && !resultsStale) {
      setResultsStale(true)
      setStatus('You’ve changed your entries. Select “Build my practice plan” to update the plan below.')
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

  function changeModule(module) {
    const next = { ...state, module }
    commit(next)
    setRevealed(revealedIds(next))
    setDrafts({})
    hideResults()
    setStatus(`Showing the ${moduleNames[module]} report items. Your entries for each module are kept separately.`)
  }

  function toggleShowAll() {
    const next = { ...state, showAll: !state.showAll }
    commit(next)
    setRevealed(revealedIds(next))
    setFocusRequest('toggle-all')
  }

  function changeNotes(notes) {
    commit({ ...state, notes })
    afterEdit()
  }

  /* ——— Photo (reference only, never uploaded or saved) ——— */

  function clearPhoto() {
    if (photoUrlRef.current) URL.revokeObjectURL(photoUrlRef.current)
    photoUrlRef.current = ''
    if (imageInputRef.current) imageInputRef.current.value = ''
    setPhoto(null)
  }

  function choosePhoto(event) {
    const file = event.target.files?.[0]
    if (!file) return
    if (file.size > MAX_PHOTO_BYTES) {
      clearPhoto()
      setStatus('That photo is larger than 12 MB. Try a smaller one, or carry on without it.', 'info')
      return
    }
    if (photoUrlRef.current) URL.revokeObjectURL(photoUrlRef.current)
    photoUrlRef.current = URL.createObjectURL(file)
    setPhoto({ url: photoUrlRef.current, name: file.name, failed: false })
    setStatus('')
  }

  /* ——— Results ——— */

  function submit(event) {
    event.preventDefault()
    const marked = Object.values(entries).some(isMarked)
    if (!marked && !state.notes.trim()) {
      hideResults()
      setStatus('Enter at least one fault from your report, or add a note.', 'error')
      setFocusRequest('first-row')
      return
    }
    const items = markedItems(state)
    const note = state.notes.trim()
    setPlan({ module: state.module, items, sum: totals(items), note })
    setResultsStale(false)
    setStatus(`Practice plan ready: ${plural(items.length + (note ? 1 : 0), 'area')}.`)
    setFocusRequest('results')
  }

  async function copyPlan() {
    try {
      await navigator.clipboard.writeText(planAsText(state))
      setStatus('Plan copied. Paste it into a message to your instructor.')
    } catch {
      setStatus('Couldn’t copy automatically. Use “Print or save as PDF” instead.', 'error')
    }
  }

  function editPlan() {
    const checklist = checklistRef.current
    scrollToEl(checklist)
    checklist.querySelector('input, button')?.focus({ preventScroll: true })
  }

  function clearSaved() {
    if (!window.confirm('Clear all saved faults and notes for both modules?')) return
    const next = { ...emptyState(), module: state.module }
    setState(next)
    try {
      localStorage.removeItem(STORAGE_KEY)
    } catch {
      /* ignore */
    }
    setRevealed(revealedIds(next))
    setDrafts({})
    clearPhoto()
    hideResults()
    setStatus('Saved plan cleared.')
  }

  /* ——— Checklist layout ——— */

  const isRowHidden = (item) => !state.showAll && !item.common && !revealed.has(item.id)
  const hiddenCount = reportItems[state.module].filter(isRowHidden).length
  const segments = groupItems(reportItems[state.module])

  const renderRow = (item) => (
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

  const planRule = plan ? passRules[plan.module] : null
  const planModuleName = plan ? moduleNames[plan.module] : ''

  return (
    <main className="feedback-page" id="main" tabIndex={-1}>
      <section className="feedback-hero" aria-labelledby="feedback-title">
        <p className="feedback-eyebrow">
          Your next step <span className="badge badge--small badge--beta">Beta</span>
        </p>
        <h1 id="feedback-title">Turn your test result into a practice plan</h1>
        <p className="feedback-hero__lede">
          Copy the faults from your Module 1 or Module 2 report and get a practice plan that tackles the serious ones
          first.
        </p>
        <p className="feedback-beta-note">
          This tool is in beta, so it may change as we improve it.
          {PARTNER_EMAIL ? (
            <>
              {' '}
              Spotted something wrong?{' '}
              <TextLink href={`mailto:${PARTNER_EMAIL}?subject=${encodeURIComponent('Test feedback tool (beta)')}`}>
                Let us know
              </TextLink>
              .
            </>
          ) : null}
        </p>
      </section>

      <section className="feedback-panel" aria-label="Test report practice planner">
        <form id="report-form" noValidate onSubmit={submit}>
          <fieldset className="choices module-choice">
            <legend className="choices__legend">Which test did you take?</legend>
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

          <div className="feedback-layout">
            <aside className="feedback-photo" aria-labelledby="photo-title">
              <h2 id="photo-title" className="feedback-photo__title">
                Your report <span>(optional)</span>
              </h2>
              <label className="upload-box" htmlFor="report-image">
                <span className="upload-box__icon" aria-hidden="true">
                  ＋
                </span>
                <strong id="upload-title">{photo ? photo.name : UPLOAD_TITLE}</strong>
                <span className="upload-box__hint">Keep it beside you while you fill in the list · up to 12 MB</span>
                <input
                  id="report-image"
                  ref={imageInputRef}
                  type="file"
                  accept="image/*"
                  aria-describedby="upload-note"
                  onChange={choosePhoto}
                />
              </label>
              <div id="image-preview" className="image-preview" hidden={!photo}>
                <a
                  id="preview-link"
                  href={photo?.url || '#'}
                  target="_blank"
                  rel="noopener"
                  className="image-preview__link"
                  hidden={Boolean(photo?.failed)}
                >
                  <img
                    id="preview-image"
                    src={photo?.url || undefined}
                    alt="Your test report photo. Opens full size in a new tab."
                    onError={() => photo && setPhoto({ ...photo, failed: true })}
                  />
                </a>
                <p id="preview-fallback" className="image-preview__fallback" hidden={!photo?.failed}>
                  Preview not available for this file type. Keep your paper report handy instead.
                </p>
                <button
                  type="button"
                  className="button button--quiet"
                  id="remove-image"
                  onClick={() => {
                    clearPhoto()
                    imageInputRef.current?.focus()
                  }}
                >
                  Remove photo
                </button>
              </div>
              <p className="upload-note" id="upload-note">
                Your photo never leaves this device and isn’t saved.
              </p>
            </aside>

            <fieldset
              className="report-checklist"
              id="report-checklist"
              ref={checklistRef}
              aria-describedby={isError ? 'checklist-hint feedback-status' : 'checklist-hint'}
              aria-invalid={isError ? 'true' : undefined}
            >
              <legend id="checklist-title">Copy the faults from your report</legend>
              <p className="report-checklist__hint" id="checklist-hint">
                For each item marked on your report, enter the number of riding faults and tick S (serious) or D
                (dangerous) if marked.
              </p>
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
                <strong>S</strong> = serious fault, <strong>D</strong> = dangerous fault. Either one means the test
                was failed.
              </p>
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
                {state.showAll ? 'Show common items only' : `Show all items (${hiddenCount} more)`}
              </button>
            </fieldset>
          </div>

          <div className="field custom-notes">
          <label className="field__label" htmlFor="custom-notes">
            Examiner’s fault descriptions or other notes <span>(optional; on the back of your report)</span>
          </label>
          <textarea
            id="custom-notes"
            className="input"
            maxLength={500}
            rows={3}
            placeholder="For example: “Hesitant at roundabouts”"
            value={state.notes}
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
              Build my practice plan
            </button>
            <button className="button button--quiet" type="button" id="clear-plan" onClick={clearSaved}>
              Clear saved plan
            </button>
          </div>
        </form>

        <section
          id="skill-results"
          className={`skill-results${resultsStale ? ' skill-results--stale' : ''}`}
          aria-labelledby="results-title"
          hidden={!plan}
        >
          {plan ? (
            <>
              <h2 id="results-title" tabIndex={-1} ref={resultsHeadingRef}>
                Your {planModuleName} practice plan
              </h2>
              <p className="skill-results__totals">
                You recorded <strong>{plural(plan.sum.riding, 'riding fault')}</strong>,{' '}
                <strong>{plural(plan.sum.serious, 'serious fault')}</strong> and{' '}
                <strong>{plural(plan.sum.dangerous, 'dangerous fault')}</strong>.
              </p>
              <p className="skill-results__intro">
                {plan.items.length
                  ? 'Serious and dangerous faults come first, then the items with the most riding faults. '
                  : ''}
                {planModuleName}: a pass allows up to {planRule.maxRiding} riding faults and no serious or dangerous
                faults.
              </p>
              {plan.items.length ? (
                <ol className="plan-list">
                  {plan.items.map(({ item, entry }) => (
                    <li className="plan-item" key={item.id}>
                      <div className="plan-item__head">
                        <h3>{fullLabel(item)}</h3>
                        <div className="plan-item__badges">
                          <FaultBadges entry={entry} />
                        </div>
                      </div>
                      <p className="plan-item__looking">
                        <strong>What the examiner is looking for:</strong> {item.lookingFor}
                      </p>
                      <div className="plan-item__drills">
                        <strong>How to practise</strong>
                        <ul>
                          {item.drills.map((drill) => (
                            <li key={drill}>{drill}</li>
                          ))}
                        </ul>
                      </div>
                      <VideoLink item={item} module={plan.module} />
                    </li>
                  ))}
                </ol>
              ) : null}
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
              <div className="results-actions">
                <button
                  type="button"
                  className="button button--primary"
                  id="print-plan"
                  onClick={() => window.print()}
                >
                  Print or save as PDF
                </button>
                <button type="button" className="button button--secondary" id="copy-plan" onClick={copyPlan}>
                  Copy as text
                </button>
                <button type="button" className="button button--quiet" id="edit-plan" onClick={editPlan}>
                  Edit my faults
                </button>
              </div>
            </>
          ) : null}
        </section>
        <p className="feedback-disclaimer">
          Use this as a practice aid and check the faults against your report. It doesn’t replace advice from your
          instructor or the DVSA. Your entries are saved in this browser only.
        </p>
      </section>
    </main>
  )
}
