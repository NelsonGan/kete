import NetInfo from '@react-native-community/netinfo'
import { focusManager, onlineManager } from '@tanstack/react-query'
import { useSyncExternalStore } from 'react'
import { AppState } from 'react-native'

/**
 * Tells react-query when there is a connection and when the app is in front,
 * neither of which it can find out by itself on a phone.
 */
export function watchConnection(): void {
  onlineManager.setEventListener((setOnline) =>
    NetInfo.addEventListener((state) => {
      // Null until the first check has come back, which is not the same as offline.
      setOnline(Boolean(state.isConnected) && state.isInternetReachable !== false)
    }),
  )
  AppState.addEventListener('change', (state) => focusManager.setFocused(state === 'active'))
}

const subscribe = (listener: () => void) => onlineManager.subscribe(listener)
export const isOnline = () => onlineManager.isOnline()
export const useOnline = (): boolean => useSyncExternalStore(subscribe, isOnline)
