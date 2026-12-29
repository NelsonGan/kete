import { useRef } from 'react'

/** What a sheet was showing, kept while it slides away so it does not empty on the way down. */
export function useLast<T>(value: T | null): T | null {
  const last = useRef(value)
  if (value) last.current = value
  return value ?? last.current
}
