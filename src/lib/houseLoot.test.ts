import { describe, expect, it } from 'vitest'
import lootNames from '../data/lootNames.json'
import { HOUSES } from './houses'
import { houseProfile, houseTiers, itemImage, lootItem, realLongestM, TIERS, tierCounts } from './houseLoot'
import { tierOdds } from './rhythm'

describe('house profiles', () => {
  it('has a profile for every house in the valley', () => {
    for (const house of HOUSES) expect(houseProfile(house), `house ${house}`).not.toBeNull()
  })
  it('has no profile outside the valley', () => {
    expect(houseProfile(-1)).toBeNull()
    expect(houseProfile(11)).toBeNull()
    expect(houseProfile(1.5)).toBeNull()
  })
  it('lists 117 items, four tiers each, every one with a silhouette image', () => {
    let total = 0
    for (const house of HOUSES) {
      const profile = houseProfile(house)!
      expect(profile.persona.length).toBeGreaterThan(20)
      expect(Object.keys(profile.tiers)).toEqual([...TIERS])
      for (const tier of TIERS) {
        expect(profile.tiers[tier].length, `${profile.name} ${tier}`).toBeGreaterThan(0)
        for (const { id } of profile.tiers[tier]) {
          total++
          expect(itemImage(profile.key, id), `${profile.key}/${id}`).not.toBe('')
          const m = realLongestM(profile.key, id)
          expect(m, `size of ${profile.key}/${id}`).toBeGreaterThan(0.03)
          expect(m!).toBeLessThan(1)
        }
      }
    }
    expect(total).toBe(117)
  })
  it('counts items per tier', () => {
    const chloe = houseProfile(0)!
    expect(tierCounts(chloe)).toEqual({ common: 4, rare: 3, epic: 3, legendary: 2 })
  })
})

describe('what the game draws from', () => {
  it('gives the drawn house its own items in four tiers', () => {
    for (const house of HOUSES) {
      const tiers = houseTiers(house)!
      const profile = houseProfile(house)!
      expect(tiers.map((t) => t.name)).toEqual(['Common', 'Rare', 'Epic', 'Legendary'])
      expect(tiers.map((t) => t.pool)).toEqual(TIERS.map((t) => profile.tiers[t].map((i) => i.id)))
    }
    expect(houseTiers(-1)).toBeUndefined()
  })
  it('names items and finds their picture', () => {
    expect(lootItem(0, 'eggs')).toMatchObject({ name: 'Sunny-Side Egg Tray', thing: 'Egg Tray' })
    expect(lootItem(0, 'eggs').image).not.toBe('')
    expect(lootItem(0, 'nope').name).toBe('nope')
  })
  it('keeps reward names in sync and unique even for the same prop in different houses', () => {
    const seen = new Set<string>()
    const names: Record<string, string> = lootNames
    for (const h of HOUSES) {
      const profile = houseProfile(h)!
      for (const tier of TIERS) {
        for (const item of profile.tiers[tier]) {
          const key = `${profile.key}/${item.id}`
          expect(item.name, key).toBe(names[key])
          const title = item.name.trim().toLowerCase()
          expect(title, key).not.toBe('')
          expect(title, key).not.toBe(item.thing.toLowerCase())
          expect(seen.has(title), key).toBe(false)
          seen.add(title)
        }
      }
    }
    expect(seen.size).toBe(Object.keys(names).length)
  })
  it('keeps the odds neither easy nor hard, and no tier impossible', () => {
    const tiers = houseTiers(0)!
    const casual = tierOdds(0.62, tiers)
    const average = tierOdds(0.82, tiers)
    const perfect = tierOdds(1, tiers, true)
    expect(casual[0]).toBeGreaterThan(0.45)
    expect(casual[3]).toBeLessThan(0.06)
    expect(average[3]).toBeGreaterThan(0.05)
    expect(average[3]).toBeLessThan(0.12)
    expect(perfect[3]).toBeGreaterThan(0.15)
    expect(perfect[3]).toBeLessThan(0.28)
    expect(perfect[0]).toBeGreaterThan(0.1)
    for (const odds of [casual, average, perfect]) for (const p of odds) expect(p).toBeGreaterThan(0.01)
  })
})
