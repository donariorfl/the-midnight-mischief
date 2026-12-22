// Builds src/data/houseLoot.json and copies the item silhouettes' source thumbnails into src/assets/loot.
// Inputs: docs/house-personalities-and-loot.md (owner order + persona) and the 3D catalogue in 3d-design/web.
// Run from the repo root: node scripts/gen-house-loot.mjs
import fs from 'node:fs'
import path from 'node:path'

const doc = fs.readFileSync('docs/house-personalities-and-loot.md', 'utf8')
const catalogue = JSON.parse(fs.readFileSync('3d-design/web/loot_collection.json', 'utf8'))
// Display names: the 3D viewer's own list, so the game and the viewer agree; anything not listed is its id in Title Case.
const html = fs.readFileSync('3d-design/viewer/collection.html', 'utf8')
const names = new Function(`return ${html.match(/const names=(\{[^\n]*\})\n/)[1]}`)()
const title = (s) => s.replaceAll('_', ' ').replace(/\b\w/g, (c) => c.toUpperCase())
const nameOf = (house, id) => (house === 'benny' && id === 'keyboard' ? 'Mini Keyboard' : names[id] || title(id))
// Owner-specific keys keep similar props in different houses distinct.
// The plain name above stays as `thing`, a small caption saying what the object really is.
const wit = JSON.parse(fs.readFileSync('src/data/lootNames.json', 'utf8'))
const witOf = (house, id) => {
  const key = `${house}/${id}`
  const name = wit[key]?.trim()
  if (!name) throw new Error(`Missing loot name for ${key}`)
  return name
}
const TIERS = ['common', 'rare', 'epic', 'legendary']

const owners = [...doc.matchAll(/^## \d+\. (\w+)\s*\n\n([^\n]+)/gm)].map((m) => ({ key: m[1].toLowerCase(), name: m[1], persona: m[2].trim() }))
if (owners.length !== 11) throw new Error(`expected 11 owners, found ${owners.length}`)

const houses = owners.map((owner) => {
  const items = catalogue.filter((e) => e.house === owner.key)
  const tiers = Object.fromEntries(TIERS.map((t) => [t, items.filter((e) => e.tier === t).map((e) => ({ id: e.id, name: witOf(owner.key, e.id), thing: nameOf(owner.key, e.id) }))]))
  for (const e of items) {
    const from = `3d-design/web/loot_thumbs/${owner.key}/${e.id}.webp`
    const to = `src/assets/loot/${owner.key}/${e.id}.webp`
    fs.mkdirSync(path.dirname(to), { recursive: true })
    fs.copyFileSync(from, to)
  }
  return { ...owner, tiers }
})
fs.writeFileSync('src/data/houseLoot.json', JSON.stringify(houses, null, 1) + '\n')
console.log('houses', houses.length, 'items', houses.reduce((n, h) => n + Object.values(h.tiers).flat().length, 0))
