// Builds the share cards and app icons in public/ from the photos and logo in src/assets.
// Run after changing a source: node scripts/make-meta-images.mjs
// sharp drops EXIF by default, so no camera metadata reaches public/.
import sharp from 'sharp'

const TARMAC = '#16181b'

// Share cards: 1200×630, the size Facebook, LinkedIn, X and WhatsApp all crop well.
const cards = [
  { from: 'public/hero-poster.jpg', to: 'public/og/home.jpg', position: 'centre' },
  { from: 'src/assets/r1-cover.jpg', to: 'public/og/r1-series.jpg', position: 'centre' },
]
for (const { from, to, position } of cards) {
  await sharp(from).resize(1200, 630, { fit: 'cover', position }).jpeg({ quality: 82, mozjpeg: true }).toFile(to)
}

// Manifest icons: the logo on tarmac, padded into the maskable safe zone (inner 80%).
for (const size of [192, 512]) {
  const inner = Math.round(size * 0.8)
  const logo = await sharp('src/assets/logo.png').resize(inner, inner, { fit: 'contain', background: TARMAC }).toBuffer()
  await sharp({ create: { width: size, height: size, channels: 4, background: TARMAC } })
    .composite([{ input: logo, gravity: 'centre' }])
    .png()
    .toFile(`public/icon-${size}.png`)
}
console.log('done')
