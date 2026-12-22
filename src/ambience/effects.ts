import type { Ritual } from '../lib/ritual'
import flashWindUrl from '../assets/audio/flash-impact.mp3'

/** Soft, non-melodic interaction sounds. The rooftop rhythm has its own timing and audio. */
export class Effects {
  private readonly bus: GainNode
  private readonly noise: AudioBuffer
  private readonly hold: GainNode
  private readonly holdSource: AudioBufferSourceNode
  private readonly rope: GainNode
  private wasBurst = false
  private phase: Ritual['phase'] = 'idle'
  private lit = -1
  private lastTick = -Infinity
  private flashUntil = 0
  private flashBuffer: AudioBuffer | null = null
  private disposed = false

  constructor(readonly context: AudioContext) {
    const c = context
    this.bus = c.createGain()
    this.bus.gain.value = 0.85
    this.bus.connect(c.destination)
    // Prepare the impact and wind after the first gesture, before the player releases the globe.
    void fetch(flashWindUrl)
      .then((response) => {
        if (!response.ok) throw new Error('Wind sound unavailable')
        return response.arrayBuffer()
      })
      .then((bytes) => c.decodeAudioData(bytes))
      .then((buffer) => { if (!this.disposed) this.flashBuffer = buffer })
      .catch(() => {})
    this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate)
    const samples = this.noise.getChannelData(0)
    let last = 0
    for (let i = 0; i < samples.length; i++) {
      last = (last + 0.12 * (Math.random() * 2 - 1)) / 1.12
      samples[i] = last * 2.4
    }
    const filter = c.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.value = 360
    filter.Q.value = 0.6
    this.hold = c.createGain()
    this.hold.gain.value = 0
    this.holdSource = c.createBufferSource()
    this.holdSource.buffer = this.noise
    this.holdSource.loop = true
    this.holdSource.connect(filter).connect(this.hold).connect(this.bus)
    const ropeFilter = c.createBiquadFilter()
    ropeFilter.type = 'bandpass'
    ropeFilter.frequency.value = 850
    ropeFilter.Q.value = 0.7
    this.rope = c.createGain()
    this.rope.gain.value = 0
    this.holdSource.connect(ropeFilter).connect(this.rope).connect(this.bus)
    this.holdSource.start()
  }

  setMuted(muted: boolean) {
    this.bus.gain.setTargetAtTime(muted ? 0 : 0.85, this.context.currentTime, 0.06)
  }

  /** Small filtered textures keep all cues in the same quiet, tactile sound world. */
  private burst(freq: number, gain: number, duration: number, type: BiquadFilterType = 'bandpass', delay = 0) {
    const c = this.context
    const at = c.currentTime + delay
    const source = c.createBufferSource()
    source.buffer = this.noise
    const filter = c.createBiquadFilter()
    filter.type = type
    filter.frequency.value = freq
    filter.Q.value = 0.8
    const env = c.createGain()
    env.gain.setValueAtTime(0, at)
    env.gain.linearRampToValueAtTime(gain, at + 0.008)
    env.gain.exponentialRampToValueAtTime(0.0001, at + duration)
    source.connect(filter).connect(env).connect(this.bus)
    source.start(at, Math.random() * 0.8)
    source.stop(at + duration + 0.01)
  }

  /** The flash pushes a wash of air past the listener, then dies away with the visual daze. */
  private flashWind() {
    const c = this.context
    if (!this.flashBuffer) return
    this.flashUntil = c.currentTime + 1.8
    const source = c.createBufferSource()
    source.buffer = this.flashBuffer
    const gain = c.createGain()
    const at = c.currentTime
    gain.gain.setValueAtTime(0, at)
    gain.gain.linearRampToValueAtTime(1, at + 0.025)
    gain.gain.setValueAtTime(1, at + Math.max(0.025, this.flashBuffer.duration - 0.4))
    gain.gain.linearRampToValueAtTime(0, at + this.flashBuffer.duration)
    source.connect(gain).connect(this.bus)
    source.start(at)
  }

  play(cue: 'click' | 'open' | 'close' | 'release' | 'lock' | 'win' | 'lose' | 'tick' | 'bubble') {
    if (this.context.state !== 'running') return
    switch (cue) {
      case 'click': this.burst(1350, 0.18, 0.065); break
      case 'bubble':
        this.flashWind()
        break
      case 'open': this.burst(760, 0.11, 0.23); break
      case 'close': this.burst(430, 0.10, 0.18); break
      case 'release':
        this.burst(320, 0.60, 0.22, 'lowpass')
        this.burst(1200, 0.46, 0.11)
        break
      case 'lock':
        this.burst(350, 0.58, 0.30, 'lowpass')
        this.burst(1300, 0.42, 0.14)
        this.burst(950, 0.26, 0.12, 'bandpass', 0.09)
        break
      case 'win':
        this.burst(620, 0.12, 0.4)
        this.burst(1400, 0.09, 0.22, 'bandpass', 0.15)
        break
      case 'lose': this.burst(220, 0.14, 0.45, 'lowpass'); break
      case 'tick':
        this.burst(1100, 0.48, 0.055)
        this.burst(430, 0.28, 0.08, 'lowpass')
        break
    }
  }

  observeRitual(ritual: Ritual) {
    const now = this.context.currentTime
    if (ritual.phase === 'rolling') {
      this.hold.gain.setTargetAtTime(0.12 + 0.16 * ritual.charge, now, 0.16)
    } else if (this.phase === 'rolling') {
      // Keep the last hold level through the brief gathering before the bubble bursts.
      if (ritual.phase !== 'stopping') this.hold.gain.setTargetAtTime(0, now, 0.16)
      this.play('release')
    } else if (ritual.phase === 'idle' && this.phase !== 'idle') {
      this.hold.gain.setTargetAtTime(0, now, 0.16)
    }
    if ((ritual.phase === 'rolling' || ritual.phase === 'stopping') && ritual.lit !== this.lit && now >= this.flashUntil && now - this.lastTick > 0.09) {
      this.play('tick')
      this.lastTick = now
    }
    if (ritual.phase === 'locked' && this.phase !== 'locked') this.play('lock')
    this.phase = ritual.phase
    this.lit = ritual.lit
  }

  observeBubble(release: number, gather: number) {
    const bursting = release >= gather
    if (bursting && !this.wasBurst) {
      this.hold.gain.setTargetAtTime(0, this.context.currentTime, 0.25)
      this.play('bubble')
    }
    this.wasBurst = bursting
  }

  observeRope(time: number, playing: boolean) {
    // Follow the hen's actual descent, and fade when the timeline pauses or leaves it.
    const level = playing && time >= 2.64 && time < 7.83 ? 0.12 : 0
    this.rope.gain.setTargetAtTime(level, this.context.currentTime, 0.18)
  }

  dispose() {
    this.disposed = true
    this.holdSource.stop()
    this.bus.disconnect()
  }
}

let active: Effects | null = null
let muted = false
const listeners = new Set<(muted: boolean) => void>()
export function setEffects(effects: Effects | null) {
  active = effects
  active?.setMuted(muted)
}
export function playEffect(cue: Parameters<Effects['play']>[0]) { active?.play(cue) }
export function observeRitual(ritual: Ritual) { active?.observeRitual(ritual) }
export function observeBubble(release: number, gather: number) { active?.observeBubble(release, gather) }
export function observeRope(time: number, playing: boolean) { active?.observeRope(time, playing) }
export function setSoundEffectsMuted(value: boolean) {
  muted = value
  active?.setMuted(value)
  listeners.forEach((listener) => listener(value))
}
export function areSoundEffectsMuted() { return muted }
export function subscribeSoundEffects(listener: (value: boolean) => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
