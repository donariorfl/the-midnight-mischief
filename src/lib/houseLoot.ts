import data from '../data/houseLoot.json'
import sizes from '../data/realSizes.json'
import { TIER_CURVE, type Tier as GameTier } from './rhythm'

export const TIERS = ['common', 'rare', 'epic', 'legendary'] as const
export type Tier = (typeof TIERS)[number]

/** `name` is what the player sees; `thing` is the plain name of the object, shown small beneath it. */
export type LootItem = { id: string; name: string; thing: string }

export type HouseProfile = {
  key: string
  name: string
  persona: string
  tiers: Record<Tier, LootItem[]>
}

const profiles = data as HouseProfile[]

/**
 * The windows in the valley are numbered 0..10 and the document lists eleven owners: window house N belongs to
 * owner N+1 of docs/house-personalities-and-loot.md. Anything outside that range has no profile.
 */
export function houseProfile(house: number): HouseProfile | null {
  return Number.isInteger(house) && house >= 0 && house < profiles.length ? profiles[house] : null
}

/** Silhouette image for one item of a house, or '' when the build does not include it. */
const thumbs = import.meta.glob('../assets/loot/*/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>
export function itemImage(houseKey: string, id: string): string {
  return thumbs[`../assets/loot/${houseKey}/${id}.webp`] ?? ''
}

/** Where the model of an item is, when this build has the 3D folder (otherwise there is none and the sack stays closed). */
const models = import.meta.glob('../../3d-design/web/models/loot/*/*.glb', { eager: true, query: '?url', import: 'default' }) as Record<string, string>
export function itemModel(houseKey: string, id: string): string | null {
  return models[`../../3d-design/web/models/loot/${houseKey}/${id}.glb`] ?? null
}

/** How many items each tier holds, for the rarity ladder. */
export function tierCounts(profile: HouseProfile): Record<Tier, number> {
  return Object.fromEntries(TIERS.map((t) => [t, profile.tiers[t].length])) as Record<Tier, number>
}

/** The tiers the game draws from for one house: the document's items for each rarity, picked at random inside a tier. */
export function houseTiers(house: number): GameTier[] | undefined {
  const profile = houseProfile(house)
  if (!profile) return undefined
  return TIER_CURVE.map((curve, i) => ({ ...curve, pool: profile.tiers[TIERS[i]].map((item) => item.id) }))
}

/** What the game drew (an item id) as the house's own entry, with its name; unknown ids come back as themselves. */
export function lootItem(house: number, id: string): LootItem & { image: string } {
  const profile = houseProfile(house)
  const found = profile && TIERS.flatMap((t) => profile.tiers[t]).find((item) => item.id === id)
  return { id, name: found?.name ?? id, thing: found?.thing ?? id, image: profile ? itemImage(profile.key, id) : '' }
}

/** The item's longest side in real life, in metres: the hen carries it at that size next to a hen of real size. */
export function realLongestM(houseKey: string, id: string): number | undefined {
  const cm = (sizes as Record<string, number>)[`${houseKey}/${id}`]
  return cm ? cm / 100 : undefined
}
