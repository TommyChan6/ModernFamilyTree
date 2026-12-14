// Surface painter worker: paints a tile / frame off the main thread and hands
// back an encoded PNG blob (OffscreenCanvas), or the raw pixels when this
// browser has no OffscreenCanvas in workers (tiles.ts encodes those).
// Messages: { job, kind: 'tile' | 'frame', id, variant, size, seed } →
//           { job, blob } | { job, rgba, size } | { job, error }.
import { surfaceById } from './index'
import type { SurfaceVariant } from './core'

interface Job {
  job: number
  kind: 'tile' | 'frame'
  id: string
  variant: SurfaceVariant
  size: number
  seed: number
}

interface WorkerScope {
  onmessage: ((e: MessageEvent<Job>) => void) | null
  postMessage(msg: unknown, transfer?: Transferable[]): void
}
const scope = self as unknown as WorkerScope

scope.onmessage = async (e) => {
  const { job, kind, id, variant, size, seed } = e.data
  try {
    const def = surfaceById(id)
    if (!def) throw new Error('unknown surface ' + id)
    const px =
      kind === 'frame'
        ? def.frame
          ? def.frame.paint(variant, size)
          : null
        : def.paint(variant, size, seed)
    if (!px) throw new Error('no frame for ' + id)
    if (typeof OffscreenCanvas !== 'undefined') {
      const c = new OffscreenCanvas(size, size)
      const g = c.getContext('2d')
      if (g) {
        g.putImageData(new ImageData(new Uint8ClampedArray(px), size, size), 0, 0)
        const blob = await c.convertToBlob({ type: 'image/png' })
        scope.postMessage({ job, blob })
        return
      }
    }
    scope.postMessage({ job, rgba: px, size }, [px.buffer])
  } catch (err) {
    scope.postMessage({ job, error: String((err as Error)?.message || err) })
  }
}
