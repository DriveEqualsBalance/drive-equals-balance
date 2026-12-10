import './style.css'
import heroImg from './assets/logo.png'
import { initSiteNav } from './init-site-nav.js'
import { getSiteNavHtml } from './site-nav-html.js'
import { getSiteFooterHtml } from './site-footer-html.js'
import { PARTNER_EMAIL } from './site-constants.js'
import { reportItems, passRules, moduleNames, fullLabel, marksFor, videoFor, CHANNEL_URL } from './test-feedback-data.js'

const assetBase = import.meta.env.BASE_URL
const homeUrl = assetBase.endsWith('/') ? assetBase : `${assetBase}/`
const r1SeriesPageUrl = `${assetBase}r1-series.html`
const testPlanUrl = `${assetBase}test-plan/`

const STORAGE_KEY = 'deb.testFeedback.v1'
const MAX_PHOTO_BYTES = 12 * 1024 * 1024
const MAX_RIDING = 20

/* ——— State ——— */

/** @typedef {{ riding: number, serious: boolean, dangerous: boolean }} Entry */
/** @typedef {{ module: 'mod1' | 'mod2', entries: { mod1: Record<string, Entry>, mod2: Record<string, Entry> }, notes: string, showAll: boolean }} State */

/** @returns {State} */
function emptyState() {
  return { module: 'mod1', entries: { mod1: {}, mod2: {} }, notes: '', showAll: false }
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

/** Clamp values and drop any mark the report doesn't have for this item (e.g. Eyesight is S only). @returns {Entry} */
function normaliseEntry(entry, item) {
  const marks = marksFor(item)
  const riding = marks.includes('riding') ? Math.max(0, Math.min(MAX_RIDING, Math.floor(Number(entry?.riding) || 0))) : 0
  return {
    riding,
    serious: marks.includes('serious') && Boolean(entry?.serious),
    dangerous: marks.includes('dangerous') && Boolean(entry?.dangerous),
  }
}

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  } catch {
    /* Private mode or storage full: the tool still works, it just won't remember. */
  }
  syncClearButton()
}

/** "Clear saved plan" only shows when there's something saved to clear. */
function syncClearButton() {
  const button = document.querySelector('#clear-plan')
  if (button) button.hidden = !hasSavedPlan()
}

const isMarked = (entry) => Boolean(entry && (entry.riding > 0 || entry.serious || entry.dangerous))

/** True when there's anything worth clearing: a marked fault in either module, or notes. */
const hasSavedPlan = () =>
  Object.values(state.entries).some((entries) => Object.values(entries).some(isMarked)) || Boolean(state.notes.trim())

const state = loadState()

/* ——— Helpers ——— */

const escapeHtml = (text) =>
  String(text).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char])

const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

function scrollToEl(el, block = 'start') {
  el.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block })
}

const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

/* ——— Markup ——— */

