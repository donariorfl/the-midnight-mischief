import { afterEach, expect, test, vi } from 'vitest'
import { idleRitual } from '../lib/ritual'
import { Effects } from './effects'

afterEach(() => vi.unstubAllGlobals())

function setup() {
  vi.stubGlobal('fetch', () => Promise.reject(new Error('offline')))
  const gains: { gain: { value: number; setTargetAtTime: ReturnType<typeof vi.fn> } }[] = []
  const node = () => ({ connect: vi.fn().mockReturnThis(), start: vi.fn(), stop: vi.fn(), disconnect: vi.fn() })
  const context = {
    currentTime: 1, sampleRate: 20, state: 'running', destination: {},
    createGain: () => {
      const result = { ...node(), gain: { value: 0, setTargetAtTime: vi.fn(), setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() } }
      gains.push(result)
      return result
    },
    createBuffer: () => ({ getChannelData: () => new Float32Array(40) }),
    createBufferSource: () => ({ ...node(), buffer: null, loop: false }),
    createBiquadFilter: () => ({ ...node(), type: '', frequency: { value: 0 }, Q: { value: 0 } }),
  }
  return { effects: new Effects(context as unknown as AudioContext), hold: gains[1].gain }
}

test('hold rumble continues through release and fades when the bubble bursts', () => {
  const { effects, hold } = setup()
  const ritual = idleRitual()
  effects.observeRitual({ ...ritual, phase: 'rolling', charge: 0.8 })
  expect(hold.setTargetAtTime).toHaveBeenLastCalledWith(0.248, 1, 0.16)
  effects.observeRitual({ ...ritual, phase: 'stopping' })
  effects.observeBubble(0.2, 0.42)
  expect(hold.setTargetAtTime).toHaveBeenCalledTimes(1)
  effects.observeBubble(0.42, 0.42)
  expect(hold.setTargetAtTime).toHaveBeenLastCalledWith(0, 1, 0.25)
  effects.observeBubble(0.5, 0.42)
  expect(hold.setTargetAtTime).toHaveBeenCalledTimes(2)
})

test('a cancelled short hold fades without waiting for a burst', () => {
  const { effects, hold } = setup()
  const ritual = idleRitual()
  effects.observeRitual({ ...ritual, phase: 'rolling', charge: 0.1 })
  effects.observeRitual({ ...ritual, phase: 'draining' })
  expect(hold.setTargetAtTime).toHaveBeenLastCalledWith(0, 1, 0.16)
})
