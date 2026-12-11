import { absoluteUrl } from './page-metadata'
import { PARTNER_EMAIL } from './site-constants'
import { INSTAGRAM_URL, YOUTUBE_URL } from './site-links'

/*
 * schema.org data for the public pages, rendered with <JsonLd>. Only facts the pages themselves
 * state: no ratings, prices or dates. Add a VideoObject once an episode is embedded on R1
 * (Google needs its upload date and thumbnail).
 */
const organizationId = absoluteUrl('#organization')
const personId = absoluteUrl('#dan')

export const homeStructuredData = {
  '@graph': [
    {
      '@type': 'Organization',
      '@id': organizationId,
      name: 'Drive Equals Balance',
      url: absoluteUrl(''),
      logo: absoluteUrl('icon-512.png'),
      email: PARTNER_EMAIL,
      sameAs: [YOUTUBE_URL, INSTAGRAM_URL],
      founder: { '@id': personId },
    },
    {
      '@type': 'Person',
      '@id': personId,
      name: 'Dan Norford',
      jobTitle: 'Motorcycle training instructor',
      worksFor: { '@id': organizationId },
      sameAs: [YOUTUBE_URL, INSTAGRAM_URL],
    },
    {
      '@type': 'WebSite',
      name: 'Drive Equals Balance',
      url: absoluteUrl(''),
      publisher: { '@id': organizationId },
    },
  ],
}

export const r1StructuredData = {
  '@type': 'CreativeWorkSeries',
  name: 'Project R1',
  description: 'Full UK motorcycle licence training on a Yamaha R1, a seven-part series filmed in London.',
  url: absoluteUrl('r1-series.html'),
  image: absoluteUrl('og/r1-series.jpg'),
  creator: { '@id': organizationId },
  inLanguage: 'en-GB',
}
