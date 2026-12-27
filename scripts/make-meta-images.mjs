// Builds the share cards and app icons in public/ from the photos and app tile in src/assets.
// Run after changing a source: node scripts/make-meta-images.mjs
// sharp drops EXIF by default, so no camera metadata reaches public/.
import sharp from 'sharp'

const SIGNAL = '#ff6a13'

// Share cards: 1200×630, the size Facebook, LinkedIn, X and WhatsApp all crop well.
const cards = [
  { from: 'public/hero-poster.jpg', to: 'public/og/home.jpg', position: 'centre' },
  { from: 'src/assets/r1-cover.jpg', to: 'public/og/r1-series.jpg', position: 'centre' },
]
for (const { from, to, position } of cards) {
  await sharp(from).resize(1200, 630, { fit: 'cover', position }).jpeg({ quality: 82, mozjpeg: true }).toFile(to)
}

// App tile: browser tab, iPhone home screen and manifest icons, all from one vector.
const TILE = 'src/assets/app-tile.svg'
const icons = { 'favicon-32': 32, 'apple-touch-icon': 180, 'icon-192': 192, 'icon-512': 512 }
for (const [name, size] of Object.entries(icons)) {
  await sharp(TILE, { density: 144 }).resize(size, size).flatten({ background: SIGNAL }).png().toFile(`public/${name}.png`)
}

// Android may crop the maskable icon to a circle 80% of its width, so the tile is shrunk until the
// letters fit inside it. The tile's own background is the same orange, so the join doesn't show.
const inner = Math.round(512 * 0.78)
const tile = await sharp(TILE, { density: 144 }).resize(inner, inner).toBuffer()
await sharp({ create: { width: 512, height: 512, channels: 3, background: SIGNAL } })
  .composite([{ input: tile, gravity: 'centre' }])
  .png()
  .toFile('public/icon-maskable-512.png')
console.log('done')
