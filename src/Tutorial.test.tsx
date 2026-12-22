// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { InventoryButton } from './Inventory'
import { OrbHint } from './OrbHint'
import { SLIDE_MS, Tutorial, TUTORIAL_DELAY_MS } from './Tutorial'
import { resetTutorialCache, TUTORIAL_KEY, tutorialUi } from './lib/tutorial'
import { live } from './scene/ritualState'

vi.hoisted(() => {
  window.matchMedia = () => ({ matches: false }) as MediaQueryList
})

beforeEach(() => {
  vi.useFakeTimers()
  localStorage.clear()
  resetTutorialCache()
  HTMLDialogElement.prototype.showModal = function () { this.open = true }
  HTMLDialogElement.prototype.close = function () { this.open = false }
})

afterEach(() => {
  cleanup()
  tutorialUi.close()
  live.entered = false
  live.held = false
  vi.useRealTimers()
})

/** Each stage schedules the next (poll for Enter, then the delay), so time moves in small steps. */
const pass = (ms: number) => {
  for (let t = 0; t < ms; t += 250) act(() => vi.advanceTimersByTime(250))
}
const arrive = () => {
  live.entered = true
  pass(TUTORIAL_DELAY_MS + 800)
}

test('the walkthrough waits for Enter, shows once, and walks four steps', () => {
  render(<Tutorial />)
  pass(TUTORIAL_DELAY_MS + 600)
  expect(screen.queryByRole('dialog', { name: 'How to play' })).toBeNull()
  arrive()
  const dialog = screen.getByRole('dialog', { name: 'How to play' })
  expect(dialog).toBeInstanceOf(HTMLDialogElement)
  expect(screen.getByRole('heading', { name: 'Hold the glow' })).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Next' }))
  expect(screen.getByRole('heading', { name: 'Send in Benjamin' })).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Next' }))
  expect(screen.getByRole('heading', { name: 'Pull on the beat' })).toBeTruthy()
  expect(screen.getByText('Press Space when the pulse meets the ring.')).toBeTruthy()
  act(() => vi.advanceTimersByTime(SLIDE_MS + 50))
  fireEvent.click(screen.getByRole('button', { name: 'Next' }))
  expect(screen.getByRole('heading', { name: 'Perfect pulls, rarer loot' })).toBeTruthy()
  // Mid-change the old slide is still there, but out of the accessibility tree and inert.
  expect(document.querySelectorAll('.tutorial-slide').length).toBe(2)
  expect(document.querySelector('.tutorial-slide.is-out')!.hasAttribute('inert')).toBe(true)
  act(() => vi.advanceTimersByTime(SLIDE_MS + 50))
  expect(document.querySelectorAll('.tutorial-slide').length).toBe(1)
  expect(screen.getByLabelText('Rarities').textContent).toContain('Legendary')
  fireEvent.click(screen.getByRole('button', { name: 'Got it' }))
  act(() => vi.advanceTimersByTime(400))
  expect(dialog.isConnected).toBe(false)
  expect(localStorage.getItem(TUTORIAL_KEY)).toBe('1')
})

test('Space steps forward instead of reaching the valley, and Esc skips for good', () => {
  render(<Tutorial />)
  arrive()
  const space = new KeyboardEvent('keydown', { code: 'Space', bubbles: true, cancelable: true })
  const reached = vi.fn()
  window.addEventListener('keydown', reached)
  act(() => void window.dispatchEvent(space))
  window.removeEventListener('keydown', reached)
  expect(reached).not.toHaveBeenCalled()
  expect(space.defaultPrevented).toBe(true)
  expect(screen.getByRole('heading', { name: 'Send in Benjamin' })).toBeTruthy()
  fireEvent.keyDown(window, { code: 'Escape' })
  act(() => vi.advanceTimersByTime(400))
  expect(screen.queryByRole('dialog', { name: 'How to play' })).toBeNull()
  expect(localStorage.getItem(TUTORIAL_KEY)).toBe('1')
})

test('it does not come back once seen', () => {
  localStorage.setItem(TUTORIAL_KEY, '1')
  render(<Tutorial />)
  arrive()
  expect(screen.queryByRole('dialog', { name: 'How to play' })).toBeNull()
})

test('the hint under the glass shows only while the glass waits to be held', () => {
  localStorage.setItem(TUTORIAL_KEY, '1')
  const { container } = render(<OrbHint />)
  const hint = container.querySelector('.orb-hint') as HTMLElement
  expect(hint.dataset.show).toBe('false')
  live.entered = true
  live.orbShow = 1
  pass(750)
  expect(hint.dataset.show).toBe('true')
  live.held = true
  pass(500)
  expect(hint.dataset.show).toBe('false')
  live.orbShow = 0
})

test('the (?) beside Inventory shows the walkthrough again, from the first step, even once seen', () => {
  localStorage.setItem(TUTORIAL_KEY, '1')
  live.entered = true
  render(<><InventoryButton /><Tutorial /></>)
  pass(600)
  expect(screen.queryByRole('dialog', { name: 'How to play' })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'How to play' }))
  expect(screen.getByRole('heading', { name: 'Hold the glow' })).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Next' }))
  fireEvent.click(screen.getByRole('button', { name: 'Skip' }))
  pass(500)
  expect(screen.queryByRole('dialog', { name: 'How to play' })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'How to play' }))
  expect(screen.getByRole('heading', { name: 'Hold the glow' })).toBeTruthy()
})
