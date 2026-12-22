import type { FileProgress } from './readiness'

export class PreloadError extends Error {
  constructor(
    readonly url: string,
    detail: string,
  ) {
    super(`${url}: ${detail}`)
  }
}

type Fetcher = typeof fetch

async function sizeOf(url: string, fetcher: Fetcher): Promise<number | null> {
  try {
    const response = await fetcher(url, { method: 'HEAD' })
    if (!response.ok) throw new PreloadError(url, `HTTP ${response.status}`)
    const length = Number(response.headers.get('content-length'))
    return Number.isFinite(length) && length > 0 ? length : null
  } catch (error) {
    if (error instanceof PreloadError) throw error
    throw new PreloadError(url, 'network error')
  }
}

async function download(file: FileProgress, fetcher: Fetcher, report: () => void): Promise<void> {
  let response: Response
  try {
    response = await fetcher(file.url)
  } catch {
    throw new PreloadError(file.url, 'network error')
  }
  if (!response.ok) throw new PreloadError(file.url, `HTTP ${response.status}`)
  if (!response.body) {
    file.received = (await response.arrayBuffer()).byteLength
  } else {
    const reader = response.body.getReader()
    for (;;) {
      let chunk: ReadableStreamReadResult<Uint8Array>
      try {
        chunk = await reader.read()
      } catch {
        throw new PreloadError(file.url, 'download interrupted')
      }
      if (chunk.done) break
      file.received += chunk.value.byteLength
      report()
    }
  }
  file.done = true
  report()
}

/**
 * Downloads every file for real and reports byte progress as it arrives. The browser keeps the
 * bytes in its HTTP cache, so the loaders that ask for the same URLs later are served from there.
 * Rejects with a PreloadError naming the file that failed.
 */
export async function preload(
  urls: string[],
  onProgress: (files: FileProgress[]) => void,
  fetcher: Fetcher = fetch,
): Promise<void> {
  const files: FileProgress[] = urls.map((url) => ({ url, received: 0, total: null, done: false }))
  const report = () => onProgress(files.map((file) => ({ ...file })))
  const sizes = await Promise.all(urls.map((url) => sizeOf(url, fetcher)))
  files.forEach((file, i) => (file.total = sizes[i]))
  report()
  await Promise.all(files.map((file) => download(file, fetcher, report)))
}
