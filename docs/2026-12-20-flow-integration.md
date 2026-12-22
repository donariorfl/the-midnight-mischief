# Loader to rooftop: the whole flow in one app

Status: integrated in the working tree, not committed, not pushed. Nothing in it is final design.

## The flow

1. **Loader.** `startLoading({ rooftop: true })` (main.tsx) downloads the valley manifest and, in parallel, loads the rooftop
   module and downloads the rooftop's own files (`ASSET_URLS`, 9 files, about 5.7 MB). Progress is real bytes. After the files
   are cached the rooftop is built behind the loader (renderer, composer, shader programs, one frame drawn). The bar only
   reaches 100% when the valley scene is mounted and compiled, the warm-up frames are drawn AND the rooftop is built
   (`Readiness.rooftop` is `off | pending | ready`; weights: files 50%, valley scene 20%, valley shaders 15%, rooftop 15%).
   Any failure (a file, the module, the build) shows the loader's failure state with the real reason and never reaches ready.
2. **Landing, Enter, hold and release.** Unchanged. Space only drives the ritual while the stage is `valley`.
3. **House lock to the dive.** The dive (Terjun/DiveVeil/Kamera) is now ON by default (`?dive=0` turns it off). When the dive
   ends the stage becomes `chimney` (the stage name is kept) and the rooftop opens.
4. **Rooftop.** `src/rooftop/Rooftop.tsx` shows the pre-built scene, mounts the one-button groove game, and shows a Back
   button, the house number and a deploy cue. The old chimney claw is no longer in the flow (it stays reachable only at `?scene=2`).
5. **Win / lose / retry / back.** Unchanged game rules (new random groove per deploy, strain, no guaranteed rarity). After a
   win or a loss a press starts a new groove. Esc or Back returns to the valley: the game and its listeners are unmounted, the
   ritual is reset to idle (so the old lock cannot trigger another dive), and the camera glides back out.

## Decisions

- **Scene hosting.** `3d-design/midnight/main.js` is now a factory, `createRooftop({container, search, external, autostart})`,
  returning `{host, canvas, start, stop, dispose}`; it also exports `ASSETS`/`ASSET_URLS` (written as `new URL(..., import.meta.url)`
  literals so dev and production builds both resolve them). The standalone preview page still works (index.html calls the factory
  with `standalone:true`); `?rhythmHost`, `?t=`, `?auto` etc. behave as before. Render code was not touched.
- **No listeners when hidden.** The scene binds its window listeners only while running and unbinds on stop; the game's
  listeners exist only while the rooftop is open. Measured: window/document listener counts are identical before and after
  two full valley, rooftop, back cycles.
- **One renderer at a time.** The valley canvas stops (`frameloop: never`) and the rooftop loop starts on open, and the reverse
  on leave. Measured draw calls per second: landing valley 5165 / rooftop 0; rooftop open valley 0 / rooftop 10534; back in the valley 5820 / 0.
- **Safe against uncommitted work.** The app does not import the scene by name. `import.meta.glob` finds it if `3d-design/midnight/main.js`
  exists and yields nothing otherwise, so a checkout without that folder still builds and the loader says "The rooftop scene is not part
  of this build." instead of claiming ready. The app only reads the scene's files. My edits to 3d-design are limited to `midnight/main.js`
  (wrapped in the factory) and `midnight/index.html` (one script line); the original is the diff base for the design agent.
- **Honesty about rewards.** There is still no real loot pool. The win card says the draw uses placeholder odds and items and that the
  pocket watch in the scene is a fixed prop, not the result. The house only changes the label; it does not change odds or patterns.

## Tests

`npm test` (204), `tsc`, `npm run build` all pass. Headless Chrome, cold load to rooftop (see report): loader readiness sampled
(monotone, never 100% before the rooftop is ready), Enter, hold 3.3 s, release, lock, dive, rooftop, deploy, pause (hidden tab freezes the
game clock and resume gives the READY beat), win (flawless bot, placeholder card), retry (new groove), lose (idle, "The hen slipped"), retry,
Esc back, no re-dive, second round, Back button (its pointerdown does not press the game). Blocked rooftop model, blocked rooftop module and
blocked valley model each end in the loader's failure state with the real reason. `?scene=2`, `?scene=rhythm` and the standalone rooftop page
(with and without `?rhythmHost`, and `?t=`) still load without console errors.

## Known gaps

- The dev server serves `3d-design` files from outside `public/`; the production build bundles them (hashed) because the factory uses literal
  `new URL`. A real release still needs the asset/licence decision (the hen is CC BY and marked not approved for public distribution).
- The rooftop is built at load time, which costs about 5.7 MB and a second WebGL context in memory for the whole session.
- Rooftop sound starts on the first press (browser autoplay rules); there is no ambience in the valley or on the rooftop before it.
- The dive lands on the rooftop for every house alike; house-specific looks or loot do not exist yet.

## House profile after the draw (2026-12-21)

