'use client'

import { useEffect, useId, useRef, useState } from 'react'

/**
 * A group of links in the site nav behind one button ("Projects" → Project R1). A disclosure, not
 * an ARIA menu: the list holds ordinary links. On wide screens the list drops down under the
 * button; inside the mobile menu it opens in place, indented. Closes on Escape (focus back to the
 * button), a click outside, tabbing away, or when the mobile menu closes.
 *
 * @param {object} props
 * @param {string} props.label the button text
 * @param {{ href: string, label: string, current?: boolean }[]} props.links
 * @param {boolean} props.menuOpen the mobile menu's state, so the group closes with it
 */
export default function NavGroup({ label, links, menuOpen }) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef(null)
  const buttonRef = useRef(null)
  const listId = useId()
  const current = links.some((link) => link.current)

  useEffect(() => {
    if (!menuOpen) setOpen(false)
  }, [menuOpen])

  useEffect(() => {
    const root = rootRef.current
    if (!open || !root) return
    function onDocumentClick(event) {
      if (!root.contains(event.target)) setOpen(false)
    }
    // On the group itself, so Escape closes only the group, not the mobile menu around it.
    function onKeydown(event) {
      if (event.key !== 'Escape') return
      event.stopPropagation()
      setOpen(false)
      buttonRef.current?.focus()
    }
    document.addEventListener('click', onDocumentClick)
    root.addEventListener('keydown', onKeydown)
    return () => {
      document.removeEventListener('click', onDocumentClick)
      root.removeEventListener('keydown', onKeydown)
    }
  }, [open])

  function onBlur(event) {
    if (open && !rootRef.current?.contains(event.relatedTarget)) setOpen(false)
  }

  return (
    <li className="site-nav__group" ref={rootRef} onBlur={onBlur}>
      <button
        type="button"
        ref={buttonRef}
        className={`site-nav__group-toggle${current ? ' site-nav__group-toggle--current' : ''}`}
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen(!open)}
      >
        {label}
        <svg className="site-nav__chevron" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
          <path d="M4 6l4 4 4-4" />
        </svg>
      </button>
      <ul className="site-nav__sub" id={listId} hidden={!open}>
        {links.map((link) => (
          <li key={link.href}>
            <a href={link.href} aria-current={link.current ? 'page' : undefined}>
              {link.label}
            </a>
          </li>
        ))}
      </ul>
    </li>
  )
}
