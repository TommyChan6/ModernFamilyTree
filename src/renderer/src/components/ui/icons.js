// The app's ONE icon vocabulary. Every icon — in templates (<UiIcon>), on
// canvases (lib/canvasIcon.js) and in data (catalogs, chronicle kinds,
// relationship-type glyphs) — is a NAME resolved here: Lucide's kebab-case
// names plus a few app-identity icons drawn in the same 24×24, round-cap,
// currentColor stroke style. Emoji are not icons: they render with different
// metrics per OS font (which is what knocks button contents off-centre), so
// the UI never uses them. Values saved before that rule (an era's '⚔️', a
// relationship type's '♥') still resolve through LEGACY_GLYPHS.
import { LUCIDE } from './lucideIcons.js'

// App-identity icons (the view rail, the app's own features), drawn in the
// Kith 千丝 thread language: lines are threads, and every icon carries one
// "knot" — the person. Knots are filled dots: `ui-knot` is THE knot (the
// accent in the icon styles that colour it, see styles/iconStyles.css),
// `ui-dot` the other people; `ui-faint` marks secondary strokes.
const DOT = (cx, cy, r) =>
  `<circle class="ui-dot" cx="${cx}" cy="${cy}" r="${r}" fill="currentColor" stroke="none"/>`
const KNOT = (cx, cy, r) =>
  `<circle class="ui-knot" cx="${cx}" cy="${cy}" r="${r}" fill="currentColor" stroke="none"/>`
const FAINT = (d, extra = '') => `<path class="ui-faint" opacity=".55" d="${d}"${extra}/>`

const CUSTOM = {
  graph:
    '<path d="M6.4 8C9 10 10 11.4 11.4 12.6M17.6 8C15 10 14 11.4 12.6 12.6M11.2 14.2C9.6 15.6 8.2 16.4 6.8 17.2M12.8 14.2C14.4 15.6 15.8 16.4 17.2 17.2"/>' +
    DOT(5.6, 6.6, 2) +
    DOT(18.4, 6.6, 2) +
    DOT(5.6, 18.4, 2) +
    DOT(18.4, 18.4, 2) +
    KNOT(12, 13.2, 2.5),
  directory:
    '<rect x="4" y="4.5" width="12.5" height="15" rx="2.2"/><path d="M19.5 7V17M7 16C7.8 13.9 12.7 13.9 13.5 16"/>' +
    KNOT(10.25, 9.6, 2.3),
  relationships:
    '<path d="M7.2 12C10 6 14 18 16.8 12M7.2 12C10 18 14 6 16.8 12"/>' +
    DOT(5, 12, 2.3) +
    KNOT(19, 12, 2.3),
  timeline:
    '<path d="M4 7H14M7 12H19M4 17H11.5"/>' +
    FAINT('M9.5 3.5V20.5', ' stroke-dasharray="1.4 2"') +
    DOT(15.2, 7, 1.8) +
    KNOT(20, 12, 1.9) +
    DOT(12.6, 17, 1.8),
  groups:
    '<circle cx="9" cy="12" r="5.6"/><circle cx="15" cy="12" r="5.6"/>' +
    KNOT(12, 12, 1.7) +
    DOT(6.6, 12, 1.3) +
    DOT(17.4, 12, 1.3),
  map:
    '<path d="M3.5 6.5L9 4.5L15 6.5L20.5 4.5V17.5L15 19.5L9 17.5L3.5 19.5Z"/>' +
    FAINT(
      'M6.5 15.5C8.5 11.5 11.5 14.5 13.5 11C14.8 8.8 16 9 17.2 8.4',
      ' stroke-dasharray="1.6 1.8"'
    ) +
    KNOT(17.4, 8.2, 1.9),
  character:
    '<circle cx="12" cy="8.2" r="3.7"/><path d="M5 20C5.5 15.6 8.4 13.6 12 13.6C15.6 13.6 18.5 15.6 19 20"/>' +
    KNOT(12, 17, 1.5),
  kinship:
    '<path d="M8 3C8 8.5 16 8.5 16 12C16 15.5 8 15.5 8 21M16 3C16 8.5 8 8.5 8 12C8 15.5 16 15.5 16 21"/>' +
    FAINT('M9 12H15') +
    KNOT(12, 7.1, 1.5) +
    DOT(12, 16.9, 1.5),
  chronicle:
    '<path d="M4 5H20M4 19H20"/><rect x="6" y="5" width="12" height="14" rx=".8"/>' +
    FAINT('M9 9H15M9 12H15M9 15H12.5') +
    KNOT(15.4, 15.2, 1.5),
  browse:
    '<circle cx="12" cy="12" r="8"/><path d="M4.2 12H19.8M12 4C8.6 8 8.6 16 12 20C15.4 16 15.4 8 12 4"/>' +
    KNOT(12, 12, 1.8),
  // the Style Studio: a spool of thread
  style:
    '<path d="M7 4H16M7 20H16M8.5 4V20M14.5 4V20"/>' +
    FAINT('M8.5 8L14.5 9.8M8.5 11.2L14.5 13M8.5 14.4L14.5 16.2') +
    '<path d="M14.5 12C17.5 12 19 14.5 19.5 17"/>' +
    KNOT(19.6, 18.4, 1.6)
}

