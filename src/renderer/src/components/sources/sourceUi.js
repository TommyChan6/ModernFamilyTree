// Small UI helpers shared by the sources components (labels are i18n keys,
// translated where rendered).
import {
  CONFIDENCE_STEPS,
  SOURCE_KINDS,
  SOURCE_RELIABILITY,
  confidenceLevel,
  confidenceStep
} from '../../../../shared/sources'

const KIND_ICON = new Map(SOURCE_KINDS.map((k) => [k.id, k.icon]))

export const kindIcon = (kind) => KIND_ICON.get(kind) || 'file-text'
export const kindKey = (kind) => `sources.kind.${KIND_ICON.has(kind) ? kind : 'document'}`
export const KIND_LIST = SOURCE_KINDS.map((k) => ({ id: k.id, icon: k.icon }))
export const RELIABILITY_LIST = SOURCE_RELIABILITY
export const STEPS = CONFIDENCE_STEPS.map((s) => ({ id: s.id, value: s.value, level: s.level }))
export const stepKey = (c) => `sources.conf.${confidenceStep(c)}`
export const stepHintKey = (c) => `sources.conf.${confidenceStep(c)}Hint`
export { confidenceLevel, confidenceStep }

/** "example.org" from a URL (for the card's link line). */
export function urlHost(url) {
  try {
    return new URL(url).host.replace(/^www\./, '')
  } catch {
    return ''
  }
}

/** Place a popover of size (w, h) beside an anchor rect, inside the window. */
export function placePopover(rect, w, h, gap = 6) {
  const vw = window.innerWidth,
    vh = window.innerHeight
  let left = rect.left + rect.width / 2 - w / 2
  left = Math.max(8, Math.min(left, vw - w - 8))
  let top = rect.bottom + gap
  if (top + h > vh - 8 && rect.top - gap - h > 8) top = rect.top - gap - h
  top = Math.max(8, Math.min(top, vh - h - 8))
  return { left: Math.round(left) + 'px', top: Math.round(top) + 'px' }
}
