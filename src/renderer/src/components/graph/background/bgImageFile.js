// Turn a picked / dropped picture file into what the store keeps: decoded in
// the renderer (Chromium reads WebP; Electron's nativeImage can't), its longest
// side capped at BACKDROP_MAX_SIDE, re-encoded as WebP (alpha kept — a
// transparent PNG stays transparent; browsers without a WebP encoder fall back
// to PNG by themselves). A 20 MB photo becomes a few hundred KB.

import { BACKDROP_MAX_SIDE } from '../../../../../shared/sceneBackdrop'
import { downscaleSize } from './bgPlacement'

/** Is this File something we can try to use as a background? */
export function isImageFile(file) {
  if (!file) return false
  if (file.type) return file.type.startsWith('image/')
  return /\.(png|jpe?g|webp|gif|avif|bmp|svg)$/i.test(file.name || '')
}

function loadViaElement(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(url)
      resolve(img)
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('decode'))
    }
    img.src = url
  })
}

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(String(r.result))
    r.onerror = () => reject(r.error || new Error('read'))
    r.readAsDataURL(blob)
  })
}

/**
 * Decode, downscale and encode. Resolves { dataUrl, width, height } or throws
 * (not an image / undecodable).
 */
export async function prepareBackdropImage(file, max = BACKDROP_MAX_SIDE) {
  let src = null
  let sw = 0,
    sh = 0
  try {
    src = await createImageBitmap(file)
    sw = src.width
    sh = src.height
  } catch {
    // SVG and a few odd formats only decode through an <img>.
    src = await loadViaElement(file)
    sw = src.naturalWidth || 0
    sh = src.naturalHeight || 0
    if (!sw || !sh) {
      // A size-less SVG: give it a generous canvas.
      sw = sw || 2048
      sh = sh || 2048
    }
  }
  const { w, h } = downscaleSize(sw, sh, max)
  // A real downscale reads better from the decoder's own resampler.
  if ((w !== sw || h !== sh) && typeof createImageBitmap === 'function' && src.close) {
    try {
      const scaled = await createImageBitmap(file, {
        resizeWidth: w,
        resizeHeight: h,
        resizeQuality: 'high'
      })
      src.close()
      src = scaled
    } catch {
      /* keep the full-size bitmap; drawImage scales it */
    }
  }
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const g = canvas.getContext('2d')
  g.imageSmoothingQuality = 'high'
  g.drawImage(src, 0, 0, w, h)
  src.close?.()
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', 0.9))
  if (!blob) throw new Error('encode')
  return { dataUrl: await blobToDataUrl(blob), width: w, height: h }
}