// Short app aliases for common intents.
const ALIASES = {
  add: 'plus',
  close: 'x',
  delete: 'trash-2',
  edit: 'pencil',
  more: 'ellipsis',
  labs: 'flask-conical',
  premium: 'sparkles',
  spouse: 'heart-handshake'
}

// Emoji / dingbats → icon names. Covers glyphs the app shipped as data before
// the icon system (chronicle kinds + preset eras, relationship glyphs, era
// pickers, wardrobe catalogs) so stored values keep rendering as icons.
export const LEGACY_GLYPHS = {
  '→': 'arrow-right',
  '←': 'arrow-left',
  '↑': 'arrow-up',
  '↓': 'arrow-down',
  '↔': 'arrow-left-right',
  '⇄': 'arrow-right-left',
  '⇆': 'arrow-left-right',
  '⇋': 'arrow-left-right',
  '⬌': 'arrow-left-right',
  '↕': 'arrow-up-down',
  '⇕': 'arrow-up-down',
  '⇅': 'arrow-down-up',
  '↗': 'arrow-up-right',
  '➶': 'arrow-up-right',
  '↵': 'corner-down-left',
  '↩': 'undo-2',
  '↪': 'redo-2',
  '↶': 'undo',
  '↷': 'redo',
  '↺': 'rotate-ccw',
  '↻': 'rotate-cw',
  '🔄': 'refresh-cw',
  '➤': 'arrow-right',
  '➜': 'arrow-right',
  '⬆': 'arrow-up',
  '⬇': 'download',
  '✕': 'x',
  '✖': 'x',
  '✓': 'check',
  '✔': 'check',
  '☑': 'square-check',
  '✅': 'circle-check',
  '✚': 'plus',
  '⌫': 'delete',
  '⚙': 'settings',
  '☰': 'menu',
  '❔': 'circle-help',
  '⚠': 'triangle-alert',
  '🚫': 'ban',
  '✦': 'sparkle',
  '✧': 'sparkle',
  '✶': 'sparkle',
  '✥': 'sparkle',
  '✨': 'sparkles',
  '★': 'star',
  '⭐': 'star',
  '🌟': 'star',
  '▾': 'chevron-down',
  '▼': 'chevron-down',
  '▲': 'chevron-up',
  '◀': 'chevron-left',
  '▶': 'play',
  '⏮': 'skip-back',
  '⏭': 'skip-forward',
  '⏏': 'log-out',
  '◆': 'diamond',
  '◈': 'diamond',
  '❖': 'diamond',
  '⬡': 'hexagon',
  '🔺': 'triangle',
  '🔻': 'triangle',
  '●': 'circle',
  '○': 'circle',
  '◦': 'dot',
  '◌': 'circle-dashed',
  '◉': 'circle-dot',
  '◎': 'circle-dot',
  '◐': 'contrast',
  '◧': 'contrast',
  '■': 'square',
  '◻': 'square',
  '⬚': 'square-dashed',
  '▦': 'grid-3x3',
  '▧': 'grid-2x2',
  '▥': 'columns-3',
  '❚': 'pause',
  '🔒': 'lock',
  '🔓': 'lock-open',
  '🔗': 'link',
  '🪢': 'link-2',
  '🗑': 'trash-2',
  '✎': 'pencil',
  '✏': 'pencil',
  '🖌': 'brush',
  '🖊': 'pen-line',
  '🎨': 'palette',
  '🔍': 'search',
  '🔎': 'search',
  '🧐': 'search',
  '🕵': 'search',
  '👁': 'eye',
  '👀': 'eye',
  '🙈': 'eye-off',
  '🫣': 'eye-off',
  '🎲': 'dices',
  '🔥': 'flame',
  '⚡': 'zap',
  '💡': 'lightbulb',
  '🧪': 'flask-conical',
  '🧬': 'dna',
  '🩸': 'droplet',
  '💧': 'droplet',
  '🫧': 'droplets',
  '👥': 'users',
  '👫': 'users',
  '👪': 'users',
  '👤': 'user',
  '🧑': 'user',
  '🕴': 'user',
  '🙎': 'user',
  '🧍': 'person-standing',
  '🏃': 'person-standing',
  '👩': 'user-round',
  '👨': 'user-round',
  '🧔': 'user-round',
  '🧓': 'user-round',
  '🧒': 'baby',
  '👶': 'baby',
  '👸': 'crown',
  '👑': 'crown',
  '♛': 'crown',
  '🧙': 'wand-sparkles',
  '🧚': 'sparkles',
  '🙂': 'smile',
  '😊': 'smile',
  '☺': 'smile',
  '😉': 'smile',
  '😗': 'smile',
  '😏': 'smile-plus',
  '😆': 'laugh',
  '😂': 'laugh',
  '😁': 'laugh',
  '😐': 'meh',
  '😴': 'meh',
  '😳': 'meh',
  '😮': 'circle-alert',
  '😨': 'frown',
  '😢': 'frown',
  '🤢': 'frown',
  '😠': 'angry',
  '😤': 'angry',
  '🤨': 'annoyed',
  '🤔': 'circle-help',
  '🥸': 'glasses',
  '🌳': 'tree-deciduous',
  '🌲': 'tree-pine',
  '🏝': 'tree-palm',
  '🌱': 'sprout',
  '🪴': 'sprout',
  '🌿': 'leaf',
  '🍃': 'leaf',
  '🍂': 'leaf',
  '🌾': 'wheat',
  '🌰': 'nut',
  '🥚': 'egg',
  '🌸': 'flower',
  '🌹': 'flower',
  '🌻': 'flower',
  '❦': 'flower',
  '❧': 'flower',
  '🌺': 'flower-2',
  '🌷': 'flower-2',
  '🪷': 'flower-2',
  '🎐': 'wind',
  '☾': 'moon',
  '☽': 'moon',
  '🌙': 'moon',
  '🌒': 'moon',
  '🦇': 'moon',
  '🌃': 'moon-star',
  '☀': 'sun',
  '🏜': 'sun',
  '🌅': 'sunrise',
  '🌄': 'sunrise',
  '🌆': 'building-2',
  '🌊': 'waves',
  '❄': 'snowflake',
  '🧊': 'box',
  '☁': 'cloud',
  '🌧': 'cloud-rain',
  '🌫': 'cloud-fog',
  '🌩': 'cloud-lightning',
  '🌪': 'tornado',
  '🌀': 'tornado',
  '🌈': 'rainbow',
  '☂': 'umbrella',
  '⛰': 'mountain',
  '🏞': 'mountain-snow',
  '🌋': 'mountain',
  '🌍': 'earth',
  '🌐': 'globe',
  '🗺': 'map',
  '🧭': 'compass',
  '📍': 'map-pin',
  '📌': 'pin',
  '🛣': 'route',
  '🌌': 'orbit',
  '🪐': 'orbit',
  '🔭': 'telescope',
  '🛰': 'satellite',
  '🚀': 'rocket',
  '✈': 'plane',
  '⛵': 'sailboat',
  '⚓': 'anchor',
  '🚂': 'train-front',
  '🚆': 'train-front',
  '🚉': 'train-front',
  '🚲': 'bike',
  '👣': 'footprints',
  '🖼': 'image',
  '📸': 'camera',
  '🎥': 'video',
  '🎞': 'film',
  '📺': 'tv',
  '📼': 'video',
  '📻': 'radio',
  '💿': 'disc',
  '📱': 'smartphone',
  '💻': 'laptop',
  '🤖': 'bot',
  '🎷': 'music',
  '🎸': 'music',
  '🎻': 'music',
  '🕹': 'gamepad-2',
  '🎮': 'gamepad-2',
  '🧩': 'puzzle',
  '🃏': 'layers',
  '🎴': 'layers',
  '🧸': 'toy-brick',
  '📅': 'calendar',
  '🗓': 'calendar',
  '⏳': 'hourglass',
  '⌛': 'hourglass',
  '⏱': 'timer',
  '🕰': 'clock',
  '⌚': 'watch',
  '⚭': 'heart-handshake',
  '💍': 'gem',
  '📿': 'gem',
  '💎': 'gem',
  '♥': 'heart',
  '❤': 'heart',
  '🤍': 'heart',
  '💞': 'heart',
  '💘': 'heart',
  '💋': 'heart',
  '💔': 'heart-crack',
  '🤝': 'handshake',
  '🙏': 'hand-heart',
  '🤲': 'hand-heart',
  '👋': 'hand',
  '✋': 'hand',
  '💪': 'biceps-flexed',
  '🦵': 'footprints',
  '🦶': 'footprints',
  '👂': 'ear',
  '🧠': 'brain',
  '👃': 'scan-face',
  '👄': 'smile',
  '💄': 'brush',
  '♂': 'mars',
  '♀': 'venus',
  '⚧': 'venus-and-mars',
  '⚥': 'venus-and-mars',
  '⚮': 'venus-and-mars',
  '👕': 'shirt',
  '👖': 'shirt',
  '🩳': 'shirt',
  '🩲': 'shirt',
  '👗': 'shirt',
  '👔': 'shirt',
  '🎽': 'shirt',
  '🥼': 'shirt',
  '🧣': 'shirt',
  '🥋': 'shirt',
  '🧢': 'shirt',
  '🎩': 'shirt',
  '👟': 'footprints',
  '👞': 'footprints',
  '🥾': 'footprints',
  '🧦': 'footprints',
  '👓': 'glasses',
  '🕶': 'glasses',
  '🎒': 'backpack',
  '💼': 'briefcase',
  '⛑': 'hard-hat',
  '🪖': 'hard-hat',
  '🎓': 'graduation-cap',
  '✂': 'scissors',
  '💇': 'scissors',
  '🪒': 'scissors',
  '💈': 'scissors',
  '🧶': 'scissors',
  '🧵': 'scissors',
  '🎀': 'ribbon',
  '🎗': 'ribbon',
  '⚔': 'swords',
  '🗡': 'sword',
  '🏹': 'crosshair',
  '🛡': 'shield',
  '🏰': 'castle',
  '🏯': 'castle',
  '🏛': 'landmark',
  '⛩': 'landmark',
  '🗽': 'landmark',
  '🗿': 'landmark',
  '🏺': 'amphora',
  '🏭': 'factory',
  '🏢': 'building-2',
  '🏙': 'building-2',
  '🏫': 'school',
  '🏡': 'house',
  '🏘': 'house',
  '🛖': 'house',
  '⛺': 'tent',
  '🗼': 'tower-control',
  '🧱': 'brick-wall',
  '⛏': 'pickaxe',
  '🕳': 'circle',
  '☠': 'skull',
  '🚩': 'flag',
  '⚑': 'flag',
  '🎌': 'flag',
  '🏆': 'trophy',
  '🏅': 'medal',
  '🎖': 'medal',
  '📜': 'scroll',
  '📚': 'library',
  '📄': 'file-text',
  '📑': 'files',
  '📋': 'clipboard',
  '🧾': 'receipt',
  '📇': 'contact',
  '🗂': 'folder',
  '📊': 'chart-bar',
  '📉': 'trending-down',
  '📐': 'ruler',
  '🔖': 'bookmark',
  '🏷': 'tag',
  '✉': 'mail',
  '🧧': 'mail',
  '💬': 'message-circle',
  '🔔': 'bell',
  '💾': 'save',
  '💳': 'credit-card',
  '🎟': 'ticket',
  '🖨': 'printer',
  '🪄': 'wand-sparkles',
  '🔮': 'sparkles',
  '🎉': 'party-popper',
  '🎭': 'drama',
  '🎯': 'target',
  '🕸': 'network',
  '⚛': 'atom',
  '🛋': 'sofa',
  '🕯': 'flame',
  '🐉': 'flame',
  '🐲': 'flame',
  '🦔': 'paw-print',
  '🐐': 'paw-print',
  '🐑': 'paw-print',
  '🦒': 'paw-print',
  '🕊': 'bird',
  '🎏': 'fish',
  '🍝': 'utensils',
  '🍙': 'utensils',
  '🥟': 'utensils',
  '🍩': 'circle',
  '🍥': 'circle-dot',
  '🎎': 'users',
  '🏮': 'lamp',
  '♾': 'infinity',
  '☯': 'contrast',
  '◢': 'triangle'
}

