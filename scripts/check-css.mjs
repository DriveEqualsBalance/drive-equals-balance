// Guards the token rule from docs/design-system-plan.md §5.1: raw colours and px font sizes
// live only in src/styles/tokens.css. Comments are ignored. Exits 1 and lists offenders.
import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'

const root = new URL('../src/styles/', import.meta.url).pathname
const allowed = new Set(['tokens.css'])
const rules = [
  { name: 'raw hex colour', re: /:[^;{}]*#[0-9a-f]{3,8}(?![\w-])/i },
  { name: 'raw rgb()/rgba()/hsl() colour', re: /:[^;{}]*\b(?:rgba?|hsla?)\(/i },
  { name: 'px font size', re: /\bfont(?:-size)?\s*:[^;{}]*\d+(?:\.\d+)?px/i },
]

const files = readdirSync(root, { recursive: true }).filter((f) => f.endsWith('.css') && !allowed.has(f))
const problems = []
for (const file of files) {
  const lines = readFileSync(join(root, file), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' '))
    .split('\n')
  lines.forEach((line, i) => {
    for (const { name, re } of rules) {
      if (re.test(line)) problems.push(`src/styles/${relative('.', file)}:${i + 1}  ${name}: ${line.trim()}`)
    }
  })
}

if (problems.length) {
  console.error(`${problems.length} raw value(s) outside tokens.css:\n${problems.join('\n')}`)
  process.exit(1)
}
console.log(`css checks passed (${files.length} files)`)
