import { useGarages } from './garage'
import { usePro } from './queries'

/**
 * Pro of one's own or in any garage one is in. A garage joined just now says so before the
 * account is asked again, and there is no account to ask with no signal.
 */
export function useHasPro(): boolean {
  const pro = usePro()
  const garages = useGarages()
  return pro || garages.some((garage) => garage.pro)
}