/** Strip variation selectors / skin tones so '⚔️' and '⚔' resolve alike. */
const bare = (s) =>
  Array.from(s)
    .filter((ch) => {
      const cp = ch.codePointAt(0)
      return cp !== 0xfe0e && cp !== 0xfe0f && !(cp >= 0x1f3fb && cp <= 0x1f3ff)
    })
    .join('')

/** The canonical icon name for any icon value (name, alias or legacy glyph). */
export function resolveIcon(value) {
  if (!value) return null
  const v = String(value)
  if (CUSTOM[v] || LUCIDE[v]) return v
  if (ALIASES[v]) return ALIASES[v]
  const b = bare(v).trim()
  return LEGACY_GLYPHS[b] || LEGACY_GLYPHS[v] || null
}

export function hasIcon(value) {
  return resolveIcon(value) != null
}

// Flat, self-closing SVG markup → [tag, attrs] pairs (Lucide's own format).
function compile(markup) {
  const out = []
  for (const m of markup.matchAll(/<(\w+)([^>]*?)\/>/g)) {
    const attrs = {}
    for (const a of m[2].matchAll(/([\w-]+)="([^"]*)"/g)) attrs[a[1]] = a[2]
    out.push([m[1], attrs])
  }
  return out
}
const CUSTOM_NODES = Object.fromEntries(Object.entries(CUSTOM).map(([k, v]) => [k, compile(v)]))

/** The [tag, attrs][] node list for an icon value, or null if unknown. */
export function iconNode(value) {
  const name = resolveIcon(value)
  if (!name) return null
  return CUSTOM_NODES[name] || LUCIDE[name] || null
}

// (CUSTOM shadows a few Lucide names, e.g. map — list each name once)
export const ICON_NAMES = [...new Set([...Object.keys(CUSTOM), ...Object.keys(LUCIDE)])]
export { ALIASES as ICON_ALIASES }
