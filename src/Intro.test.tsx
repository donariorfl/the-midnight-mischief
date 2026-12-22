// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'

vi.hoisted(() => {
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    addEventListener() {},
    removeEventListener() {},
  })) as unknown as typeof window.matchMedia
})

import { Intro, STALL_MS } from './Intro'
import { getReadiness, loadEvents, resetLoading } from './lib/loadState'
import { SHADER_FRAMES } from './lib/readiness'
import { live } from './scene/ritualState'

beforeEach(() => {
  vi.useFakeTimers()
  resetLoading()
  live.entered = false
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

function makeReady() {
  act(() => {
    // Same events, in the order the real pipeline raises them.
    loadEvents.sceneMounted()
    loadEvents.compiled()
    for (let i = 0; i < SHADER_FRAMES; i++) loadEvents.frameDrawn()
  })
}

/** Lets the count arrive and the 100 hold run: each stage schedules the next, so time moves in steps. */
function settle() {
  for (let i = 0; i < 8; i++) act(() => vi.advanceTimersByTime(500))
}
test('shows the real percentage, and no landing while loading', () => {
  render(<Intro />)
  expect(screen.getByRole('progressbar').getAttribute('aria-valuetext')).toBe('0%')
  expect(screen.queryByRole('button', { name: 'Enter the experience' })).toBeNull()
  expect(getReadiness().shown).toBe(0)
})
test('shows the landing with the final copy only once everything is ready', () => {
  render(<Intro />)
  act(() => {
    loadEvents.assetsDone()
    loadEvents.sceneMounted()
    loadEvents.compiled()
  })
  // Warm-up frames still missing.
  expect(screen.queryByRole('button', { name: 'Enter the experience' })).toBeNull()
  act(() => {
    for (let i = 0; i < SHADER_FRAMES; i++) loadEvents.frameDrawn()
  })
  // Everything is really done, but the count still has to arrive: the landing waits for it.
  expect(screen.queryByRole('button', { name: 'Enter the experience' })).toBeNull()
  settle()
  expect(screen.getByRole('button', { name: 'Enter the experience' })).toBeTruthy()
  expect(screen.getByLabelText('WE MADE THE NAUGHTY LIST')).toBeTruthy()
  expect(screen.getByLabelText('GOOD THING THEY’RE ASLEEP')).toBeTruthy()
  expect(screen.getByRole('heading', { level: 1 }).getAttribute('aria-label')).toBe('The Midnight Mischief')
  expect(getReadiness().shown).toBe(1)
})
test('the finished 100 stays on screen for a beat before the landing appears', () => {
  render(<Intro />)
  act(() => {
    loadEvents.assetsDone()
    makeReady()
  })
  // Count has arrived but the hold is still running: 100 is visible, the landing is not.
  act(() => vi.advanceTimersByTime(2200))
  expect(screen.getByRole('progressbar').getAttribute('aria-valuetext')).toBe('100%')
  expect(screen.queryByRole('button', { name: 'Enter the experience' })).toBeNull()
  act(() => vi.advanceTimersByTime(1500))
  expect(screen.getByRole('button', { name: 'Enter the experience' })).toBeTruthy()
})
test('entering opens the globe to input, lifts the landing grade and leaves the page', () => {
  const { container } = render(<Intro />)
  act(() => {
    loadEvents.assetsDone()
    makeReady()
  })
  settle()
  expect(live.entered).toBe(false)
  fireEvent.click(screen.getByRole('button', { name: /enter the experience/i }))
  expect(live.entered).toBe(true)
  act(() => vi.advanceTimersByTime(2000))
  expect(container.textContent).toBe('')
})
test('starts at 0 even when everything is already done, and counts up without passing the truth', () => {
  render(<Intro />)
  act(() => {
    loadEvents.assetsDone()
    makeReady()
  })
  const value = () => Number(screen.getByRole('progressbar').getAttribute('aria-valuetext')!.replace('%', ''))
  expect(value()).toBe(0)
  act(() => vi.advanceTimersByTime(300))
  const early = value()
  expect(early).toBeGreaterThan(0)
  expect(early).toBeLessThan(60)
  act(() => vi.advanceTimersByTime(300))
  expect(value()).toBeGreaterThan(early)
})
test('reports a failure with a way to retry instead of waiting forever', () => {
  render(<Intro />)
  act(() => loadEvents.failed('/models/tanah.glb: HTTP 404'))
  expect(screen.getByText(/Loading failed/)).toBeTruthy()
  expect(screen.getByText('/models/tanah.glb: HTTP 404')).toBeTruthy()
  expect(screen.getByRole('button', { name: /reload/i })).toBeTruthy()
})
test('treats a long stretch without progress as a failure', () => {
  render(<Intro />)
  act(() => vi.advanceTimersByTime(STALL_MS + 10))
  expect(screen.getByText(/Loading failed/)).toBeTruthy()
})
test('does not open the globe to input before entering', () => {
  render(<Intro />)
  expect(live.entered).toBe(false)
})
