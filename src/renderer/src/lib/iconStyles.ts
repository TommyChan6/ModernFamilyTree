// The icon families (Style Studio → Whole app → Icons). One set of drawings,
// rendered ten ways by styles/iconStyles.css off <html data-icon-style>:
//  - every UiIcon takes the STROKE treatment (knot accent, duotone wash,
//    stitched, ink brush, gilded, neon glow);
//  - the icon rail additionally takes the TILE treatments (soft tile, seal,
//    paper-cut) — elsewhere those fall back to the knot accent, so icons inside
//    buttons and menus never sprout backgrounds.
export const ICON_STYLES = [
  'line',
  'knot',
  'tile',
  'duo',
  'seal',
  'paper',
  'stitch',
  'brush',
  'gilt',
  'neon'
] as const
export type IconStyle = (typeof ICON_STYLES)[number]
/** Kith 千丝's chosen look. */
export const DEFAULT_ICON_STYLE: IconStyle = 'brush'

export function isIconStyle(v: unknown): v is IconStyle {
  return typeof v === 'string' && (ICON_STYLES as readonly string[]).includes(v)
}
