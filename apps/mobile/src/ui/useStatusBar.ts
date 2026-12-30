import { useFocusEffect } from 'expo-router'
import { setStatusBarStyle } from 'expo-status-bar'
import { useCallback } from 'react'

/**
 * The clock and the battery in a colour that shows on this screen. Set each time the
 * screen comes to the front: with a `<StatusBar>` on every one, the last to be mounted
 * decides for them all, and tabs stay mounted.
 */
export function useStatusBar(dark: boolean): void {
  useFocusEffect(
    useCallback(() => {
      setStatusBarStyle(dark ? 'light' : 'dark')
    }, [dark]),
  )
}
