// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { LoadBoundary } from './LoadBoundary'

afterEach(cleanup)

const fallback = <p>Gagal memuat lembah. Coba muat ulang.</p>

function Broken(): never {
  throw new Error('model missing')
}

test('shows the message when loading fails', () => {
  const silence = vi.spyOn(console, 'error').mockImplementation(() => {})
  render(<LoadBoundary fallback={fallback}><Broken /></LoadBoundary>)
  expect(screen.getByText('Gagal memuat lembah. Coba muat ulang.')).toBeTruthy()
  silence.mockRestore()
})

test('renders healthy children untouched', () => {
  render(<LoadBoundary fallback={fallback}><p>lembah</p></LoadBoundary>)
  expect(screen.getByText('lembah')).toBeTruthy()
  expect(screen.queryByText('Gagal memuat lembah. Coba muat ulang.')).toBeNull()
})
