// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { Inventory, InventoryButton } from './Inventory'
import { getInventory, inventoryUi, recordWin, resetInventoryCache } from './lib/inventory'
import { OutcomeCard } from './rooftop/OutcomeCard'
import { live } from './scene/ritualState'

vi.hoisted(() => {
  window.matchMedia = () => ({ matches: false }) as MediaQueryList
})

beforeEach(() => {
  vi.useFakeTimers()
  // jsdom has no browser top layer. Reflect its modal API on the open attribute.
  HTMLDialogElement.prototype.showModal = function () { this.open = true }
  HTMLDialogElement.prototype.close = function () { this.open = false }
})

afterEach(() => {
  cleanup()
  inventoryUi.close()
  live.entered = false
  vi.useRealTimers()
})

test('the loot card opens the inventory without retrying and stays available after Escape', () => {
  const retry = vi.fn()
  render(<>
    <Inventory />
    <OutcomeCard house={1} onRetry={retry} outcome={{ kind: 'win', result: {
      item: 'rabbit', tier: 1, tierName: 'Rare', G: 1, flawless: true, strays: 0, bestStacks: 8,
      counts: { perfect: 32, good: 0, late: 0, miss: 0 }, odds: [], grooveId: 'test',
    } }} />
  </>)
  const bag = screen.getByRole('button', { name: 'Inventory' })
  fireEvent.click(bag)
  const modal = screen.getByRole('dialog', { name: 'Inventory' })
  expect(modal).toBeInstanceOf(HTMLDialogElement)
  fireEvent.keyDown(window, { code: 'Escape' })
  expect(modal.dataset.closing).toBe('true')
  act(() => vi.advanceTimersByTime(300))
  expect(modal.isConnected).toBe(false)
  expect(retry).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: 'Go Again' }))
  expect(retry).toHaveBeenCalledTimes(1)
})

test('valley Inventory can reopen mid-fade and closes on a backdrop click', () => {
  live.entered = true
  render(<><InventoryButton /><Inventory /></>)
  fireEvent.click(screen.getByRole('button', { name: 'Inventory' }))
  const modal = screen.getByRole('dialog', { name: 'Inventory' })
  fireEvent.click(screen.getByRole('button', { name: /Close/ }))
  act(() => vi.advanceTimersByTime(80))
  fireEvent.keyDown(window, { code: 'KeyI' })
  act(() => vi.advanceTimersByTime(300))
  expect(modal.isConnected).toBe(true)
  expect(modal.dataset.closing).toBe('false')
  fireEvent.click(modal)
  act(() => vi.advanceTimersByTime(300))
  expect(modal.isConnected).toBe(false)
})

function holdTwoItems() {
  localStorage.clear()
  resetInventoryCache()
  recordWin({}, 'chloe', 'eggs')
  recordWin({}, 'chloe', 'jar')
  recordWin({}, 'chloe', 'jar')
}

test('the grid shows thumbnails only: no names, no question marks, a count only above one', () => {
  holdTwoItems()
  render(<Inventory />)
  act(() => inventoryUi.open())
  const modal = screen.getByRole('dialog', { name: 'Inventory' })
  expect(modal.textContent).not.toMatch(/\?\s*\?\s*\?/)
  expect(modal.textContent).not.toContain('Dozen Alibis')
  const counts = [...modal.querySelectorAll('.inv-count')].map((n) => n.textContent)
  expect(counts).toEqual(['×2'])
  // Held items are buttons with an accessible name; locked ones are not buttons at all.
  const eggs = modal.querySelector('[data-item="chloe/eggs"]') as HTMLButtonElement
  expect(eggs.tagName).toBe('BUTTON')
  expect(eggs.getAttribute('aria-label')).toMatch(/^.+, common\. Show details$/)
  expect(modal.querySelectorAll('button.inv-item').length).toBe(2)
  expect(modal.querySelectorAll('[role="img"][aria-label="Not found yet"]').length).toBeGreaterThan(100)
})

test('a held item opens its detail inside the dialog; it changes nothing and Esc steps back one layer at a time', () => {
  holdTwoItems()
  const retry = vi.fn()
  const before = JSON.stringify(getInventory())
  render(<>
    <Inventory />
    <button onClick={retry}>outside</button>
  </>)
  act(() => inventoryUi.open())
  const modal = screen.getByRole('dialog', { name: 'Inventory' })
  const jar = modal.querySelector('[data-item="chloe/jar"]') as HTMLButtonElement
  fireEvent.click(jar)
  const detail = modal.querySelector('.inv-detail') as HTMLElement
  // Inside the same dialog (so inside its top layer), carrying the name and the count.
  expect(detail).toBeTruthy()
  expect(detail.textContent).toContain('×2')
  expect(detail.querySelector('h2')!.textContent!.length).toBeGreaterThan(2)
  expect(modal.querySelector('.inventory-panel')!.hasAttribute('inert')).toBe(true)
  // Nothing was added or started by looking.
  expect(JSON.stringify(getInventory())).toBe(before)
  expect(retry).not.toHaveBeenCalled()
  // First Esc: the detail goes, the inventory stays.
  fireEvent.keyDown(window, { code: 'Escape' })
  act(() => vi.advanceTimersByTime(300))
  expect(modal.querySelector('.inv-detail')).toBeNull()
  expect(modal.isConnected).toBe(true)
  expect(modal.querySelector('.inventory-panel')!.hasAttribute('inert')).toBe(false)
  // Second Esc: the inventory.
  fireEvent.keyDown(window, { code: 'Escape' })
  act(() => vi.advanceTimersByTime(300))
  expect(modal.isConnected).toBe(false)
})

test('a locked item cannot be opened, and closing the inventory drops any open detail', () => {
  holdTwoItems()
  render(<Inventory />)
  act(() => inventoryUi.open())
  act(() => inventoryUi.showDetail('chloe/pin'))
  expect(document.querySelector('.inv-detail')).toBeNull()
  act(() => inventoryUi.showDetail('chloe/eggs'))
  expect(document.querySelector('.inv-detail')).not.toBeNull()
  act(() => inventoryUi.close())
  act(() => inventoryUi.open())
  act(() => vi.advanceTimersByTime(300))
  expect(document.querySelector('.inv-detail')).toBeNull()
})
