import { useEffect, useState } from 'react'
import { live } from './scene/ritualState'

/** True once the landing has been left: before that the page has nothing to show over the valley. */
export function useEntered(): boolean {
  const [entered, setEntered] = useState(live.entered)
  useEffect(() => {
    if (entered) return
    const timer = setInterval(() => live.entered && setEntered(true), 250)
    return () => clearInterval(timer)
  }, [entered])
  return entered
}
