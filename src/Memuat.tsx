import { useEffect, useState } from 'react'

const STALL_MS = 30_000

/** No percentage: the loader counts files, so a single model sits at 0% for the whole download. */
export function Memuat({ active }: { active: boolean }) {
  const [stalled, setStalled] = useState(false)

  useEffect(() => {
    if (!active) {
      setStalled(false)
      return
    }
    const timer = setTimeout(() => setStalled(true), STALL_MS)
    return () => clearTimeout(timer)
  }, [active])

  if (!active) return null
  return <p className="notice">{stalled ? 'The valley failed to load. Try reloading.' : 'Loading the valley…'}</p>
}