document.querySelector('#app').innerHTML = `
${getSiteNavHtml({ heroImg, homeUrl, r1SeriesPageUrl, currentPage: 'test-plan' })}
<main class="feedback-page" id="main" tabindex="-1">
  <section class="feedback-hero" aria-labelledby="feedback-title">
    <p class="feedback-eyebrow">Your next step <span class="beta-tag">Beta</span></p>
    <h1 id="feedback-title">Turn your test result into a practice plan</h1>
    <p class="feedback-hero__lede">Copy the faults from your Module 1 or Module 2 report and get a practice plan that tackles the serious ones first.</p>
    <p class="feedback-beta-note">This tool is in beta, so it may change as we improve it.${PARTNER_EMAIL ? ` Spotted something wrong? <a href="mailto:${PARTNER_EMAIL}?subject=${encodeURIComponent('Test feedback tool (beta)')}">Let us know</a>.` : ''}</p>
  </section>

  <section class="feedback-panel" aria-label="Test report practice planner">
    <form id="report-form" novalidate>
      <fieldset class="module-choice">
        <legend>Which test did you take?</legend>
        <label><input type="radio" name="module" value="mod1"> Module 1</label>
        <label><input type="radio" name="module" value="mod2"> Module 2</label>
      </fieldset>

      <div class="feedback-layout">
        <aside class="feedback-photo" aria-labelledby="photo-title">
          <h2 id="photo-title" class="feedback-photo__title">Your report <span>(optional)</span></h2>
          <label class="upload-box" for="report-image">
            <span class="upload-box__icon" aria-hidden="true">＋</span>
            <strong id="upload-title">Add a photo of your report</strong>
            <span class="upload-box__hint">Keep it beside you while you fill in the list · up to 12 MB</span>
            <input id="report-image" type="file" accept="image/*" aria-describedby="upload-note">
          </label>
          <div id="image-preview" class="image-preview" hidden>
            <a id="preview-link" href="#" target="_blank" rel="noopener" class="image-preview__link">
              <img id="preview-image" alt="Your test report photo. Opens full size in a new tab.">
            </a>
            <p id="preview-fallback" class="image-preview__fallback" hidden>Preview not available for this file type. Keep your paper report handy instead.</p>
            <button type="button" class="text-button" id="remove-image">Remove photo</button>
          </div>
          <p class="upload-note" id="upload-note">Your photo never leaves this device and isn’t saved.</p>
        </aside>

        <fieldset class="report-checklist" id="report-checklist" aria-describedby="checklist-hint">
          <legend id="checklist-title">Copy the faults from your report</legend>
          <p class="report-checklist__hint" id="checklist-hint">For each item marked on your report, enter the number of riding faults and tick S (serious) or D (dangerous) if marked.</p>
          <div class="report-checklist__head">
            <span class="report-checklist__head-item">
              <span aria-hidden="true">Item</span>
              <button type="button" class="text-button severity-help" id="severity-help" aria-expanded="false" aria-controls="severity-key">What do S and D mean?</button>
            </span>
            <span aria-hidden="true">Riding faults</span>
            <span aria-hidden="true"><span class="head-full">Serious</span><span class="head-short">S</span></span>
            <span aria-hidden="true"><span class="head-full">Dangerous</span><span class="head-short">D</span></span>
          </div>
          <p class="severity-key" id="severity-key" hidden><strong>S</strong> = serious fault, <strong>D</strong> = dangerous fault. Either one means the test was failed.</p>
          <div id="checklist-rows"></div>
          <button type="button" class="text-button report-checklist__toggle" id="toggle-all" aria-controls="checklist-rows"></button>
        </fieldset>
      </div>

      <label class="custom-notes-label" for="custom-notes">Examiner’s fault descriptions or other notes <span>(optional; on the back of your report)</span></label>
      <textarea id="custom-notes" class="custom-notes" maxlength="500" rows="3" placeholder="For example: “Hesitant at roundabouts”"></textarea>

      <p class="feedback-status" id="feedback-status" role="status" aria-live="polite"></p>
      <div class="feedback-actions">
        <button class="btn btn--primary feedback-submit" type="submit">Build my practice plan</button>
        <button class="text-button text-button--muted" type="button" id="clear-plan" hidden>Clear saved plan</button>
      </div>
    </form>

    <section id="skill-results" class="skill-results" aria-labelledby="results-title" hidden></section>
    <p class="feedback-disclaimer">Use this as a practice aid and check the faults against your report. It doesn’t replace advice from your instructor or the DVSA. Your entries are saved in this browser only.</p>
  </section>
</main>
${getSiteFooterHtml({ assetBase, homeUrl, currentPage: 'test-plan' })}
`

const form = document.querySelector('#report-form')
const checklist = document.querySelector('#report-checklist')
const rows = document.querySelector('#checklist-rows')
const toggleAll = document.querySelector('#toggle-all')
const notes = document.querySelector('#custom-notes')
const statusEl = document.querySelector('#feedback-status')
const results = document.querySelector('#skill-results')
const imageInput = document.querySelector('#report-image')
const preview = document.querySelector('#image-preview')
const previewLink = document.querySelector('#preview-link')
const previewImage = document.querySelector('#preview-image')
const previewFallback = document.querySelector('#preview-fallback')
const uploadTitle = document.querySelector('#upload-title')
let selectedImageUrl = ''

/* ——— Status ——— */

/** @param {string} message @param {'info' | 'error'} [kind] */
function setStatus(message, kind = 'info') {
  statusEl.textContent = message
  statusEl.classList.toggle('feedback-status--error', kind === 'error' && Boolean(message))
  if (kind === 'error' && message) {
    checklist.setAttribute('aria-invalid', 'true')
    checklist.setAttribute('aria-describedby', 'checklist-hint feedback-status')
  } else {
    checklist.removeAttribute('aria-invalid')
    checklist.setAttribute('aria-describedby', 'checklist-hint')
  }
}

/* ——— Checklist ——— */

const entriesFor = () => state.entries[state.module]

