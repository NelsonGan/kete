import { useEffect } from 'react'
import { track } from '@/lib/analytics'
import type { SetupStep } from './steps'

/** Where somebody got to before signing in, which is where most of those who leave do. */
export function useSetupStep(step: SetupStep | 'welcome', on = true): void {
  useEffect(() => {
    if (on) track('Setup Step', { step })
  }, [step, on])
}
