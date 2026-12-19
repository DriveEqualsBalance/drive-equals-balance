'use client'

import { useEffect, useRef } from 'react'

/**
 * Native modal `<dialog>`: showModal() gives the focus trap, Escape and an inert page behind it.
 * Focus goes to `initialFocusId` on open and back to whatever had it before on close.
 * @param {object} props
 * @param {boolean} props.open
 * @param {() => void} props.onClose called on Escape as well as by the caller's own buttons
 * @param {string} props.labelledBy id of the dialog's heading
 * @param {string} [props.describedBy]
 * @param {string} [props.initialFocusId]
 * @param {string} [props.className] replaces the default "dialog" class (e.g. a page's own overlay style)
 * @param {boolean} [props.closeOnBackdrop] a click on the backdrop closes it (the dialog must have no padding of its own)
 */
export default function Dialog({ open, onClose, labelledBy, describedBy, initialFocusId, className = 'dialog', closeOnBackdrop = false, children }) {
  const ref = useRef(null)
  const returnFocusRef = useRef(null)

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) {
      returnFocusRef.current = document.activeElement
      dialog.showModal()
      const first = initialFocusId && document.getElementById(initialFocusId)
      first?.focus()
    } else if (!open && dialog.open) {
      dialog.close()
    }
  }, [open, initialFocusId])

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    function handleClose() {
      const target = returnFocusRef.current
      returnFocusRef.current = null
      if (target && document.contains(target)) target.focus()
      onClose()
    }
    dialog.addEventListener('close', handleClose)
    return () => dialog.removeEventListener('close', handleClose)
  }, [onClose])

  return (
    <dialog
      ref={ref}
      className={className}
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      onClick={closeOnBackdrop ? (event) => event.target === event.currentTarget && ref.current?.close() : undefined}
    >
      {open ? children : null}
    </dialog>
  )
}
