// @vitest-environment jsdom
import { beforeEach, expect, test, vi } from 'vitest'

const runtime = vi.hoisted(() => ({
  loadRooftopModule: vi.fn(),
  prepareRooftop: vi.fn(),
}))
vi.mock('../rooftop/runtime', () => runtime)
vi.mock('./preload', async (original) => ({
  ...(await original<typeof import('./preload')>()),
  preload: vi.fn(async (urls: string[], onProgress: (f: never[]) => void) => {
    onProgress(urls.map((url) => ({ url, received: 1, total: 1, done: true })) as never[])
  }),
}))

import { getReadiness, resetLoading, startLoading } from './loadState'

beforeEach(() => {
  resetLoading()
  runtime.loadRooftopModule.mockReset()
  runtime.prepareRooftop.mockReset()
  Object.defineProperty(document, 'fonts', { value: { load: async () => [] }, configurable: true })
})
const settle = () => new Promise((resolve) => setTimeout(resolve, 20))

test('without the rooftop the loader ignores it', async () => {
  startLoading()
  await settle()
  expect(getReadiness().rooftop).toBe('off')
  expect(runtime.loadRooftopModule).not.toHaveBeenCalled()
  expect(getReadiness().assetsDone).toBe(true)
})

test('with the rooftop: pending until its module, its files and the scene are in, files counted with the valley', async () => {
  runtime.loadRooftopModule.mockResolvedValue({ ASSET_URLS: ['/a.glb', '/b.jpg'] })
  runtime.prepareRooftop.mockResolvedValue({})
  startLoading({ rooftop: true })
  expect(getReadiness().rooftop).toBe('pending')
  await settle()
  const r = getReadiness()
  expect(r.rooftop).toBe('ready')
  expect(r.assetsDone).toBe(true)
  expect(r.files.map((f) => f.url)).toEqual(expect.arrayContaining(['/a.glb', '/b.jpg']))
  expect(r.failure).toBeNull()
})

test('a rooftop module that cannot be loaded fails the loader with its own words and never reaches ready', async () => {
  runtime.loadRooftopModule.mockRejectedValue(new Error('The rooftop scene is not part of this build.'))
  startLoading({ rooftop: true })
  await settle()
  const r = getReadiness()
  expect(r.failure).toBe('The rooftop scene is not part of this build.')
  expect(r.rooftop).toBe('pending')
  expect(r.shown).toBeLessThan(1)
})

test('a scene that fails to build fails the loader instead of claiming ready', async () => {
  runtime.loadRooftopModule.mockResolvedValue({ ASSET_URLS: ['/a.glb'] })
  runtime.prepareRooftop.mockRejectedValue(new Error('webgl'))
  startLoading({ rooftop: true })
  await settle()
  const r = getReadiness()
  expect(r.failure).toBe('The rooftop scene could not start.')
  expect(r.rooftop).toBe('pending')
})
