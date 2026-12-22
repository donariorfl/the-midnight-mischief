import { useLayoutEffect, useState } from 'react'

/** Keep the previous panel (and its data) mounted until its CSS fade finishes.
 * Reopening during a fade cancels removal so the transition can reverse. */
export function useExit<T>(value: T | null, duration = 240): T | null {
  const [previous, setPrevious] = useState(value)
  useLayoutEffect(() => {
    if (value !== null || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      setPrevious(value)
      return
    }
    if (previous === null) return
    const timer = window.setTimeout(() => setPrevious(null), duration)
    return () => window.clearTimeout(timer)
  }, [value, previous, duration])
  return value ?? previous
}
