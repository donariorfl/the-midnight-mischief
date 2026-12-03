import { DoubleSide, Texture } from 'three'
import { expect, test } from 'vitest'
import { groundMaterial, type Maps, snowyMaterial } from './materials'

const set = { color: new Texture(), normal: new Texture(), rough: new Texture() }
const maps: Maps = { kerikil: set, dinding0: set, dinding1: set, atap: set }

// Half-buried rocks leak a bright line past their foot if only back faces cast shadows.
test('everything that casts shadows casts them with both faces', () => {
  expect(groundMaterial(maps, new Texture(), new Texture(), { value: null as never }).shadowSide).toBe(DoubleSide)
  expect(snowyMaterial(maps, {}, { from: 0.4, to: 0.9 }).shadowSide).toBe(DoubleSide)
})
