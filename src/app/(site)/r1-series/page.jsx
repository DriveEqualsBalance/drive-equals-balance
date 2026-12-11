import chigeeLogo from '@/assets/chigee-logo.webp'
import macnaLogo from '@/assets/macna-logo.svg'
import passmastersLogo from '@/assets/PassmastersMC.webp'
import r1Cover from '@/assets/r1-cover.jpg'
import rncLogo from '@/assets/rnc-logo.png'
import HeroSocial from '@/components/HeroSocial'
import Icon from '@/components/Icon'
import PartnerSection from '@/components/PartnerSection'
import SiteFooter from '@/components/SiteFooter'
import SiteNav from '@/components/SiteNav'
import { homeUrl } from '@/lib/site-urls'

/** Served at /r1-series.html through a rewrite in next.config.mjs. */
export const metadata = {
  title: 'Project R1 — Drive Equals Balance',
  description:
    'Project R1: full UK motorcycle licence training on a Yamaha R1 — a seven-part London series with Drive Equals Balance and Driving School TV.',
}

/** First episode or trailer (leave empty to show channel links only). */
const r1SeriesYoutubeVideoId = ''

const YOUTUBE_ALLOW =
  'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share'

const sponsors = [
  {
    href: 'https://passmastersmct.co.uk/',
    logo: passmastersLogo,
    width: 280,
    height: 120,
    alt: 'Pass Masters Motorcycle Training',
  },
  { href: 'https://www.rncmotorcycles.co.uk/', logo: rncLogo, width: 200, height: 80, alt: 'RNC Motorcycles' },
  { href: 'https://www.macna.com/en', logo: macnaLogo, width: 220, height: 80, alt: 'MACNA riding gear' },
  { href: 'https://chigee.com/', logo: chigeeLogo, width: 220, height: 80, alt: 'Chigee' },
]

function WatchSectionMedia() {
  if (r1SeriesYoutubeVideoId) {
    return (
      <div className="mission__media">
        <div className="mission__video">
          <iframe
            width="560"
            height="315"
            src={`https://www.youtube-nocookie.com/embed/${r1SeriesYoutubeVideoId}`}
            title="Project R1: full A licence on a Yamaha R1"
            loading="lazy"
            allow={YOUTUBE_ALLOW}
            allowFullScreen
          ></iframe>
        </div>
      </div>
    )
  }
  return (
    <div className="mission__media">
      <div className="featured__placeholder">
        <a
          href="https://www.youtube.com/@driveequalsbalance/videos"
          className="watch-all-videos"
          target="_blank"
          rel="noopener noreferrer"
        >
          <Icon name="youtube-icon" className="watch-all-videos__icon" />
          <span>Watch on Drive Equals Balance</span>
        </a>
        <a
          href="https://www.youtube.com/@drivingschooltv/videos"
          className="featured__collab-link"
          target="_blank"
          rel="noopener noreferrer"
        >
          Driving School TV, Francis Noakes
        </a>
      </div>
    </div>
  )
}

