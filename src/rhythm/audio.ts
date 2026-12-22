import type { Judgement } from '../lib/rhythm'

/**
 * Synthesised sound with NO melody and no pitched musical notes, kept dark to suit the midnight rooftop: dull wooden
 * knocks, soft low thuds, rope creak and friction, a slack flap on a miss, and a low rumble of tension that grows
 * with the Groove. Everything is filtered noise (plus one very short low thump), and almost all of it sits below about
 * 1.4 kHz: no bright ticks, no hats, no chimes. It is understated: the beat is clear from the knock and the thud, and
 * feedback from how the rope answers a pull. Three volumes: master, the metronome knock, and the hit sounds. All of it
 * is scheduled on the audio context's own clock.
 */
export type Volumes = { master: number; click: number; hits: number }

export class Synth {
  readonly ctx: BaseAudioContext
  private master: GainNode
  private clickBus: GainNode
  private musicBus: GainNode
  private hitBus: GainNode
  private noise: AudioBuffer

  /** `ctx` is injectable so the sound can be rendered offline and measured. */
  constructor(volumes: Volumes, ctx?: BaseAudioContext) {
    const Ctx =
      window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    this.ctx = ctx ?? new Ctx()
    this.master = this.ctx.createGain()
    this.clickBus = this.ctx.createGain()
    this.musicBus = this.ctx.createGain()
    this.hitBus = this.ctx.createGain()
    this.musicBus.gain.value = 0.8
    for (const bus of [this.clickBus, this.musicBus, this.hitBus]) bus.connect(this.master)
    // A gentle low-pass over everything: nothing bright slips through, whatever is added later.
    const dark = this.ctx.createBiquadFilter()
    dark.type = 'lowpass'
    dark.frequency.value = 3200
    dark.Q.value = 0.5
    // A limiter at the end: the louder beat and hits can stack at full Groove without ever clipping.
    const limiter = this.ctx.createDynamicsCompressor()
    limiter.threshold.value = -12
    limiter.knee.value = 6
    limiter.ratio.value = 12
    limiter.attack.value = 0.002
    limiter.release.value = 0.12
    this.master.connect(dark).connect(limiter).connect(this.ctx.destination)
    this.setVolumes(volumes)
    this.noise = this.ctx.createBuffer(1, this.ctx.sampleRate * 2.5, this.ctx.sampleRate)
    const data = this.noise.getChannelData(0)
    // Brownish noise (each sample leans on the last): rounder and darker than white noise.
    let last = 0
    for (let i = 0; i < data.length; i++) {
      last = (last + 0.06 * (Math.random() * 2 - 1)) / 1.06
      data[i] = last * 3.2
    }
  }

  /** The real-time context (not the offline one used for measuring). */
  get audio(): AudioContext {
    return this.ctx as AudioContext
  }

  setVolumes(v: Volumes) {
    const now = this.ctx.currentTime
    this.master.gain.setTargetAtTime(v.master, now, 0.02)
    this.clickBus.gain.setTargetAtTime(v.click, now, 0.02)
    this.hitBus.gain.setTargetAtTime(v.hits, now, 0.02)
  }

  /** A burst of dark noise through one filter with a decay: the building block of every sound here. */
  private burst(
    bus: GainNode,
    at: number,
    length: number,
    gain: number,
    filter: { type: BiquadFilterType; freq: number; q?: number; to?: number },
    attack = 0.004,
  ) {
    const src = this.ctx.createBufferSource()
    const f = this.ctx.createBiquadFilter()
    const env = this.ctx.createGain()
    src.buffer = this.noise
    f.type = filter.type
    f.frequency.setValueAtTime(filter.freq, at)
    if (filter.to) f.frequency.exponentialRampToValueAtTime(filter.to, at + length)
    f.Q.value = filter.q ?? 0.7
    env.gain.setValueAtTime(0.0001, at)
    env.gain.exponentialRampToValueAtTime(gain, at + attack)
    env.gain.exponentialRampToValueAtTime(0.0001, at + length)
    src.connect(f).connect(env).connect(bus)
    // Each sound starts from a different place in the noise so no two are identical.
    src.start(at, Math.random() * 2)
    src.stop(at + length + 0.02)
  }

  /** A soft thud: muffled noise, with a very short low thump under it. Not a pitched note. */
  private thud(bus: GainNode, at: number, gain: number) {
    this.burst(bus, at, 0.2, gain, { type: 'lowpass', freq: 170, q: 0.5 })
    const osc = this.ctx.createOscillator()
    const env = this.ctx.createGain()
    osc.frequency.setValueAtTime(70, at)
    osc.frequency.exponentialRampToValueAtTime(34, at + 0.12)
    env.gain.setValueAtTime(gain * 0.8, at)
    env.gain.exponentialRampToValueAtTime(0.0001, at + 0.15)
    osc.connect(env).connect(bus)
    osc.start(at)
    osc.stop(at + 0.17)
  }

