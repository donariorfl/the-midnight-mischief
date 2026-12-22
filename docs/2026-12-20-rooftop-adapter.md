# One-button rhythm game on the rooftop scene

Location: `src/rooftop/` (game, contract, overlay, mount) and `src/lib/rhythm.ts` (rules). Nothing in `3d-design/` is edited.
Spike A: ten strokes on the scene's existing timeline. Not decided: ten notes, the ready gate, hand alternation, the odds and
item names (placeholders), any hold, any failure rule.

## Use

From the scene's page opened with `?rhythmHost` (so `window.rooftop` exists):

    import { mountRooftopGame } from '../../src/rooftop/mount.ts'
    mountRooftopGame(window.rooftop)

The first press (Space, Enter or a click, all the same single button) starts the run and is the deploy: it is not judged.
Every press after that is judged. After the reveal a card shows the placeholder result; a press 1.2 s later starts again.

## What the game calls on the scene (`src/rooftop/contract.ts`)

- `window.rooftop.setFrame({ sceneTime, clock, strokes })` every frame, with the whole history of strokes
  `{ start, distance, length, hand: 'L' | 'R', quality: 'perfect' | 'good' | 'late' | 'miss' }`.
  `start` and `clock` are on the gameplay clock; `distance` shares add up to 1 (the scene's ten existing distances);
  `length` is 0.4 s.
- `window.rooftop.getInfo()`: `handsScreen` and `knotScreen` (NDC, y up) for the overlay, assuming the canvas fills the window.
- `window.rooftop.timing`: `signals`, `wait`, `finish`, `end`.

## Time

`clock` runs on, steadily. `sceneTime` is the clock with no gate (the default), so the scene plays as it always did. With
the optional ready gate it is held still before the count-in until the first press, then goes on from the same value:
it never jumps. Pausing (tab hidden or focus lost) freezes both; nothing is judged while paused. Frames keep going until
`timing.end` so the reveal plays out.

## Notes and strokes

- Ten notes at `wait + i * b`, where `b` is the spacing of the scene's two tugs (0.56 s). The count-in is the scene's tugs
  with two earlier ones. A press makes stroke `i` at the moment of the press (never closer than 0.22 s to the one before);
  a note nobody pulled for makes a `miss` stroke when its window passes, so the climb is always the same and the hen
  always reaches the top. Quality changes the motion, never the distance.
- Presses before the first note is near (the deploy, the descent, the count-in) are ignored and are not strays.

## Sound

`src/rhythm/audio.ts`: non-melodic (noise-based ticks, thud, shaker, rope snap and scuff). A test guards that no pitched
oscillator type is used.

## Tests

`src/rooftop/game.test.ts` (fake host and fake clock): chart from the scene's timing, valid complete frames with no jumps,
perfect / late / never-pulling players, deploy and early presses ignored, mashing, minimum gap, latency, the gate with no
jump, pause, determinism, sound scheduling, NDC conversion, non-melodic guard.
Headless check on the real scene: open `http://127.0.0.1:5276/midnight/?rhythmHost`, import `mount.ts` through `/@fs/...`,
press Space to deploy, press near each note.

## Update: a longer, different groove every run, and a way to lose

Placeholders, not decisions: the length, the pattern pieces, the strain numbers.

- **A new groove on every deploy** (`src/rooftop/groove.ts`), from a fresh seed (`?seed=N` or the `seed` option fixes it for tests).
  Four 8-beat phrases: a steady first one, two drawn from steady / syncopated / burst / breather (never the same twice in a
  row), and a busy finale. Cells: a pull on the beat, a rest, two quick pulls, a pull between beats (syncopation), and rare
  triplets (at most three, never together). Guards: starts and ends on a pull on the beat, no three rests in a row, no more
  than three quick pairs in a row, no two pulls closer than a third of a beat. About 26-48 pulls, 17.4 s of pulling at the
  scene's 0.56 s beat (it was 5 s). 300 seeds gave 300 different patterns.
- **Readable:** pulses travel the rope ahead of time, with the beat grid dim on the rope so rests, off-beats and runs read
  against it; a strip at the top shows the whole groove (phrase marks, every pull, coloured as it is judged) with its id and
  shape ("Groove 945C - 30 pulls - steady > syncopated > steady > finale").
- **Strain** (`src/rooftop/strain.ts`): a miss adds 0.22 (0.10 if the phrase's free pass forgives it), a stray press adds 0.10;
  a Perfect takes off 0.12, a Good 0.10, a Late 0.04. At 1.0 the hen slips. The last four pulls can no longer lose the run
  (the hen is already coming up). Bots: casual 98.5% win, average and skilled 100%, a player who misses 25% wins 86%, 35% wins
  56%, 50% wins 12%; mashing and never pulling always lose (never pulling loses after the fifth note, about 2-4.5 s in).
  Break-even is about a third of the pulls missed.
- **Failure:** explicit and with no reward. The hen sinks back (every stroke's share of the climb shrinks together over 2.4 s;
  the scene needs no change for this), the scene time stops and never goes into the reveal, the card reads "The hen slipped.
  It was not pulled up. No reward." with the groove id and how many pulls were judged, and a press after 1.2 s tries again
  with a new groove. Pausing is safe during it (a hidden tab freezes the sinking). The rarity odds are untouched: a perfect run
  still gives the best chance, never a guarantee, and a failed run never draws.
- **Scene time** (`src/rooftop/timeline.ts`): the scene waits at 9.52 (as it does while it waits for a press) through the body
  of the haul, eases up to 13.1 over 6 s with continuous speed, then plays in real time so the last pulls and the reveal happen
  as designed. Never backwards, never faster than real time.
- Optional frame field `strain` (0..1) is sent for a scene that wants limp or slack motion that builds with misses.

## Update: dark, low-key look and sound

Overlay (`src/rooftop/overlay.ts`): no glow and no bars. Beat knots are small, rope-coloured dots on the line from the
hen's knot to the glove, fading in as they near; the beat grid is a barely-there dotted trail; the target is one thin
ring that tightens on the glove. Judgements are a small muted word with the ms offset beneath. The HUD is a single dim
strip with the groove label at the bottom; strain shows only as a hairline once it passes 25% (turning dull red near
the limit). Everything scales with `min(width, height)`, checked at 1024x768, 1280x720, 1440x900 and 2560x1080.
If the scene ever exposes a `ropeScreen` polyline the pulses can follow the true rope curve; today they follow the
straight knot-to-glove line, which sits on the rope during pulls.

Sound (`src/rhythm/audio.ts`): still non-melodic, one button, same rules. Dull wood knock for the metronome, soft low
thud and brush on the beat, rope creak at higher stacks, a low rumble at the top stacks. Hits are rope sounds: tight dark
snap (perfect), softer (good), scuff (late), slack flap and groan (miss). Everything sits under a 2.4 kHz low-pass.
Measured offline: song spectral centroid 729 -> 165 Hz, energy above 2 kHz 6.8% -> 0.1%, peaks below 0.45. Hit types
stay distinguishable by brightness and level. How dark it *feels* has to be judged by ear.

## Update: clearer cues after play feedback

The first dark pass was too subtle. Knots now have a dark ring round a pale core (no glow) so they separate from the tan
rope and stay readable at burst speed; the target is a double ring with a dark under-stroke, brighter as the beat nears;
judgement words are larger with a soft dark shadow; the strip is brighter. Sound: louder knock with a short woody
transient around 1.5 kHz, stronger thud, louder hit feedback, master low-pass 2.4 -> 3.2 kHz, and a limiter at the end
so the loudest mix (full stacks plus a perfect hit each beat) peaks at 0.84 at full volume. The three volumes still work.
