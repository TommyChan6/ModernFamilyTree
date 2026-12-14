// One playable audio/video source per component: resolves the stored ref to
// a URL lazily (on first play), drives a progress element by writing its
// clip-path per animation frame ONLY while playing (idle = no frames), and
// classifies failures as "missing" (the file is gone) or "codec" (Chromium
// can't decode it — desktop offers the OS's default app). Only one source in
// the app plays at a time.

import { onBeforeUnmount, ref, shallowRef, type Ref } from 'vue'
import { api } from '../../api'
import { seekBy } from '../../../../shared/media'

export type PlayError = 'missing' | 'codec' | null

let stopCurrent: (() => void) | null = null
/** Pause whatever else is playing; remember how to pause this one. */
function claim(stop: () => void): void {
  if (stopCurrent && stopCurrent !== stop) stopCurrent()
  stopCurrent = stop
}

/** Why did a media element fail? A HEAD on the URL tells a missing file (404)
 *  from one Chromium just can't decode. */
export async function classifyFailure(url: string | null): Promise<PlayError> {
  if (!url) return 'missing'
  if (url.startsWith('blob:')) return 'codec'
  try {
    const res = await fetch(url, { method: 'HEAD' })
    return res.ok ? 'codec' : 'missing'
  } catch {
    return 'missing'
  }
}

export interface PlayerOptions {
  /** Element whose clip-path shows the played part (inset from the right). */
  fill?: Ref<HTMLElement | null>
  /** Known duration (from the record) before metadata loads. */
  duration?: () => number | null
}

export function useAudioPlayer(fileRef: () => string | null, opts: PlayerOptions = {}) {
  const playing = ref(false)
  /** Whole seconds played (reactive only once per second). */
  const second = ref(0)
  const duration = ref(opts.duration?.() || 0)
  const error = ref<PlayError>(null)
  const loading = ref(false)
  const el = shallowRef<HTMLAudioElement | null>(null)
  let heldRef: string | null = null
  let url: string | null = null
  let raf = 0

  function paint(): void {
    const a = el.value
    const d = duration.value || a?.duration || 0
    const f = a && d > 0 ? Math.min(1, a.currentTime / d) : 0
    const fill = opts.fill?.value
    if (fill) fill.style.clipPath = `inset(0 ${((1 - f) * 100).toFixed(3)}% 0 0)`
    const s = a ? Math.floor(a.currentTime) : 0
    if (s !== second.value) second.value = s
  }
  function loop(): void {
    paint()
    raf = playing.value ? requestAnimationFrame(loop) : 0
  }
  const stop = (): void => {
    el.value?.pause()
  }

  async function ensure(): Promise<HTMLAudioElement | null> {
    if (el.value) return el.value
    const ref0 = fileRef()
    if (!ref0) {
      error.value = 'missing'
      return null
    }
    loading.value = true
    url = (await api.getMediaUrl?.(ref0)) ?? null
    loading.value = false
    if (!url) {
      error.value = 'missing'
      return null
    }
    heldRef = ref0
    const a = new Audio()
    a.preload = 'auto'
    a.onloadedmetadata = () => {
      if (Number.isFinite(a.duration) && a.duration > 0) duration.value = a.duration
    }
    a.onplay = () => {
      claim(stop)
      playing.value = true
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(loop)
    }
    a.onpause = () => {
      playing.value = false
      paint()
    }
    a.onended = () => {
      playing.value = false
      paint()
    }
    a.onerror = async () => {
      playing.value = false
      error.value = await classifyFailure(url)
    }
    a.src = url
    el.value = a
    return a
  }

  async function toggle(): Promise<void> {
    const a = await ensure()
    if (!a) return
    if (a.paused) {
      claim(stop)
      a.play().catch(() => {})
    } else a.pause()
  }

  /** Seek to a fraction 0..1 of the clip (scrubbing the waveform). */
  async function seekFraction(f: number): Promise<void> {
    const a = await ensure()
    if (!a) return
    const d = duration.value || a.duration
    if (!(d > 0)) return
    a.currentTime = Math.max(0, Math.min(d, f * d))
    paint()
  }

  async function nudge(dir: -1 | 1, big = false): Promise<void> {
    const a = await ensure()
    if (!a) return
    a.currentTime = seekBy(a.currentTime, duration.value || a.duration, dir, big)
    paint()
  }

  function dispose(): void {
    cancelAnimationFrame(raf)
    const a = el.value
    if (a) {
      a.pause()
      a.removeAttribute('src')
      a.load()
    }
    if (stopCurrent === stop) stopCurrent = null
    if (heldRef) api.releaseMediaUrl?.(heldRef)
    heldRef = null
    el.value = null
  }

  onBeforeUnmount(dispose)

  return {
    playing,
    second,
    duration,
    error,
    loading,
    toggle,
    seekFraction,
    nudge,
    paint,
    dispose,
    /** Expose for video elements sharing the "one at a time" rule. */
    claim: (s: () => void) => claim(s)
  }
}

/** Let any other media element (a <video>) take part in "one at a time". */
export function claimPlayback(stop: () => void): void {
  claim(stop)
}