  /** The metronome: a dull knock on wood. The count-in tugs are slower and lower, the downbeat of each bar a little firmer. */
  click(at: number, kind: 'count' | 'bar' | 'beat') {
    if (kind === 'count') {
      // A tug on the rope: a low knock with a short creak.
      this.burst(this.clickBus, at, 0.18, 1.5, { type: 'bandpass', freq: 320, q: 1.6 })
      this.burst(this.clickBus, at + 0.02, 0.18, 0.18, { type: 'bandpass', freq: 520, q: 6, to: 420 }, 0.05)
    } else if (kind === 'bar') {
      this.burst(this.clickBus, at, 0.09, 1.4, { type: 'bandpass', freq: 460, q: 2 }, 0.002)
      this.burst(this.clickBus, at, 0.03, 0.9, { type: 'bandpass', freq: 1500, q: 1.2 }, 0.001)
    } else {
      this.burst(this.clickBus, at, 0.07, 1.0, { type: 'bandpass', freq: 600, q: 2 }, 0.002)
      this.burst(this.clickBus, at, 0.025, 0.5, { type: 'bandpass', freq: 1500, q: 1.2 }, 0.001)
    }
  }

  /** One cue at the actual pull time, including syncopated notes and triplets. */
  note(at: number) {
    this.burst(this.clickBus, at, 0.07, 0.9, { type: 'bandpass', freq: 620, q: 1.4 }, 0.002)
    this.burst(this.clickBus, at, 0.022, 0.35, { type: 'bandpass', freq: 1350, q: 1.2 }, 0.001)
  }

  /** One beat of the backing. `stacks` adds low layers, so it grows tense with the Groove, still without any melody. */
  beat(at: number, index: number, beatSeconds: number, stacks: number) {
    this.thud(this.musicBus, at, index % 2 === 0 ? 1.2 : 0.75)
    // A soft brush of friction on the off-beat, nothing bright.
    this.burst(this.musicBus, at + beatSeconds / 2, 0.09, 0.14, { type: 'lowpass', freq: 1800, q: 0.4 }, 0.02)
    // The rope tightening: a short creak on the beat.
    if (stacks >= 3) this.burst(this.musicBus, at, 0.14, 0.1, { type: 'bandpass', freq: 640, q: 5, to: 520 }, 0.03)
    // A long creak under the load, once a bar.
    if (stacks >= 5 && index % 4 === 0) {
      this.burst(this.musicBus, at, beatSeconds * 1.9, 0.14, { type: 'bandpass', freq: 360, q: 7, to: 520 }, 0.18)
    }
    // A low rumble of tension that swells across the bar.
    if (stacks >= 7 && index % 4 === 0) {
      this.burst(this.musicBus, at, beatSeconds * 4, 0.16, { type: 'lowpass', freq: 130, q: 0.6 }, beatSeconds * 2.2)
    }
  }

  /** The sound of one pull, as rope: Perfect a tight, dark snap, Good softer, Late a scuff, Miss a slack flap and a groan. */
  hit(judgement: Judgement) {
    const at = this.ctx.currentTime
    if (judgement === 'perfect') {
      this.burst(this.hitBus, at, 0.08, 1.3, { type: 'bandpass', freq: 1100, q: 1.3 }, 0.002)
      this.burst(this.hitBus, at, 0.16, 1.0, { type: 'lowpass', freq: 260 })
    } else if (judgement === 'good') {
      this.burst(this.hitBus, at, 0.09, 0.85, { type: 'bandpass', freq: 800, q: 1.1 }, 0.003)
      this.burst(this.hitBus, at, 0.13, 0.7, { type: 'lowpass', freq: 230 })
    } else if (judgement === 'late') {
      this.burst(this.hitBus, at, 0.17, 0.7, { type: 'bandpass', freq: 480, q: 0.9 }, 0.012)
    } else {
      this.burst(this.hitBus, at, 0.32, 0.9, { type: 'lowpass', freq: 340, to: 100 }, 0.015)
      this.burst(this.hitBus, at, 0.4, 0.3, { type: 'bandpass', freq: 300, q: 6, to: 220 }, 0.06)
    }
  }

  close() {
    if ('close' in this.ctx) void (this.ctx as AudioContext).close()
  }
}
