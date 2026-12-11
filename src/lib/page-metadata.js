import { assetBase } from './site-urls'

/** Metadata every page shares: the 32px favicon and the 180px home-screen icon from public/. */
export const sharedMetadata = {
  icons: {
    icon: { url: `${assetBase}favicon-32.png`, type: 'image/png', sizes: '32x32' },
    apple: `${assetBase}apple-touch-icon.png`,
  },
}
