import { defineConfig } from 'vite'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'

const __dirname = dirname(fileURLToPath(import.meta.url))

/** Folder-style pages (served from <dir>/index.html). */
const folderPages = ['test-plan']

/**
 * In `vite dev` / `vite preview`, redirect /test-plan to /test-plan/ so the page
 * loads without the trailing slash, as most static hosts do in production.
 */
function folderPageRedirects() {
  const redirect = (req, res, next) => {
    const [path, query = ''] = (req.url || '').split('?')
    if (folderPages.some((page) => path === `/${page}`)) {
      res.statusCode = 301
      res.setHeader('Location', `${path}/${query ? `?${query}` : ''}`)
      res.end()
      return
    }
    next()
  }
  return {
    name: 'folder-page-redirects',
    configureServer(server) {
      server.middlewares.use(redirect)
    },
    configurePreviewServer(server) {
      server.middlewares.use(redirect)
    },
  }
}

export default defineConfig({
  plugins: [folderPageRedirects()],
  build: {
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        r1Series: resolve(__dirname, 'r1-series.html'),
        testPlan: resolve(__dirname, 'test-plan/index.html'),
      },
    },
  },
})
