import { useEffect, useState } from 'react'
import { useTutorialUi } from './lib/tutorial'
import { useStage } from './lib/stage'
import { live } from './scene/ritualState'
import { useEntered } from './useEntered'
import './tutorial.css'

/**
 * A small, faint line under the glass: how to play, said once more for anyone who skipped the walkthrough. It is
 * only there while the glass is waiting to be held, and it steps aside the moment it is.
 */
export function OrbHint() {
  const entered = useEntered()
  const stage = useStage()
  const { open: tutorialOpen } = useTutorialUi()
  const [idle, setIdle] = useState(false)

  useEffect(() => {
    if (!entered) return
    const timer = setInterval(() => setIdle(!live.held && live.ritual.phase === 'idle' && live.orbShow > 0.9), 150)
    return () => clearInterval(timer)
  }, [entered])

  const show = entered && idle && stage.stage === 'valley' && !tutorialOpen
  return (
    <p className="orb-hint" data-show={show} aria-hidden={!show}>
      Hold &amp; release
    </p>
  )
}