After the dive the rooftop opens on a profile panel instead of going straight to the game: the owner's name and persona, then the items the house can hold as silhouettes, grouped by rarity (Common, Rare, Epic, Legendary, with counts). Start with Space, Enter or the button; Esc or Back returns to the valley. The game mounts only after Start, so nothing is judged while the panel is up. Input is ignored for 700 ms so the press that locked the house cannot skip it.

- Data: `src/data/houseLoot.json` (owners, persona, item ids per tier) and `src/assets/loot/<owner>/<item>.webp`, generated by `node scripts/gen-house-loot.mjs` from `docs/house-personalities-and-loot.md` and the 3D catalogue (needs the `3d-design/` folder, so run it only when the loot list changes). The generated files are committed so a checkout without `3d-design/` still builds.
- Mapping: valley house id N (0..10) is owner N+1 of the document. The windows carry no owner names, so this is an assumption; change `houseProfile` in `src/lib/houseLoot.ts` if the order should differ.
- Silhouettes are the catalogue thumbnails drawn as a flat shape with CSS filters, so no item is revealed. Names are not shown.
- No odds are shown. The panel only lists what a house can hold.
- Winning now draws a real item: the tier first (odds below), then one item at random from that tier of the drawn house. The win card shows the rarity, the item's picture and its name. The hen carries what was won, and it is not seen until the prize is known: while the haul is played the scene stands still at the start of its reveal and the hen stays out of sight (only the rope goes down into the dark shaft); once the last pull is judged and the prize drawn, a short pause (0.7 s, longer if the model is still loading, at most 2.5 s) and the hen comes out of the chimney already holding it, so nothing is swapped in front of the player. The game sends `conceal` in each frame, the scene (`3d-design/midnight/main.js`) hides the hen while it is true, and `host.setLoot` loads the model meanwhile; `host.lootPending` lets the game wait for it. The standalone scene page still carries the watch. Items are shown at real-life size next to a hen of real size (about 40 cm): the longest side of each item is in `src/data/realSizes.json` (my estimates, in cm; the golden keycap and the ring are raised to 3.5 cm so they stay visible). The item hangs from the middle of its top edge. The feet are placed apart in proportion to its width, each foot is lowered or raised to the surface right under it (a ray is dropped through each foot), and the toes close less around thick things; tall or flat things that were modelled lying down are stood up facing the camera. All 117 as carried: `3d-design/viewer/carry.html`. The 117 models are bundled into the build (about 33 MB, internal use), and only the won one is fetched at runtime. A failed load keeps the sack and logs a warning; the card still names the item.
- Odds (`TIER_CURVE` in `src/lib/rhythm.ts`), tuned with simulated players over 300 random grooves each; no tier is ever impossible, and a failed run still gives nothing:

| Player | Common | Rare | Epic | Legendary |
|---|---|---|---|---|
| Casual (about 62% score) | 57% | 28% | 12% | 3% |
| Average (about 82%) | 35% | 33% | 22% | 9% |
| Skilled (about 94%) | 23% | 32% | 28% | 16% |
| Perfect run | 18% | 31% | 31% | 20% |

These are my own numbers, to be adjusted after real people play.
- The loot thumbnails come from our own models (CC0 textures, Starry Night public-domain reproduction). The hen asset licence question in this document is unchanged.

## Globe and prize reveal tweaks (2026-12-22)

- The snow globe in the valley now holds a few glowing orbs (`src/scene/Orbs.tsx`) instead of the gift box.
- The prize is revealed by the hen coming out of the chimney holding it (see above), instead of the old sack opening on screen.
- Drumsticks and cymbals were recomposed (`models_v5.py`): the sticks lie one on the other and the two cymbals are clapped together like a hi-hat, so the feet have something to stand on.
- Later the same day: the globe holds one orb of light (not several coloured spheres). The dive after the house draw is a slower, shorter push-in (half the way to the house) while the picture blurs like after the release (`dive` in `Lensa.tsx`) and goes dark (`DiveVeil.tsx`); the dark then lifts from the rooftop and the house profile fades in about 1.7 s later. The landing page's button (`src/Cta.tsx`) is now the one button used on the rooftop (Back, Start) and in the old chimney prototype. The profile panel uses the landing's type, white lines and red glow. The groove label and tick strip at the bottom of the rooftop game are gone (only the strain hairline stays).
- After a heist the outcome shows in a full-height panel on the right (`OutcomeCard.tsx`, the profile's style): rarity, the item's picture, its name, who it was lifted from, and a retry button ("Pull another heist", or "Try another rope" after a slip; Space does the same). No score or groove is shown. The scene slides its picture left by a fifth of the width (`SceneFrame.inset`, eased in `main.js`) so the hen stays visible beside the panel.
- Fixed: a press of the rhythm button between the prize being drawn and the result being shown could restart the run (the hen vanished and the scene went back to the start). A run now restarts only after its outcome has been shown, and a click leaves restarting to the button.
