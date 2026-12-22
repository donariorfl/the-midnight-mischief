# Scene 2 prototype: the chimney

A playable desktop prototype of the second scene. Mechanics first; the rules that are not decided stay open.

## Flow

Scene 2 is previewed on its own for now: `/?scene=2`. The main preview (landing, hold, release) does NOT
lead into it; the valley ends at the lock exactly as before.

The transition is built and kept for later, switched off: with `/?dive=1` the light locking on a house makes
the camera dive toward it, soot closes over its window, and scene 2 opens; success or busted (placeholder
screens) then goes back to the valley. Nothing enters a chimney literally.

## Controls

| Input | Does |
|---|---|
| Move the mouse | Aim. Over a gift a ring appears on the floor. While hauling it moves your hands, and so the rope top. |
| Click | Throw the hook at the gift under the cursor. Empty floor misses: the hook comes back. |
| Hold the mouse or Space | Haul the rope in. Let go and the gift hangs and swings. |
| WASD or arrows | Same as the mouse for the hands. |
| 1-5 | Throw at a gift directly. |
| R / Esc | Restart / leave. |

## The mechanic

A pendulum (`src/lib/chimney.ts`, no rendering in it). The gift hangs from a rope whose top is in the player's
hands, which can move 0.62 m either way. Hauling shortens the rope at 0.85 m/s. The shaft's draught pushes the
gift; it is stronger higher up. Walls are at +-1.3 m, the two ledges poke in (0.14 and 0.10 m) and narrow the
free width over a short slope. A knock makes noise by how hard it is; sliding along a wall makes a little;
noise fades when quiet. Full is busted. Reaching 9.1 m is success. Every number is in `TUNING` and is a feel
knob, not a rule. Bots in the tests show a steady player gets out about every time and a passive one often
busts at higher difficulty.

## Debug entry (does not touch the main flow)

`/?scene=2` opens the chimney alone, with no valley, landing or loader. Extra parameters:
`&house=N` (house look and placeholder difficulty), `&gift=0..4` (throw at once), `&noise=0.9` (start noisy),
`&difficulty=1.3`, `&debug=1` (numbers panel, and the simulation stays real time on a slow machine).

## Placeholders and open decisions (nothing here is final)

- Success and busted screens are placeholders. What a gift is worth, a prize, a consolation card, a retry:
  not decided.
- One chimney for all houses. A house chooses the hearth colour and flicker (the 3D track's five presets,
  by house order) and a difficulty from 0.85 to 1.15. The mapping is a placeholder, not a rarity rule.
- The five gifts differ only in size against the walls so far (the shoebox is the widest).
- No sound yet. No owner. No chicken.
- Scene 2's files (about 8 MB, the shaft is 7.3 MB) are NOT in the loader's readiness. They load when the
  chimney opens, and are quietly prefetched a few seconds after Enter. The loader never claims them.
- The valley stops rendering while scene 2 is open, and starts again on return.
