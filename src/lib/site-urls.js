/**
 * Site URLs, built from the optional NEXT_PUBLIC_BASE_PATH (see next.config.mjs).
 * This replaces the `import.meta.env.BASE_URL` boilerplate each Vite page module used to repeat.
 * Next adds basePath to its own routing and to imported images, but not to plain
 * `<a href>` or `public/` paths, so hand-written URLs come from here.
 */
const basePath = process.env.NEXT_PUBLIC_BASE_PATH || ''

/** Prefix for files in public/, e.g. `${assetBase}icons.svg`. Always ends with `/`. */
export const assetBase = `${basePath}/`

/** Home page, trailing slash. */
export const homeUrl = assetBase

export const r1SeriesPageUrl = `${assetBase}r1-series.html`

export const testPlanUrl = `${assetBase}test-plan/`

/** `<use href>` for a symbol in public/icons.svg. */
export const iconHref = (name) => `${assetBase}icons.svg#${name}`
