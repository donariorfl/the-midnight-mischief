// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest'
import {
  STORAGE_KEY,
  getInventory,
  inventoryUi,
  getInventoryUi,
  parseInventory,
  progress,
  recordWin,
  resetInventoryCache,
  withLoot,
} from './inventory'

beforeEach(() => {
  localStorage.clear()
  resetInventoryCache()
  inventoryUi.close()
})

describe('inventory', () => {
  it('starts empty and survives broken storage', () => {
    expect(getInventory()).toEqual({})
    expect(parseInventory('not json')).toEqual({})
    expect(parseInventory(null)).toEqual({})
    expect(parseInventory(JSON.stringify({ items: { 'chloe/eggs': 'lots', 'nobody/nothing': 3, 'chloe/jar': -1 } }))).toEqual({})
  })

  it('adds duplicates up and leaves the old object alone', () => {
    const a = withLoot({}, 'chloe/eggs')
    const b = withLoot(a, 'chloe/eggs')
    expect(a).toEqual({ 'chloe/eggs': 1 })
    expect(b).toEqual({ 'chloe/eggs': 2 })
    expect(withLoot(b, 'made/up')).toBe(b)
  })

  it('records a win once, however many times it is announced, and keeps it across a refresh', () => {
    const win = { item: 'eggs' }
    expect(recordWin(win, 'chloe', 'eggs')).toBe(1)
    expect(recordWin(win, 'chloe', 'eggs')).toBe(1)
    expect(recordWin({ item: 'eggs' }, 'chloe', 'eggs')).toBe(2)
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).items).toEqual({ 'chloe/eggs': 2 })
    resetInventoryCache()
    expect(getInventory()).toEqual({ 'chloe/eggs': 2 })
  })

  it('does not count an item that is not in the game', () => {
    expect(recordWin({}, 'chloe', 'dragon')).toBe(0)
    expect(getInventory()).toEqual({})
  })

  it('counts different items and reports progress', () => {
    recordWin({}, 'chloe', 'eggs')
    recordWin({}, 'chloe', 'jar')
    expect(progress(getInventory(), ['chloe/eggs', 'chloe/jar', 'chloe/pin'])).toEqual({ have: 2, total: 3 })
  })

  it('opens and closes', () => {
    inventoryUi.open()
    expect(getInventoryUi().open).toBe(true)
    inventoryUi.toggle()
    expect(getInventoryUi().open).toBe(false)
  })
})
