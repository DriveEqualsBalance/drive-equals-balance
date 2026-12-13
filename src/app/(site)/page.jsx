import Image from 'next/image'
import r1Cover from '@/assets/r1-cover.jpg'
import { pageMetadata } from '@/lib/page-metadata'
import { homeStructuredData } from '@/lib/structured-data'
import JsonLd from '@/components/JsonLd'
import HeroSocial from '@/components/HeroSocial'
import HeroVideo from '@/components/HeroVideo'
import Icon from '@/components/Icon'
import PartnerSection from '@/components/PartnerSection'
import SiteFooter from '@/components/SiteFooter'
import SiteNav from '@/components/SiteNav'
import YouTubeEmbed from '@/components/YouTubeEmbed'
import { BOOK_LESSON_URL, DRIVING_SCHOOL_TV_URL, YOUTUBE_VIDEOS_URL } from '@/lib/site-links'
import { loginUrl, membersUrl, r1SeriesPageUrl, signupUrl } from '@/lib/site-urls'
import TextLink from '@/components/TextLink'

export const metadata = pageMetadata({
  title: 'Motorcycle lessons and test-route videos — Drive Equals Balance',
  description:
    'Free motorcycle lessons and Mod 1 and Mod 2 test-route videos from Dan, a UK motorcycle instructor. Book a lesson or follow Project R1 on YouTube.',
  path: '',
})

/** YouTube IDs from the watch URL (…watch?v=____). Swap in four of your lesson clips. */
const lessonGalleryVideos = [
  { id: 'NJ5Tj8oeJBc', title: 'Drive Equals Balance — Mod 1' },
  { id: '9nMNcVSNirk', title: 'Drive Equals Balance — Mod 1 Tips' },
  { id: 'FxTKuOzO-vU', title: 'Drive Equals Balance — Show Me Tell Me Part 1' },
  { id: 'xb3ZrO0oppk', title: 'Drive Equals Balance — Show Me Tell Me Part 2' },
]

/** First three videos from UK Motorcycle Mod 2 Test Routes playlist. */
const MOD2_TEST_ROUTES_PLAYLIST = 'https://www.youtube.com/playlist?list=PLd22z6xjHbud0v3VgYPixM1ic3NxxoZOV'

const testRouteGalleryVideos = [
  { id: 'sMQ6GmbscqQ', title: 'Module 2 Uxbridge test centre route 2026 — commentary ride 1' },
  { id: 'f4rNteWHkag', title: 'Redditch Mod 2 test route — tips to pass first time' },
  { id: 'IWmG9Z2b8lE', title: 'Mod 2 at Garretts Green — test route with commentary' },
]

function GalleryVideos({ videos }) {
  return videos.map((video) => (
    <div className="gallery__item" role="listitem" key={video.id}>
      <YouTubeEmbed id={video.id} title={video.title} />
    </div>
  ))
}

