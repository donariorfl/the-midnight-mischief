/**
 * One clock for the song. Beats, judging and drawing all read it; nothing counts frames. The audio clock is
 * preferred (it is the one the sound is scheduled on, so sight and sound cannot drift apart); a plain timer
 * stands in when audio is unavailable. Pausing stops the clock itself, so nothing is judged while away and
 * nothing jumps on return.
 */
export interface Clock {
  /** Seconds, only ever moving while not paused. */
  now(): number
  pause(): void
  resume(): void
  readonly paused: boolean
}

/** A timer clock. `source` is injectable so tests (and bots) control time. */
export class TimerClock implements Clock {
  private offset = 0
  private pausedAt: number | null = null
  constructor(private source: () => number = () => performance.now() / 1000) {}
  now() {
    return (this.pausedAt ?? this.source()) - this.offset
  }
  pause() {
    if (this.pausedAt === null) this.pausedAt = this.source()
  }
  resume() {
    if (this.pausedAt !== null) {
      this.offset += this.source() - this.pausedAt
      this.pausedAt = null
    }
  }
  get paused() {
    return this.pausedAt !== null
  }
}

/** The audio context's own time. Suspending the context freezes it, and every sound scheduled on it. */
export class AudioClock implements Clock {
  constructor(private ctx: AudioContext) {}
  now() {
    return this.ctx.currentTime
  }
  pause() {
    void this.ctx.suspend()
  }
  resume() {
    void this.ctx.resume()
  }
  get paused() {
    return this.ctx.state !== 'running'
  }
}

/** Song time: zero at the first main beat, negative during the count-in. */
export class SongClock {
  constructor(
    private base: Clock,
    /** Base-clock time of song time zero. */
    private zero: number,
  ) {}
  now() {
    return this.base.now() - this.zero
  }
  get paused() {
    return this.base.paused
  }
  pause() {
    this.base.pause()
  }
  resume() {
    this.base.resume()
  }
}
