import type { ComponentPropsWithRef } from 'react'
import './intro.css'

/**
 * The button's hover, character by character: every letter slides up out of a mask while a copy of it
 * (its own text-shadow, offset one row down) slides into its place, each a hair after the one before, and
 * back down on leave. The white fill also draws in from its edges while the outer border stays put.
 * Keyboard focus does the same. Timing and easing follow the reference button; colours and type are ours.
 */
export function Cta({
  children,
  className = '',
  ...props
}: { children: string; className?: string } & Omit<ComponentPropsWithRef<'button'>, 'children' | 'className'>) {
  return (
    <button type="button" className={`cta ${className}`} aria-label={children} {...props}>
      <span className="cta-fill">
        <span className="cta-text" aria-hidden="true">
          {[...children].map((letter, i) => (
            <span key={i} style={{ transitionDelay: `${(i * 0.01).toFixed(2)}s` }}>
              {letter}
            </span>
          ))}
        </span>
      </span>
    </button>
  )
}
