'use client'

import { useEffect, useState } from 'react'
import { useAlpha } from '@/hooks/useAlpha'
import { hasSignedInHint } from '@/lib/pass-plan-account'

/**
 * Whether this visitor can use a members' feature at this stage (src/lib/course-list.js): Beta is
 * for every signed-in member, Alpha for the alpha group. It only decides what's shown: the API
 * checks the session itself.
 * @param {import('@/lib/course-list').Stage} stage
 * @returns {boolean | null} null until known
 */
export function useStageAccess(stage) {
  const alpha = useAlpha()
  const [signedIn, setSignedIn] = useState(null)
  useEffect(() => setSignedIn(hasSignedInHint()), [])
  return stage === 'alpha' ? alpha : signedIn
}