function rowHtml(item) {
  const entry = entriesFor()[item.id] || { riding: 0, serious: false, dangerous: false }
  const name = escapeHtml(fullLabel(item))
  const hidden = !state.showAll && !item.common && !isMarked(entry) ? ' hidden' : ''
  const marks = marksFor(item)
  const none = '<span class="report-row__none" aria-hidden="true">–</span>'
  const stepper = marks.includes('riding') ? `
      <span class="stepper">
        <button type="button" class="stepper__btn" data-step="-1" aria-label="Fewer riding faults for ${name}">−</button>
        <input type="number" class="stepper__input" min="0" max="${MAX_RIDING}" step="1" inputmode="numeric"
          value="${entry.riding}" data-field="riding" aria-label="Riding faults for ${name}">
        <button type="button" class="stepper__btn" data-step="1" aria-label="More riding faults for ${name}">+</button>
      </span>` : none
  const serious = marks.includes('serious') ? `
      <label class="report-row__flag report-row__flag--serious">
        <input type="checkbox" data-field="serious"${entry.serious ? ' checked' : ''} aria-label="Serious fault for ${name}">
        <span aria-hidden="true">S</span>
      </label>` : none
  const dangerous = marks.includes('dangerous') ? `
      <label class="report-row__flag report-row__flag--dangerous">
        <input type="checkbox" data-field="dangerous"${entry.dangerous ? ' checked' : ''} aria-label="Dangerous fault for ${name}">
        <span aria-hidden="true">D</span>
      </label>` : none
  return `
    <div class="report-row${isMarked(entry) ? ' report-row--marked' : ''}" data-item="${item.id}"${hidden}>
      <span class="report-row__label" id="label-${item.id}">${escapeHtml(item.label)}</span>${stepper}${serious}${dangerous}
    </div>`
}

function renderChecklist() {
  const items = reportItems[state.module]
  let html = ''
  let openGroup = null
  for (const item of items) {
    const group = item.group || null
    if (group !== openGroup) {
      if (openGroup) html += '</div>'
      if (group) html += `<div class="report-group" role="group" aria-label="${escapeHtml(group)}"><p class="report-group__title" aria-hidden="true">${escapeHtml(group)}</p>`
      openGroup = group
    }
    html += rowHtml(item)
  }
  if (openGroup) html += '</div>'
  rows.innerHTML = html
  syncGroupVisibility()
  const hiddenCount = rows.querySelectorAll('.report-row[hidden]').length
  toggleAll.hidden = !state.showAll && hiddenCount === 0
  toggleAll.textContent = state.showAll ? 'Show common items only' : `Show all items (${hiddenCount} more)`
  toggleAll.setAttribute('aria-expanded', String(state.showAll))
}

/** Hide a group heading when every row in it is hidden. */
function syncGroupVisibility() {
  rows.querySelectorAll('.report-group').forEach((group) => {
    group.hidden = !group.querySelector('.report-row:not([hidden])')
  })
}

function updateEntry(id, patch) {
  const current = entriesFor()[id] || { riding: 0, serious: false, dangerous: false }
  const item = reportItems[state.module].find((candidate) => candidate.id === id)
  const next = normaliseEntry({ ...current, ...patch }, item)
  if (isMarked(next)) entriesFor()[id] = next
  else delete entriesFor()[id]
  saveState()

  const row = rows.querySelector(`.report-row[data-item="${id}"]`)
  row?.classList.toggle('report-row--marked', isMarked(next))
  const input = row?.querySelector('[data-field="riding"]')
  if (input && document.activeElement !== input) input.value = String(next.riding)

  if (checklist.hasAttribute('aria-invalid')) setStatus('')
  markResultsStale()
}

let resultsStale = false
function markResultsStale() {
  if (results.hidden || resultsStale) return
  resultsStale = true
  results.classList.add('skill-results--stale')
  setStatus('You’ve changed your entries. Select “Build my practice plan” to update the plan below.')
}

rows.addEventListener('click', (event) => {
  const button = event.target.closest('[data-step]')
  if (!button) return
  const id = button.closest('.report-row').dataset.item
  const current = entriesFor()[id]?.riding || 0
  updateEntry(id, { riding: current + Number(button.dataset.step) })
  const input = button.closest('.report-row').querySelector('[data-field="riding"]')
  input.value = String(entriesFor()[id]?.riding || 0)
})

rows.addEventListener('input', (event) => {
  const field = event.target.dataset.field
  if (!field) return
  const id = event.target.closest('.report-row').dataset.item
  if (field === 'riding') updateEntry(id, { riding: event.target.value })
  else updateEntry(id, { [field]: event.target.checked })
})

rows.addEventListener('change', (event) => {
  // Normalise the typed value (e.g. "-3" or "4.5") once the user leaves the field.
  if (event.target.dataset.field !== 'riding') return
  const id = event.target.closest('.report-row').dataset.item
  event.target.value = String(entriesFor()[id]?.riding || 0)
})

