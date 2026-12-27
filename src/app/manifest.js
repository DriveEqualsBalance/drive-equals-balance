import { assetBase } from '@/lib/site-urls'

/** Web app manifest, served at /manifest.webmanifest and linked from every page by Next. */
export default function manifest() {
  return {
    name: 'Drive Equals Balance',
    short_name: 'Drive = Balance',
    description: 'Motorcycle training, free lessons and test-route videos.',
    start_url: assetBase,
    scope: assetBase,
    display: 'browser',
    background_color: '#16181b',
    theme_color: '#16181b',
    icons: [
      { src: `${assetBase}icon-192.png`, sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: `${assetBase}icon-512.png`, sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: `${assetBase}icon-maskable-512.png`, sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }
}
