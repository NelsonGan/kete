import { useFocusEffect } from 'expo-router'
import { useCallback, useRef } from 'react'
import { track } from '@/lib/analytics'
import type { SetupStep } from './steps'

/**
 * Where somebody got to before signing in, which is where most of those who leave do.
 * Once a screen, when it is first in front: a link can put one under another unseen.
 */
export function useSetupStep(step: SetupStep | 'welcome', on = true): void {
  const said = useRef(false)
  useFocusEffect(
    useCallback(() => {
      if (!on || said.current) return
      said.current = true
      track('Setup Step', { step })
    }, [step, on]),
  )
}
