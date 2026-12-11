import r1Cover from '@/assets/r1-cover.jpg'
import HeroSocial from '@/components/HeroSocial'
import HeroVideo from '@/components/HeroVideo'
import Icon from '@/components/Icon'
import PartnerSection from '@/components/PartnerSection'
import SiteFooter from '@/components/SiteFooter'
import SiteNav from '@/components/SiteNav'
import { r1SeriesPageUrl } from '@/lib/site-urls'

export const metadata = {
  title: 'Motorcycle lessons and test-route videos — Drive Equals Balance',
  description:
    'Free motorcycle lessons and Mod 1 and Mod 2 test-route videos from Dan, a UK motorcycle instructor. Book a lesson or follow Project R1 on YouTube.',
}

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

const YOUTUBE_ALLOW =
  'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share'

function GalleryVideos({ videos }) {
  return videos.map((video) => (
    <div className="lessons-gallery__item" role="listitem" key={video.id}>
      <div className="lessons-gallery__embed">
        <iframe
          width="560"
          height="315"
          src={`https://www.youtube-nocookie.com/embed/${video.id}`}
          title={video.title}
          allow={YOUTUBE_ALLOW}
          allowFullScreen
          loading="lazy"
        ></iframe>
      </div>
    </div>
  ))
}

export default function HomePage() {
  return (
    <>
      <SiteNav currentPage="home" />
      <main id="main" tabIndex={-1}>
      <section id="center" className="hero-container">
        <div className="hero-bg" aria-hidden="true">
          <HeroVideo />
          <div className="hero-bg-overlay"></div>
        </div>
        <div className="hero-main">
          <p className="hero-eyebrow">Drive Equals Balance</p>
          <h1>Motorcycle training that builds real road confidence</h1>
          <p className="hero-lede">
            Practical coaching for balance, control, and calm riding, whether you’re starting out or levelling up.
          </p>
        </div>
        <ul className="hero-ctas">
          <li>
            <a
              href="https://passmastersmct.co.uk/course/"
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn--primary"
            >
              Book a lesson
            </a>
          </li>
          <li>
            <a href="#lessons" className="btn btn--secondary">
              Watch free lessons
            </a>
          </li>
        </ul>
        <HeroSocial />
      </section>

      <section id="project-r1" className="featured featured--teaser" aria-labelledby="project-r1-heading">
        <div className="featured__inner">
          <p className="mission__eyebrow">Project R1</p>
          <h2 id="project-r1-heading" className="mission__title">
            Full A licence on a Yamaha R1
          </h2>
          <div className="mission__grid">
            <div className="mission__copy">
              <div className="featured__teaser-body mission__body">
                <p>
                  <strong>Project R1</strong> follows real training toward a full UK licence on a Yamaha R1, filmed
                  with Francis Noakes from{' '}
                  <a
                    href="https://www.youtube.com/@drivingschooltv"
                    className="featured__inline-link"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Driving School TV
                  </a>
                  . If you want to see what Mod 1, Mod 2, and road riding look like on a superbike, tune in on
                  YouTube.
                </p>
                <p className="featured__teaser-cta">
                  <a href={r1SeriesPageUrl} className="btn btn--primary">
                    About Project R1
                  </a>
                </p>
              </div>
            </div>
            <div className="mission__media">
              <a
                href={r1SeriesPageUrl}
                className="featured__teaser-link"
                aria-label="About Project R1 (opens Project R1 page)"
              >
                <img
                  className="featured__teaser-cover"
                  src={r1Cover.src}
                  alt="Project R1: Yamaha R1"
                  width="800"
                  height="450"
                  decoding="async"
                  loading="lazy"
                />
              </a>
            </div>
          </div>
        </div>
      </section>

      <section id="mission" className="mission" aria-labelledby="mission-heading">
        <div className="mission__inner">
          <h2 id="mission-heading" className="mission__title">
            My mission
          </h2>
          <div className="mission__grid">
            <div className="mission__copy">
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
            <div className="mission__media">
              <div className="mission__video">
                <iframe
                  width="560"
                  height="315"
                  src="https://www.youtube-nocookie.com/embed/dsiLphjd0XM"
                  title="Drive Equals Balance — mission"
                  loading="lazy"
                  allow={YOUTUBE_ALLOW}
                  allowFullScreen
                ></iframe>
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="ticks"></div>

      <section id="lessons" className="lessons" aria-labelledby="lessons-heading">
        <div className="lessons__inner">
          <h2 id="lessons-heading" className="lessons__title">
            Lessons
          </h2>
          <div className="lessons__grid">
            <div className="lessons__copy">
              <p className="free-lesson-lede">Watch full free lessons, real drills you can use on your next ride.</p>
              <ul className="value-bullets">
                <li>Slow-speed control and tight turns</li>
                <li>Clutch and throttle balance</li>
                <li>Confidence for traffic and real roads</li>
              </ul>
              <a
                href="https://www.youtube.com/@driveequalsbalance/videos"
                className="watch-all-videos"
                target="_blank"
                rel="noopener noreferrer"
              >
                <Icon name="youtube-icon" className="watch-all-videos__icon" />
                <span>Watch all videos on YouTube</span>
              </a>
            </div>
            <div className="lessons__media">
              <div className="video-container">
                <iframe
                  width="360"
                  height="215"
                  src="https://www.youtube-nocookie.com/embed/42WVzo9OBtU"
                  title="Drive Equals Balance — free motorcycle lesson on YouTube"
                  loading="lazy"
                  allow={YOUTUBE_ALLOW}
                  allowFullScreen
                ></iframe>
              </div>
            </div>
          </div>
          <section className="lessons-gallery" aria-labelledby="lessons-gallery-heading">
            <h3 id="lessons-gallery-heading" className="lessons-gallery__title">
              More lessons
            </h3>
            <div
              className="lessons-gallery__scroller"
              tabIndex={0}
              role="list"
              aria-label="More lesson videos — scroll horizontally"
            >
              <GalleryVideos videos={lessonGalleryVideos} />
            </div>
          </section>
          <section className="lessons-gallery" aria-labelledby="test-routes-gallery-heading">
            <h3 id="test-routes-gallery-heading" className="lessons-gallery__title">
              Test routes
            </h3>
            <div
              className="lessons-gallery__scroller"
              tabIndex={0}
              role="list"
              aria-label="Test route videos and YouTube link — scroll horizontally"
            >
              <GalleryVideos videos={testRouteGalleryVideos} />
              <div className="lessons-gallery__item" role="listitem">
                <a
                  href={MOD2_TEST_ROUTES_PLAYLIST}
                  className="lessons-gallery__cta-card"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <Icon name="youtube-icon" className="lessons-gallery__cta-icon" />
                  <span className="lessons-gallery__cta-label">Watch more on YouTube</span>
                </a>
              </div>
            </div>
          </section>
        </div>
      </section>

      <PartnerSection />
      </main>

      <SiteFooter currentPage="home" />
    </>
  )
}
