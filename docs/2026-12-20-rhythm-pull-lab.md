# Rhythm pull lab (standalone prototype)

Open `/?scene=rhythm`. It is separate from the valley and from scene 2, and is not reachable from the main flow.
Its only purpose is to let the feel be judged before any scene is wired to it.

## What it is

Pulses travel down two ropes from a knot toward two gloves. A ring closes on each glove as its next pulse
arrives (so it can be anticipated). Pull when the pulse meets the ring. Timing is judged Perfect, Good, Late or
Miss. Stacks (Groove) climb on Perfect and Good and drop one on a miss. The score G, the whole run's timing,
sets the odds of each rarity tier. A perfect run gives the best chance of the top tier, never a guarantee.

## How to try

- Control: ONE button. Space, Enter or a click behave the same. The challenge is the timing and the pattern, not which
  hand. (A two-hand experiment remains behind `?mode=two`; it is not the chosen control.) Pick Steady or Varied (quick
  pairs, off-beats, long heaves you hold).
- Sliders: tempo, how early a pulse can be read, volume of master / metronome click / hit sounds, input latency.
- "Measure my latency": tap along to eight clicks; it fills the latency slider.
- "Watch a ... bot": a bot of that skill plays through the same input path, to see and hear the song.
- P or Esc pauses. Nothing is judged while paused, and the clock continues from the same moment after a short READY.
- Query parameters: `&debug=1` (exposes `window.__rhythm`), `&mode=one|two`, `&pattern=steady|varied`,
  `&autostart=1&bot=average`, `&noaudio=1` (forces the visual-only fallback).

## Scoring and odds (all placeholders)

- Per note: Perfect 1, Good 0.6, Late 0.25, Miss 0. The last phrase counts double. Each phrase forgives its first miss
  (stack kept, the note still scores as Late). A press with no note near it ("off beat") costs a stack and a little
  score, so mashing does not pay. A hold let go early is cut to Late.
- G = points / total weight, from 0 to 1. Windows (placeholder): Perfect +-45 ms, Good +-95 ms, Late +-150 ms.
- Odds: weight of a tier = base * e^(k * x), with x from 0 (G at or below 40%) to 1 (G of 100%), then normalised.
  Defaults: Common 60 / -1.6, Uncommon 28 / -0.4, Rare 9 / 1.2, Legendary 3 / 2.4, plus an optional Flawless bonus
  on the top two tiers. Every tier stays possible at every score. Editable in the menu.
- The draw: one random roll with those odds picks the tier, then a random pick from that tier's placeholder pool.
  Item names are placeholders ("Placeholder C1" ...). No story, no prize, no failure rule, no noise, no owner.

## Sound

Synthesised in the browser, with NO melody and no pitched musical notes. Everything is filtered noise plus a very short
low thump: a dry wooden tick for the metronome (the count-in tugs duller and longer), a soft thud on each beat, a shaker
on the off-beat, and rope sounds. A pull that lands is a rope snap (Perfect crisp, Good softer), a late one a scuff, a miss
a slack flap. As the Groove stacks rise, more percussion and a rope creak are added; no chord, scale or tune is ever
played. Volumes: master, metronome tick, hit sounds. Checked offline: the strongest spectral peak stands about 9 dB
(median) above its neighbours, like noise, where a sine stands 86 dB and a three-note chord 54 dB.
The audio clock is the single source of time; a plain timer replaces it, with the same visuals, if audio is unavailable.
The song pauses when the tab goes hidden or loses focus.

## Code

- `src/lib/rhythm.ts`: charts, judging, scoring, odds, draw, bots. Pure, with tests.
- `src/rhythm/clock.ts`: audio / timer / song clocks, pausing.
- `src/rhythm/audio.ts`: the synth. `src/rhythm/Run.ts`: input, scheduling, drawing. `src/rhythm/Lab.tsx`: menus and result.

## Not decided (do not read any of this as agreed)

The patterns and pull variants, tier count and names, weights, Flawless bonus, pity,
an assist mode, the length of the song, the music, and how the story explains the odds.
