/**
 * Every external channel URL on the site, written once. Plain strings only: client components
 * (the test-plan tool) import this file, so keep images out of it (sponsor logos are in sponsors.js).
 */

export const YOUTUBE_URL = 'https://www.youtube.com/@driveequalsbalance'
export const YOUTUBE_VIDEOS_URL = `${YOUTUBE_URL}/videos`
export const YOUTUBE_SUBSCRIBE_URL = `${YOUTUBE_URL}?sub_confirmation=1`
export const INSTAGRAM_URL = 'https://www.instagram.com/drive.equals.balance'

/** Booking: lessons are booked through Pass Masters Motorcycle Training. */
export const BOOK_LESSON_URL = 'https://passmastersmct.co.uk/course/'

/** Francis Noakes's channel (Project R1 collaborator). */
export const DRIVING_SCHOOL_TV_URL = 'https://www.youtube.com/@drivingschooltv'
export const DRIVING_SCHOOL_TV_VIDEOS_URL = `${DRIVING_SCHOOL_TV_URL}/videos`

/** Social links shown in the hero icon row and the footer, in that order. */
export const SOCIAL_LINKS = [
  { href: YOUTUBE_URL, icon: 'youtube-icon', label: 'YouTube' },
  { href: INSTAGRAM_URL, icon: 'instagram-icon', label: 'Instagram' },
  {
    href: YOUTUBE_SUBSCRIBE_URL,
    icon: 'subscribe-icon',
    label: 'Subscribe on YouTube',
  },
]
