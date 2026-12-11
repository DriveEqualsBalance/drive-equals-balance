import chigeeLogo from '@/assets/chigee-logo.webp'
import macnaLogo from '@/assets/macna-logo.svg'
import passmastersLogo from '@/assets/PassmastersMC.webp'
import rncLogo from '@/assets/rnc-logo.png'

/**
 * Project R1 sponsors, in display order. Each entry appears in the R1 logo row and in the footer's
 * Partners list, so adding a sponsor is one entry here. `name` is the footer link text; `alt` is the
 * logo's alt text and defaults to `name`. Logo files need lower-case extensions (Turbopack).
 */
export const SPONSORS = [
  {
    href: 'https://passmastersmct.co.uk/',
    name: 'Pass Masters Motorcycle Training',
    logo: passmastersLogo,
    width: 280,
    height: 120,
  },
  {
    href: 'https://www.rncmotorcycles.co.uk/',
    name: 'RNC Motorcycles',
    logo: rncLogo,
    width: 200,
    height: 80,
  },
  {
    href: 'https://www.macna.com/en',
    name: 'MACNA',
    alt: 'MACNA riding gear',
    logo: macnaLogo,
    width: 220,
    height: 80,
  },
  {
    href: 'https://chigee.com/',
    name: 'Chigee',
    logo: chigeeLogo,
    width: 220,
    height: 80,
  },
]
