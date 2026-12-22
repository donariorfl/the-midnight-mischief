import villageUrl from '../assets/audio/village-wind.mp3'
import rooftopUrl from '../assets/audio/rooftop-wind.mp3'

/** Crossfaded field recordings, with a soft synthesised fallback while they load. */
export class WinterWind {
  private readonly master: GainNode
  private readonly valley: GainNode
  private readonly roof: GainNode
  private readonly sources: AudioScheduledSourceNode[] = []
  private disposed = false

  constructor(readonly context: AudioContext) {
    const c = context
    this.master = c.createGain()
    this.master.gain.value = 0
    this.master.connect(c.destination)
    this.valley = c.createGain()
    this.roof = c.createGain()
    this.valley.connect(this.master)
    this.roof.connect(this.master)
    this.valley.gain.value = 0
    this.roof.gain.value = 0

    // Separate stereo noise buffers provide a steady fallback while recordings load.
    const noise = (seconds: number) => {
      const b = c.createBuffer(2, Math.floor(c.sampleRate * seconds), c.sampleRate)
      for (let ch = 0; ch < 2; ch++) {
        const data = b.getChannelData(ch)
        let brown = 0
        for (let i = 0; i < data.length; i++) {
          brown = (brown + 0.06 * (Math.random() * 2 - 1)) / 1.06
          const edge = Math.min(1, i / (c.sampleRate * 0.008), (data.length - 1 - i) / (c.sampleRate * 0.008))
          data[i] = brown * 3.1 * Math.max(0, edge)
        }
      }
      return b
    }

    const layer = (bus: GainNode, seconds: number, frequency: number, gain: number) => {
      const source = c.createBufferSource()
      source.buffer = noise(seconds)
      source.loop = true
      const filter = c.createBiquadFilter()
      filter.type = 'lowpass'
      filter.frequency.value = frequency
      filter.Q.value = 0.45
      const level = c.createGain()
      level.gain.value = gain * 0.72
      source.connect(filter).connect(level).connect(bus)
      source.start()
      this.sources.push(source)
    }
    const villageFallback = c.createGain()
    const roofFallback = c.createGain()
    villageFallback.connect(this.valley)
    roofFallback.connect(this.roof)
    layer(villageFallback, 23, 430, 0.22)
    layer(villageFallback, 31, 1200, 0.085)
    layer(roofFallback, 29, 500, 0.24)
    layer(roofFallback, 37, 1600, 0.11)
    const recording = (url: string, target: GainNode, fallback: GainNode) => {
      void fetch(url)
        .then((response) => {
          if (!response.ok) throw new Error('Wind recording unavailable')
          return response.arrayBuffer()
        })
        .then((bytes) => c.decodeAudioData(bytes))
        .then((buffer) => {
          if (this.disposed || c.state === 'closed') return
          const source = c.createBufferSource()
          source.buffer = buffer
          source.loop = true
          const level = c.createGain()
          level.gain.setValueAtTime(0, c.currentTime)
          level.gain.setTargetAtTime(0.8, c.currentTime, 1.2)
          fallback.gain.setTargetAtTime(0, c.currentTime, 1.2)
          source.connect(level).connect(target)
          source.start()
          this.sources.push(source)
        })
        .catch(() => {})
    }
    recording(villageUrl, this.valley, villageFallback)
    recording(rooftopUrl, this.roof, roofFallback)
    this.setScene('valley')
  }

  setScene(scene: 'valley' | 'roof') {
    const now = this.context.currentTime
    this.valley.gain.setTargetAtTime(scene === 'valley' ? 1 : 0, now, 1.4)
    this.roof.gain.setTargetAtTime(scene === 'roof' ? 1 : 0, now, 1.4)
  }

  setMuted(muted: boolean) {
    this.master.gain.setTargetAtTime(muted ? 0 : 0.36, this.context.currentTime, 0.6)
  }

  dispose() {
    this.disposed = true
    for (const source of this.sources) source.stop()
    void this.context.close()
  }
}
