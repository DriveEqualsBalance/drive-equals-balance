'use client'

import { useCallback, useEffect, useState } from 'react'

/**
 * Move focus after React has committed the DOM that a state change produced (the same pattern as
 * `focusRequest` in TestPlanner.jsx). `requestFocus('field-id', { select: true })`.
 */
export function useFocusRequest() {
  const [request, setRequest] = useState(null)

  useEffect(() => {
    if (!request) return
    setRequest(null)
    const el = document.getElementById(request.id)
    if (!el) return
    el.focus({ preventScroll: true })
    if (request.select && typeof el.select === 'function') el.select()
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' })
  }, [request])

  return useCallback((id, options = {}) => setRequest({ id, ...options }), [])
}
