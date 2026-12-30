import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { test } from 'node:test'

// The CBT question bank has the answers, so it stays on the server (backend/internal/cbt).
test('nothing on the site imports the CBT question bank', () => {
  const src = new URL('../', import.meta.url)
  for (const file of readdirSync(src, { recursive: true })) {
    if (!/\.jsx?$/.test(file)) continue
    const code = readFileSync(new URL(file.split('/').map(encodeURIComponent).join('/'), src), 'utf8')
    assert.doesNotMatch(code, /(from|import\()\s*['"][^'"]*cbt\/bank/, file)
  }
})
