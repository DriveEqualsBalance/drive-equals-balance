import { iconHref } from '@/lib/site-urls'

/** Decorative icon from the public/icons.svg sprite. */
export default function Icon({ name, className }) {
  return (
    <svg className={className} role="presentation" aria-hidden="true">
      <use href={iconHref(name)}></use>
    </svg>
  )
}