const severityHelp = document.querySelector('#severity-help')
const severityKey = document.querySelector('#severity-key')
severityHelp.addEventListener('click', () => {
  severityKey.hidden = !severityKey.hidden
  severityHelp.setAttribute('aria-expanded', String(!severityKey.hidden))
})

toggleAll.addEventListener('click', () => {
  state.showAll = !state.showAll
  saveState()
  renderChecklist()
  toggleAll.focus()
})

/* ——— Module ——— */

form.elements.module.value = state.module
form.querySelectorAll('input[name="module"]').forEach((input) => {
  input.addEventListener('change', () => {
    state.module = /** @type {'mod1' | 'mod2'} */ (input.value)
    saveState()
    renderChecklist()
    hideResults()
    setStatus(`Showing the ${moduleNames[state.module]} report items. Your entries for each module are kept separately.`)
  })
})

/* ——— Notes ——— */

notes.value = state.notes
notes.addEventListener('input', () => {
  state.notes = notes.value
  saveState()
  if (checklist.hasAttribute('aria-invalid')) setStatus('')
  markResultsStale()
})

/* ——— Photo (reference only, never uploaded or saved) ——— */

function clearPhoto() {
  if (selectedImageUrl) URL.revokeObjectURL(selectedImageUrl)
  selectedImageUrl = ''
  imageInput.value = ''
  preview.hidden = true
  previewImage.removeAttribute('src')
  previewLink.hidden = false
  previewFallback.hidden = true
  uploadTitle.textContent = 'Add a photo of your report'
}

imageInput.addEventListener('change', () => {
  const file = imageInput.files?.[0]
  if (!file) return
  if (file.size > MAX_PHOTO_BYTES) {
    clearPhoto()
    setStatus('That photo is larger than 12 MB. Try a smaller one, or carry on without it.', 'info')
    return
  }
  if (selectedImageUrl) URL.revokeObjectURL(selectedImageUrl)
  selectedImageUrl = URL.createObjectURL(file)
  previewLink.href = selectedImageUrl
  previewLink.hidden = false
  previewFallback.hidden = true
  previewImage.src = selectedImageUrl
  preview.hidden = false
  uploadTitle.textContent = file.name
  setStatus('')
})

previewImage.addEventListener('error', () => {
  if (!selectedImageUrl) return
  previewLink.hidden = true
  previewFallback.hidden = false
})

document.querySelector('#remove-image').addEventListener('click', () => {
  clearPhoto()
  imageInput.focus()
})

/* ——— Results ——— */

const severityRank = (entry) => (entry.dangerous ? 2 : entry.serious ? 1 : 0)

function markedItems() {
  const entries = entriesFor()
  return reportItems[state.module]
    .map((item, index) => ({ item, index, entry: entries[item.id] }))
    .filter(({ entry }) => isMarked(entry))
    .sort((a, b) =>
      severityRank(b.entry) - severityRank(a.entry) ||
      b.entry.riding - a.entry.riding ||
      a.index - b.index)
}

function badgesHtml(entry) {
  const badges = []
  if (entry.dangerous) badges.push('<span class="fault-badge fault-badge--dangerous">Dangerous</span>')
  if (entry.serious) badges.push('<span class="fault-badge fault-badge--serious">Serious</span>')
  if (entry.riding > 0) badges.push(`<span class="fault-badge">${plural(entry.riding, 'riding fault')}</span>`)
  return badges.join('')
}

