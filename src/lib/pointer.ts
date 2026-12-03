import { useEffect, useRef } from 'react'

/** Latest pointer in -1..1 screen space (y up), or null before the first event. First finger only. */
export function usePointer() {
  const pointer = useRef<{ x: number; y: number } | null>(null)

  useEffect(() => {
    const follow = (event: PointerEvent) => {
      // Dragging a tuning slider should not drag the lantern around.
      if (!event.isPrimary || (event.target as Element | null)?.closest?.('.panel')) return
      pointer.current = {
        x: (event.clientX / window.innerWidth) * 2 - 1,
        y: 1 - (event.clientY / window.innerHeight) * 2,
      }
    }
    window.addEventListener('pointermove', follow)
    window.addEventListener('pointerdown', follow)
    return () => {
      window.removeEventListener('pointermove', follow)
      window.removeEventListener('pointerdown', follow)
    }
  }, [])

  return pointer
}