export default function R1SeriesPage() {
  return (
    <>
      <SiteNav currentPage="project-r1" />
      <main id="main" tabIndex={-1}>
      <section id="center" className="hero-container hero-container--r1-cover">
        <div className="hero-bg" aria-hidden="true">
          <img
            className="hero-background hero-background--cover"
            src={r1Cover.src}
            alt=""
            decoding="async"
            fetchPriority="high"
          />
          <div className="hero-bg-overlay"></div>
        </div>
        <div className="hero-main">
          <p className="hero-eyebrow">Project R1</p>
          <h1>Full A licence on a Yamaha R1</h1>
          <p className="hero-lede">Follow Dan and Francis as they train for a Full A licence on a Yamaha R1</p>
        </div>
        <ul className="hero-ctas">
          <li>
            <a href="#watch" className="btn btn--primary">
              Where to watch
            </a>
          </li>
          <li>
            <a href={`${homeUrl}#lessons`} className="btn btn--secondary">
              More free lessons
            </a>
          </li>
        </ul>
        <HeroSocial />
      </section>

      <section id="overview" className="mission" aria-labelledby="overview-heading">
        <div className="mission__inner">
          <h2 id="overview-heading" className="mission__title">
            What is Project R1?
          </h2>
          <div className="mission__grid">
            <div className="mission__copy">
              <div className="mission__body">
                <p>
                  We’re documenting the full journey from learner training toward a UK Category A licence, on a{' '}
                  <strong>Yamaha R1</strong>, a superbike you almost never see used for licence work. That rarity is
                  the point: honest, practical coaching on a machine that demands respect, filmed so riders can see
                  what Mod 1, Mod 2, and real road riding actually look like when the stakes are high.
                </p>
                <p>
                  The series is built for anyone revising for their tests, curious about DAS, or simply interested in
                  how a supersport behaves when you’re still building habits for life on the road, not just for the
                  examiner.
                </p>
              </div>
            </div>
            <div className="mission__media">
              <div className="r1-series__fact-card" role="presentation">
                <ul className="r1-series__fact-list">
                  <li>
                    <span className="r1-series__fact-label">Format</span> Seven episodes, London-based
                  </li>
                  <li>
                    <span className="r1-series__fact-label">Tests</span> Mod 1 &amp; Mod 2 (full licence path)
                  </li>
                  <li>
                    <span className="r1-series__fact-label">Bike</span> Yamaha R1 (supersport)
                  </li>
                  <li>
                    <span className="r1-series__fact-label">Where</span> Free on YouTube
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section id="collab" className="featured" aria-labelledby="collab-heading">
        <div className="featured__inner">
          <p className="mission__eyebrow">People</p>
          <h2 id="collab-heading" className="mission__title">
            Collaboration
          </h2>
          <div className="mission__grid">
            <div className="mission__copy">
              <div className="mission__body">
                <p>
                  I’m <strong>Dan Norford</strong>, motorcycle instructor behind Drive Equals Balance. I’m coaching{' '}
                  <strong>Francis Noakes</strong> from the{' '}
                  <a
                    href="https://www.youtube.com/@drivingschooltv"
                    className="featured__inline-link"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Driving School TV
                  </a>{' '}
                  YouTube channel through the skills, manoeuvres, and on-road judgement the DVSA expects at test
                  standard.
                </p>
                <p>
                  You get two angles in one story: structured motorcycle instruction and Francis’s experience
                  building educational driving content for a large audience, so the series stays useful for learners
                  first, without losing personality or pace.
                </p>
              </div>
            </div>
            <div className="mission__media">
              <div className="mission__video">
                <iframe
                  width="560"
                  height="315"
                  src="https://www.youtube-nocookie.com/embed/vMC5i_98EAI"
                  title="R1 Series: introduction"
                  loading="lazy"
                  allow={YOUTUBE_ALLOW}
                  allowFullScreen
                ></iframe>
              </div>
              <p className="r1-series__caption">
                <a href={homeUrl} className="featured__inline-link">
                  More on the Drive Equals Balance approach
                </a>
                .
              </p>
            </div>
          </div>
        </div>
      </section>

      <section id="watch" className="mission" aria-labelledby="watch-heading">
        <div className="mission__inner">
          <h2 id="watch-heading" className="mission__title">
            Where to watch
          </h2>
          <div className="mission__grid">
            <div className="mission__copy">
              <div className="mission__body">
                <p>
                  All seven episodes are free on YouTube. Subscribe on{' '}
                  <a
                    href="https://www.youtube.com/@driveequalsbalance?sub_confirmation=1"
                    className="featured__inline-link"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Drive Equals Balance
                  </a>{' '}
                  so you don’t miss a release, and follow{' '}
                  <a
                    href="https://www.youtube.com/@drivingschooltv"
                    className="featured__inline-link"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Driving School TV
                  </a>{' '}
                  for Francis’s side of the collaboration.
                </p>
              </div>
            </div>
            <WatchSectionMedia />
          </div>
        </div>
      </section>

      <section id="sponsors" className="mission r1-sponsors" aria-labelledby="sponsors-heading">
        <div className="mission__inner">
          <h2 id="sponsors-heading" className="mission__title">
            Sponsors
          </h2>
          <ul className="r1-sponsors__list" role="list">
            {sponsors.map((sponsor) => (
              <li className="r1-sponsors__item" key={sponsor.href}>
                <a href={sponsor.href} className="r1-sponsors__link" target="_blank" rel="noopener noreferrer">
                  <img
                    className="r1-sponsors__logo"
                    src={sponsor.logo.src}
                    width={sponsor.width}
                    height={sponsor.height}
                    alt={sponsor.alt}
                  />
                </a>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <PartnerSection />
      </main>

      <SiteFooter currentPage="project-r1" />
    </>
  )
}