function videoLinkHtml(item) {
  const video = videoFor(item, state.module)
  const lead = video.specific ? 'Watch' : `More ${moduleNames[state.module]} advice`
  return `
      <a class="plan-item__video" href="${video.url}" target="_blank" rel="noopener">
        <svg class="plan-item__video-icon" aria-hidden="true"><use href="${assetBase}icons.svg#youtube-icon"></use></svg>
        <span>${lead}: ${escapeHtml(video.title)}<span class="visually-hidden"> (YouTube, opens in a new tab)</span></span>
      </a>`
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

function renderResults() {
  const items = markedItems()
  const sum = totals(items)
  const moduleName = moduleNames[state.module]
  const rule = passRules[state.module]
  const note = state.notes.trim()

  const list = items.map(({ item, entry }) => `
    <li class="plan-item">
      <div class="plan-item__head">
        <h3>${escapeHtml(fullLabel(item))}</h3>
        <div class="plan-item__badges">${badgesHtml(entry)}</div>
      </div>
      <p class="plan-item__looking"><strong>What the examiner is looking for:</strong> ${escapeHtml(item.lookingFor)}</p>
      <div class="plan-item__drills">
        <strong>How to practise</strong>
        <ul>${item.drills.map((drill) => `<li>${escapeHtml(drill)}</li>`).join('')}</ul>
      </div>
      ${videoLinkHtml(item)}
    </li>`)

  results.innerHTML = `
    <h2 id="results-title" tabindex="-1">Your ${moduleName} practice plan</h2>
    <p class="skill-results__totals">
      You recorded <strong>${plural(sum.riding, 'riding fault')}</strong>,
      <strong>${plural(sum.serious, 'serious fault')}</strong> and
      <strong>${plural(sum.dangerous, 'dangerous fault')}</strong>.
    </p>
    <p class="skill-results__intro">
      ${items.length ? 'Serious and dangerous faults come first, then the items with the most riding faults. ' : ''}
      ${moduleName}: a pass allows up to ${rule.maxRiding} riding faults and no serious or dangerous faults.
    </p>
    ${items.length ? `<ol class="plan-list">${list.join('')}</ol>` : ''}
    <p class="plan-channel">More practice videos on the <a href="${CHANNEL_URL}" target="_blank" rel="noopener">Drive Equals Balance YouTube channel<span class="visually-hidden"> (opens in a new tab)</span></a>.</p>
    ${note ? `<div class="plan-notes"><h3>Your notes</h3><p>${escapeHtml(note)}</p><p class="plan-notes__hint">Ask your instructor to turn these into specific drills.</p></div>` : ''}
    <div class="results-actions">
      <button type="button" class="btn btn--primary feedback-submit" id="print-plan">Print or save as PDF</button>
      <button type="button" class="btn btn--secondary feedback-submit" id="copy-plan">Copy as text</button>
      <button type="button" class="text-button" id="edit-plan">Edit my faults</button>
    </div>`

  results.hidden = false
  results.classList.remove('skill-results--stale')
  resultsStale = false

  results.querySelector('#print-plan').addEventListener('click', () => window.print())
  results.querySelector('#copy-plan').addEventListener('click', copyPlan)
  results.querySelector('#edit-plan').addEventListener('click', () => {
    scrollToEl(checklist)
    checklist.querySelector('input, button')?.focus({ preventScroll: true })
  })

  return items.length + (note ? 1 : 0)
}

function hideResults() {
  results.hidden = true
  results.innerHTML = ''
  resultsStale = false
}

function planAsText() {
  const items = markedItems()
  const sum = totals(items)
  const lines = [
    `My ${moduleNames[state.module]} practice plan`,
    `${plural(sum.riding, 'riding fault')}, ${plural(sum.serious, 'serious fault')}, ${plural(sum.dangerous, 'dangerous fault')}`,
    '',
  ]
  items.forEach(({ item, entry }, i) => {
    const tags = [entry.dangerous && 'Dangerous', entry.serious && 'Serious', entry.riding && plural(entry.riding, 'riding fault')].filter(Boolean)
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

async function copyPlan() {
  try {
    await navigator.clipboard.writeText(planAsText())
    setStatus('Plan copied. Paste it into a message to your instructor.')
  } catch {
    setStatus('Couldn’t copy automatically. Use “Print or save as PDF” instead.', 'error')
  }
}

form.addEventListener('submit', (event) => {
  event.preventDefault()
  const marked = Object.values(entriesFor()).some(isMarked)
  if (!marked && !state.notes.trim()) {
    hideResults()
    setStatus('Enter at least one fault from your report, or add a note.', 'error')
    const first = rows.querySelector('.report-row:not([hidden]) input')
    first?.focus({ preventScroll: true })
    if (first) scrollToEl(first, 'center')
    return
  }
  const count = renderResults()
  setStatus(`Practice plan ready: ${plural(count, 'area')}.`)
  const heading = results.querySelector('#results-title')
  scrollToEl(heading)
  heading.focus({ preventScroll: true })
})

document.querySelector('#clear-plan').addEventListener('click', () => {
  if (!window.confirm('Clear all saved faults and notes for Module 1 and Module 2?')) return
  const module = state.module
  Object.assign(state, emptyState(), { module })
  try {
    localStorage.removeItem(STORAGE_KEY)
  } catch {
    /* ignore */
  }
  notes.value = ''
  clearPhoto()
  hideResults()
  renderChecklist()
  syncClearButton()
  // The button hides itself now, so move focus to the next control instead of losing it.
  form.querySelector('.feedback-submit').focus()
  setStatus('Saved plan cleared.')
})

renderChecklist()
syncClearButton()
initSiteNav()
