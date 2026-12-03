// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { Memuat } from './Memuat'

beforeEach(() => vi.useFakeTimers())
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

test('shows a label that does not look frozen while loading', () => {
  render(<Memuat active />)
  expect(screen.getByText('Loading the valley…')).toBeTruthy()
  expect(screen.queryByText(/%/)).toBeNull()
})
test('offers a reload when loading stalls', () => {
  render(<Memuat active />)
  act(() => vi.advanceTimersByTime(30_000))
  expect(screen.getByText('The valley failed to load. Try reloading.')).toBeTruthy()
})
test('renders nothing once loaded', () => {
  const { container } = render(<Memuat active={false} />)
  expect(container.textContent).toBe('')
})
