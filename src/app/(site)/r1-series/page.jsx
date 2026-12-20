import Image from 'next/image'
import r1Cover from '@/assets/r1-cover.jpg'
import { pageMetadata } from '@/lib/page-metadata'
import { r1StructuredData } from '@/lib/structured-data'
import JsonLd from '@/components/JsonLd'
import HeroSocial from '@/components/HeroSocial'
import Icon from '@/components/Icon'
import PartnerSection from '@/components/PartnerSection'
import SiteFooter from '@/components/SiteFooter'
import SiteNav from '@/components/SiteNav'
import YouTubeEmbed from '@/components/YouTubeEmbed'
import {
  DRIVING_SCHOOL_TV_URL,
  DRIVING_SCHOOL_TV_VIDEOS_URL,
  YOUTUBE_SUBSCRIBE_URL,
  YOUTUBE_VIDEOS_URL,
} from '@/lib/site-links'
import PublicHomeLink from '@/components/PublicHomeLink'
import { SPONSORS } from '@/lib/sponsors'
import TextLink from '@/components/TextLink'

/** Served at /r1-series.html through a rewrite in next.config.mjs; that historic URL is the canonical one. */
export const metadata = pageMetadata({
  title: 'Project R1 — Drive Equals Balance',
  description:
    'Project R1: full UK motorcycle licence training on a Yamaha R1 — a seven-part London series with Drive Equals Balance and Driving School TV.',
  path: 'r1-series.html',
  image: { url: 'og/r1-series.jpg', width: 1200, height: 630, alt: 'Dan and Francis with the Yamaha R1' },
})

/** First episode or trailer (leave empty to show channel links only). */
const r1SeriesYoutubeVideoId = ''

function WatchSectionMedia() {
  if (r1SeriesYoutubeVideoId) {
    return (
      <div className="split__media">
        <YouTubeEmbed id={r1SeriesYoutubeVideoId} title="Project R1: full A licence on a Yamaha R1" />
      </div>
    )
  }
  return (
    <div className="split__media">
      <div className="featured__placeholder">
        <a
          href={YOUTUBE_VIDEOS_URL}
          className="button button--primary"
          target="_blank"
          rel="noopener noreferrer"
        >
          <Icon name="youtube-icon" className="button__icon" />
          <span>Watch on Drive Equals Balance</span>
        </a>
        <TextLink href={DRIVING_SCHOOL_TV_VIDEOS_URL} external variant="standalone">
          Driving School TV, Francis Noakes
        </TextLink>
      </div>
    </div>
  )
}

export default function R1SeriesPage() {
  return (
    <>
      <JsonLd data={r1StructuredData} />
      <SiteNav currentPage="project-r1" />
      <main id="main" tabIndex={-1}>
      <section id="center" className="hero hero--photo">
        <div className="hero__bg" aria-hidden="true">
          {/* The LCP image: preloaded, fetched first, AVIF/WebP at the window's width (next/image). */}
          <Image className="hero__media" src={r1Cover} alt="" fill sizes="100vw" preload fetchPriority="high" />
          <div className="hero__scrim"></div>
        </div>
        <div className="hero__content">
          <h1 className="hero__title">Full A licence on a Yamaha R1</h1>
          <p className="hero__lede">Follow Dan and Francis as they train for a Full A licence on a Yamaha R1</p>
        </div>
        <ul className="hero__actions">
          <li>
            <a href="#watch" className="button button--primary">
              Where to watch
            </a>
          </li>
          <li>
            <PublicHomeLink hash="#lessons" className="button button--secondary">
              More free lessons
            </PublicHomeLink>
          </li>
        </ul>
        <HeroSocial />
      </section>

      <section id="overview" className="section" aria-labelledby="overview-heading">
        <h2 id="overview-heading" className="section__title">
          What is Project R1?
        </h2>
        <div className="split">
          <div className="split__text">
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
          <div className="split__media">
            <div className="tile">
              <dl className="tile__facts">
                <div>
                  <dt className="tile__label">Format</dt>
                  <dd>Seven episodes, London-based</dd>
                </div>
                <div>
                  <dt className="tile__label">Tests</dt>
                  <dd>Mod 1 &amp; Mod 2 (full licence path)</dd>
                </div>
                <div>
                  <dt className="tile__label">Bike</dt>
                  <dd>Yamaha R1 (supersport)</dd>
                </div>
                <div>
                  <dt className="tile__label">Where</dt>
                  <dd>Free on YouTube</dd>
                </div>
              </dl>
            </div>
          </div>
        </div>
      </section>

      <section id="collab" className="section" aria-labelledby="collab-heading">
        <h2 id="collab-heading" className="section__title">
          Collaboration
        </h2>
        <div className="split">
          <div className="split__text">
            <div className="mission__body">
              <p>
                I’m <strong>Dan Norford</strong>, motorcycle instructor behind Drive Equals Balance. I’m coaching{' '}
                <strong>Francis Noakes</strong> from the{' '}
                <TextLink href={DRIVING_SCHOOL_TV_URL} external>
                  Driving School TV
                </TextLink>{' '}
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
          <div className="split__media">
            <YouTubeEmbed id="vMC5i_98EAI" title="R1 Series: introduction" />
            <p className="r1-series__caption">
              <PublicHomeLink className="link">
                More on the Drive Equals Balance approach
              </PublicHomeLink>
              .
            </p>
          </div>
        </div>
      </section>

      <section id="watch" className="section" aria-labelledby="watch-heading">
        <h2 id="watch-heading" className="section__title">
          Where to watch
        </h2>
        <div className="split">
          <div className="split__text">
            <div className="mission__body">
              <p>
                All seven episodes are free on YouTube. Subscribe on{' '}
                <TextLink href={YOUTUBE_SUBSCRIBE_URL} external>
                  Drive Equals Balance
                </TextLink>{' '}
                so you don’t miss a release, and follow{' '}
                <TextLink href={DRIVING_SCHOOL_TV_URL} external>
                  Driving School TV
                </TextLink>{' '}
                for Francis’s side of the collaboration.
              </p>
            </div>
          </div>
          <WatchSectionMedia />
        </div>
      </section>

      <section id="sponsors" className="section section--light" aria-labelledby="sponsors-heading">
        <h2 id="sponsors-heading" className="section__title">
          Sponsors
        </h2>
        <ul className="logo-strip" role="list">
          {SPONSORS.map((sponsor) => (
            <li key={sponsor.href}>
              <a href={sponsor.href} className="logo-strip__link" target="_blank" rel="noopener noreferrer">
                <img
                  className="logo-strip__logo"
                  src={sponsor.logo.src}
                  width={sponsor.width}
                  height={sponsor.height}
                  alt={sponsor.alt ?? sponsor.name}
                />
              </a>
            </li>
          ))}
        </ul>
      </section>

      <PartnerSection />
      </main>

      <SiteFooter currentPage="project-r1" analytics />
    </>
  )
}