export default function HomePage() {
  return (
    <>
      <JsonLd data={homeStructuredData} />
      <SiteNav currentPage="home" />
      <main id="main" tabIndex={-1}>
      <section id="center" className="hero">
        <HeroVideo />
        <div className="hero__content">
          <h1 className="hero__title">Motorcycle training that builds real road confidence</h1>
          <p className="hero__lede">
            Practical coaching for balance, control, and calm riding, whether you’re starting out or levelling up.
          </p>
        </div>
        <ul className="hero__actions">
          <li>
            <a
              href={BOOK_LESSON_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="button button--primary"
            >
              Book a lesson
            </a>
          </li>
          {/* Static page: both are in the HTML, the sign-in hint shows one (utilities/auth.css). */}
          <li data-show-when="out">
            <a href="#lessons" className="button button--secondary">
              Watch free lessons
            </a>
          </li>
          <li data-show-when="in">
            <a href={membersUrl} className="button button--secondary">
              Members area
            </a>
          </li>
        </ul>
        <HeroSocial />
      </section>

      <section id="project-r1" className="section" aria-labelledby="project-r1-heading">
        <h2 id="project-r1-heading" className="section__title">
          Full A licence on a Yamaha R1
        </h2>
        <div className="split">
          <div className="split__text">
            <div className="featured__teaser-body mission__body">
              <p>
                <strong>Project R1</strong> follows real training toward a full UK licence on a Yamaha R1, filmed
                with Francis Noakes from{' '}
                <TextLink href={DRIVING_SCHOOL_TV_URL} external>
                  Driving School TV
                </TextLink>
                . If you want to see what Mod 1, Mod 2, and road riding look like on a superbike, tune in on
                YouTube.
              </p>
              <p className="featured__teaser-cta">
                <a href={r1SeriesPageUrl} className="button button--primary">
                  About Project R1
                </a>
              </p>
            </div>
          </div>
          <div className="split__media">
            <a
              href={r1SeriesPageUrl}
              className="media media--link"
              aria-label="About Project R1 (opens Project R1 page)"
            >
              {/* The split's media column is at most 36rem (576px) wide; full width on small phones. */}
              <Image
                className="media__frame"
                src={r1Cover}
                alt="Project R1: Yamaha R1"
                sizes="(max-width: 600px) 100vw, 576px"
              />
            </a>
          </div>
        </div>
      </section>

      <section id="mission" className="section" aria-labelledby="mission-heading">
        <h2 id="mission-heading" className="section__title">
          My mission
        </h2>
        <div className="split">
          <div className="split__text">
            <div className="mission__body">
              <p>
                I’m Dan, a motorcycle training instructor and passionate rider, and my mission is simple: to help
                you become a confident, capable, and safe motorcyclist, not just pass a test. I break down every
                part of riding into clear, practical steps so you can understand what you’re doing, why it matters,
                and how to improve.
              </p>
              <p>
                Whether you’re starting with your CBT, moving through A1 or A2, or going all the way to a full
                licence with DAS, I’ll guide you through it in a way that’s straightforward, supportive, and built
                around you as an individual.
              </p>
              <p>
                Drive Equals Balance is about more than training, it’s about building real confidence, proper
                control, and a mindset that keeps you safe on the road long after your test is done.
              </p>
            </div>
          </div>
          <div className="split__media">
            <YouTubeEmbed id="dsiLphjd0XM" title="Drive Equals Balance — mission" />
          </div>
        </div>
      </section>


      <section id="lessons" className="section section--spacious" aria-labelledby="lessons-heading">
        <h2 id="lessons-heading" className="section__title">
          Lessons
        </h2>
        <div className="split split--reverse">
          <div className="split__text lessons__copy">
            <p className="free-lesson-lede">Watch full free lessons, real drills you can use on your next ride.</p>
            <ul className="value-bullets">
              <li>Slow-speed control and tight turns</li>
              <li>Clutch and throttle balance</li>
              <li>Confidence for traffic and real roads</li>
            </ul>
            <a
              href={YOUTUBE_VIDEOS_URL}
              className="button button--primary"
              target="_blank"
              rel="noopener noreferrer"
            >
              <Icon name="youtube-icon" className="button__icon" />
              <span>Watch all videos on YouTube</span>
            </a>
          </div>
          <div className="split__media">
            <YouTubeEmbed id="42WVzo9OBtU" title="Drive Equals Balance — free motorcycle lesson on YouTube" />
          </div>
        </div>
        <section className="gallery" aria-labelledby="lessons-gallery-heading">
          <h3 id="lessons-gallery-heading" className="gallery__title">
            More lessons
          </h3>
          <div
            className="gallery__track"
            tabIndex={0}
            role="list"
            aria-label="More lesson videos — scroll horizontally"
          >
            <GalleryVideos videos={lessonGalleryVideos} />
          </div>
        </section>
        <section className="gallery" aria-labelledby="test-routes-gallery-heading">
          <h3 id="test-routes-gallery-heading" className="gallery__title">
            Test routes
          </h3>
          <div
            className="gallery__track"
            tabIndex={0}
            role="list"
            aria-label="Test route videos and YouTube link — scroll horizontally"
          >
            <GalleryVideos videos={testRouteGalleryVideos} />
            <div className="gallery__item" role="listitem">
              <a
                href={MOD2_TEST_ROUTES_PLAYLIST}
                className="gallery__more"
                target="_blank"
                rel="noopener noreferrer"
              >
                <Icon name="youtube-icon" className="gallery__more-icon" />
                <span className="gallery__more-label">Watch more on YouTube</span>
              </a>
            </div>
          </div>
        </section>
      </section>

      <section id="members" className="section" aria-labelledby="members-heading">
        <h2 id="members-heading" className="section__title">
          Members
        </h2>
        <div className="members-promo" data-show-when="out">
          <p className="members-promo__lede">
            Get more with a free account: extra lessons, test-route breakdowns and guides, and a record of the
            lessons you’ve finished. All you need is an email address.
          </p>
          <div className="members-promo__actions">
            <a href={signupUrl} className="button button--primary">
              Create a free account
            </a>
            <p className="members-promo__aside">
              Already a member? <TextLink href={loginUrl}>Log in</TextLink>
            </p>
          </div>
        </div>
        <div className="members-promo" data-show-when="in">
          <p className="members-promo__lede">
            Your member lessons, test-route breakdowns and guides are in the members area.
          </p>
          <div className="members-promo__actions">
            <a href={membersUrl} className="button button--primary">
              Go to the members area
            </a>
          </div>
        </div>
      </section>

      <PartnerSection />
      </main>

      <SiteFooter currentPage="home" analytics />
    </>
  )
}
