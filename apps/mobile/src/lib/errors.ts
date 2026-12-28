/**
 * Where a caught error goes. A seam with no native imports, so anything may
 * report one, and it is silent until something is listening.
 */
type Reporter = (error: unknown, context?: Record<string, string | number | boolean>) => void

let reporter: Reporter | null = null

export function setErrorReporter(next: Reporter | null): void {
  reporter = next
}

export const reportError: Reporter = (error, context) => {
  if (__DEV__) console.warn('[kete]', context ?? '', error)
  reporter?.(error, context)
}
