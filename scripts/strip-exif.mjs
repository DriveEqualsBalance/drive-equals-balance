// Removes EXIF and XMP (APP1 segments) from JPEGs without re-encoding: the image data is copied
// byte for byte. Camera metadata can include GPS coordinates; nothing on the site needs it.
// Usage: node scripts/strip-exif.mjs <file.jpg>…   (writes in place)
import fs from 'node:fs'

for (const file of process.argv.slice(2)) {
  const buf = fs.readFileSync(file)
  if (buf[0] !== 0xff || buf[1] !== 0xd8) throw new Error(`${file}: not a JPEG`)
  const parts = [buf.subarray(0, 2)]
  let i = 2
  let removed = 0
  while (i < buf.length) {
    if (buf[i] !== 0xff) throw new Error(`${file}: bad marker at ${i}`)
    const marker = buf[i + 1]
    if (marker === 0xda) {
      parts.push(buf.subarray(i)) // start of scan: the rest is image data
      break
    }
    const length = buf.readUInt16BE(i + 2)
    const segment = buf.subarray(i, i + 2 + length)
    if (marker === 0xe1) removed += segment.length
    else parts.push(segment)
    i += 2 + length
  }
  fs.writeFileSync(file, Buffer.concat(parts))
  console.log(`${file}: removed ${removed} bytes of metadata`)
}
