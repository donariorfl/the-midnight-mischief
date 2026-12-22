import { expect, test } from 'vitest'
import { preload, PreloadError } from './preload'
import type { FileProgress } from './readiness'

const body = (chunks: number[]) =>
  new ReadableStream<Uint8Array>({
    start(controller) {
      chunks.forEach((n) => controller.enqueue(new Uint8Array(n)))
      controller.close()
    },
  })

function fake(files: Record<string, { size: number; chunks: number[] } | number>): typeof fetch {
  return (async (url: string, init?: RequestInit) => {
    const entry = files[url]
    if (typeof entry === 'number' || !entry)
      return new Response(null, { status: typeof entry === 'number' ? entry : 404 })
    if (init?.method === 'HEAD')
      return new Response(null, { status: 200, headers: { 'content-length': String(entry.size) } })
    return new Response(body(entry.chunks), { status: 200 })
  }) as typeof fetch
}

test('reports bytes as they arrive and finishes every file', async () => {
  const seen: FileProgress[][] = []
  await preload(
    ['a', 'b'],
    (files) => seen.push(files),
    fake({ a: { size: 30, chunks: [10, 20] }, b: { size: 5, chunks: [5] } }),
  )
  const last = seen.at(-1)!
  expect(last.map((f) => [f.received, f.total, f.done])).toEqual([
    [30, 30, true],
    [5, 5, true],
  ])
  // Intermediate reports show partial bytes, not just start and end.
  expect(seen.some((files) => files[0].received === 10 && !files[0].done)).toBe(true)
})
test('a missing file rejects and names it', async () => {
  const error = await preload(['a', 'gone'], () => {}, fake({ a: { size: 1, chunks: [1] } })).catch((e) => e)
  expect(error).toBeInstanceOf(PreloadError)
  expect(error.message).toContain('gone')
  expect(error.message).toContain('404')
})
test('a network error rejects', async () => {
  const broken = (async () => {
    throw new TypeError('offline')
  }) as unknown as typeof fetch
  await expect(preload(['a'], () => {}, broken)).rejects.toBeInstanceOf(PreloadError)
})
