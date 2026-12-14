// The Style Studio's catalogue — pure data + helpers, no Vue/store imports.
//
// Styling lives on two LAYERS, and the studio keeps them visibly apart:
//   app  — the foundation every view paints on: theme, accent, the shared
//          palette (gender + bond colours read by every view) and the person
//          profile's presentation.
//   view — what only the current view does with that foundation (graph nodes
//          and lines, timeline lifelines, directory cards, a map's style).
// Each layer is split into CHAPTERS (one shown at a time, instead of one long
// stacked scroll). Every control has an ENTRY here so search can find it and
// jump straight to it, and chapters list the setting keys they own so the
// studio can show "tuned" dots and reset a single chapter.

export type StyleLayer = 'app' | 'view'
/** Which settings object a chapter's keys live in. */
export type StyleSource = 'graph' | 'timeline' | 'groups' | 'store'

export interface StyleChapter {
  id: string
  icon: string
  labelKey: string
  /** Setting keys this chapter owns (for tuned dots + chapter reset). */
  keys?: string[]
  source?: StyleSource
  /** Program-mode gate: 'full' = Advanced only; 'basic' = Standard and up. */
  cap?: 'full' | 'basic'
}

export interface StyleEntry {
  /** 'app' or a view id ('graph', 'timeline', 'directory', 'map'). */
  scope: string
  chapter: string
  /** Matches the control row's data-skey attribute. */
  key: string
  labelKey: string
  /** Extra search words (English; the translated label is searched too). */
  words?: string
  /** Program-mode gate for a single control ('full' = Advanced only). */
  cap?: 'full'
}

/** The view ids the icon rail can show, in rail order (for the reach strip). */
export const RAIL_VIEWS = ['graph', 'directory', 'relationships', 'timeline', 'groups', 'map']

/**
 * The graph's Physics chapter: the Organic layout's forces, in display order.
 * `advanced` rows need Advanced mode (Standard gets the lighter set); `demo`
 * names the explainer picture (style/PhysicsDemo.vue); `format` how the value
 * reads (pct | times | px | abs | raw).
 */
export interface PhysicsControl {
  key: string
  labelKey: string
  helpKey: string
  min: number
  max: number
  step: number
  def: number
  format: 'pct' | 'times' | 'px' | 'abs' | 'raw'
  demo: string
  advanced?: boolean
  words: string
}
const PH = 'physics.'
export const PHYSICS_CONTROLS: PhysicsControl[] = [
  {
    key: 'centerGravity',
    labelKey: PH + 'gravity',
    helpKey: PH + 'help.gravity',
    min: 0,
    max: 1,
    step: 0.05,
    def: 0,
    format: 'pct',
    demo: 'gravity',
    words: 'centre center gravity pull middle compact force'
  },
  {
    key: 'linkDistance',
    labelKey: 'graphStyle.labels.linkDistance',
    helpKey: PH + 'help.linkDistance',
    min: 60,
    max: 300,
    step: 5,
    def: 160,
    format: 'raw',
    demo: 'linkDistance',
    words: 'spacing length layout force'
  },
  {
    key: 'genPull',
    labelKey: PH + 'genPull',
    helpKey: PH + 'help.genPull',
    min: 0,
    max: 1,
    step: 0.05,
    def: 0,
    format: 'pct',
    demo: 'genPull',
    words: 'generation rows top bottom alignment hierarchy force'
  },
  {
    key: 'linkStrength',
    labelKey: PH + 'linkStrength',
    helpKey: PH + 'help.linkStrength',
    min: 0.2,
    max: 2,
    step: 0.05,
    def: 1,
    format: 'times',
    demo: 'linkStrength',
    advanced: true,
    words: 'stretch stretchiness spring stiffness elastic force'
  },
  {
    key: 'chargeStrength',
    labelKey: 'graphStyle.labels.repulsion',
    helpKey: PH + 'help.repulsion',
    min: -800,
    max: -50,
    step: 10,
    def: -380,
    format: 'abs',
    demo: 'repulsion',
    advanced: true,
    words: 'charge push apart layout force'
  },
  {
    key: 'collidePad',
    labelKey: PH + 'collidePad',
    helpKey: PH + 'help.collidePad',
    min: 0,
    max: 80,
    step: 2,
    def: 30,
    format: 'px',
    demo: 'collide',
    advanced: true,
    words: 'collision padding overlap gap room force'
  },
  {
    key: 'clusterStrength',
    labelKey: PH + 'clusterStrength',
    helpKey: PH + 'help.clusterStrength',
    min: 0,
    max: 1,
    step: 0.05,
    def: 0.5,
    format: 'pct',
    demo: 'cluster',
    advanced: true,
    words: 'tag cluster group neighbourhood neighborhood pull force'
  }
]
const PHYSICS_KEYS = PHYSICS_CONTROLS.map((c) => c.key)

export const APP_CHAPTERS: StyleChapter[] = [
  { id: 'theme', icon: 'sun-moon', labelKey: 'styleStudio.chapters.theme' },
  {
    id: 'palette',
    icon: 'palette',
    labelKey: 'styleStudio.chapters.palette',
    source: 'graph',
    keys: [
      'maleColor',
      'femaleColor',
      'unknownColor',
      'parentChildColor',
      'spouseColor',
      'adoptedColor',
      'parentSides',
      'fatherColor',
      'motherColor',
      'parentSideFade',
      'dynamicsWarm',
      'dynamicsCold'
    ]
  },
  { id: 'icons', icon: 'shapes', labelKey: 'styleStudio.chapters.icons' },
  { id: 'loading', icon: 'spool', labelKey: 'styleStudio.chapters.loading' },
  { id: 'profiles', icon: 'id-card', labelKey: 'styleStudio.chapters.profiles' },
  { id: 'auras', icon: 'sparkles', labelKey: 'styleStudio.chapters.auras' }
]

/** The Surface chapter's settings (graph and timeline alike; lib/surfaces). */
export const SURFACE_KEYS = ['backdrop', 'backdropGrain', 'backdropRelief', 'backdropFrame']

export const VIEW_CHAPTERS: Record<string, StyleChapter[]> = {
  graph: [
    { id: 'looks', icon: 'wand-sparkles', labelKey: 'styleStudio.chapters.looks' },
    {
      id: 'surface',
      icon: 'layers',
      labelKey: 'styleStudio.chapters.surface',
      source: 'graph',
      keys: SURFACE_KEYS
    },
    {
      id: 'nodes',
      icon: 'circle-dot',
      labelKey: 'styleStudio.chapters.nodes',
      source: 'graph',
      keys: [
        'nodeShape',
        'nodeDecor',
        'decorColor',
        'nodeRadius',
        'nodeOpacity',
        'labelSize',
        'showLabels',
        'showAge',
        'glowOnHover',
        'starTwinkle',
        'highlightBreath'
      ]
    },
    {
      id: 'lines',
      icon: 'spline',
      labelKey: 'styleStudio.chapters.lines',
      source: 'graph',
      keys: [
        'linkRoute',
        'lineLooks',
        'linkOpacity',
        'lineCurvature',
        'parentChildWidth',
        'spouseWidth',
        'adoptedWidth'
      ]
    },
    {
      id: 'effects',
      icon: 'zap',
      labelKey: 'styleStudio.chapters.effects',
      source: 'graph',
      keys: ['lineFx', 'lineFxScope', 'lineFxSpeed', 'lineFxGlow', 'lineFxKeep']
    },
    {
      id: 'air',
      icon: 'cloud',
      labelKey: 'styleStudio.chapters.air',
      source: 'graph',
      keys: ['ambientFx', 'ambientColorA', 'ambientColorB', 'ambientDensity', 'renderQuality']
    },
    {
      id: 'camera',
      icon: 'rotate-3d',
      labelKey: 'styleStudio.chapters.camera',
      source: 'graph',
      keys: ['viewTilt', 'tiltAngle', 'tiltYaw']
    },
    {
      id: 'physics',
      icon: 'atom',
      labelKey: 'styleStudio.chapters.physics',
      source: 'graph',
      keys: PHYSICS_KEYS,
      cap: 'basic'
    }
  ],
  timeline: [
    { id: 'looks', icon: 'wand-sparkles', labelKey: 'styleStudio.chapters.looks' },
    {
      id: 'surface',
      icon: 'layers',
      labelKey: 'styleStudio.chapters.surface',
      source: 'timeline',
      keys: SURFACE_KEYS
    },
    {
      id: 'lines',
      icon: 'spline',
      labelKey: 'styleStudio.chapters.lifelines',
      source: 'timeline',
      keys: [
        'lifelineStyle',
        'lifelineWidth',
        'avatarSize',
        'shadows',
        'fxSpeed',
        'fxGlow',
        'fxKeep'
      ]
    },
    {
      id: 'canvas',
      icon: 'grid-3x3',
      labelKey: 'styleStudio.chapters.canvas',
      source: 'timeline',
      keys: [
        'connectors',
        'grid',
        'labels',
        'eventMarkers',
        'ageTicks',
        'eraIntensity',
        'leaveHomeAge'
      ]
    },
    {
      id: 'air',
      icon: 'cloud',
      labelKey: 'styleStudio.chapters.air',
      source: 'timeline',
      keys: ['ambientFx', 'ambientColorA', 'ambientColorB', 'ambientDensity']
    },
    {
      id: 'time',
      icon: 'unfold-vertical',
      labelKey: 'styleStudio.chapters.time',
      source: 'timeline',
      keys: ['timeWarp', 'warpStrength']
    },
    {
      id: 'camera',
      icon: 'rotate-3d',
      labelKey: 'styleStudio.chapters.camera',
      source: 'timeline',
      keys: ['viewTilt', 'tiltAngle', 'tiltYaw', 'arcLift']
    }
  ],
  directory: [{ id: 'cards', icon: 'id-card', labelKey: 'styleStudio.chapters.cards' }],
  map: [{ id: 'map', icon: 'map', labelKey: 'styleStudio.chapters.mapStyle' }],
  groups: [
    {
      id: 'shapes',
      icon: 'blend',
      labelKey: 'styleStudio.chapters.shapes',
      source: 'groups',
      keys: ['zoneStyle', 'membraneSoftness', 'lensGlow']
    }
  ]
}

/** Does this view have a style layer of its own? */
export function hasViewStyle(view: string): boolean {
  return !!VIEW_CHAPTERS[view]
}

/** The chapters a layer shows, after the program-mode gate. */
export function chaptersFor(scope: string, capsStyle = 'full'): StyleChapter[] {
  const list = scope === 'app' ? APP_CHAPTERS : VIEW_CHAPTERS[scope] || []
  return list.filter(
    (c) => !c.cap || c.cap === capsStyle || (c.cap === 'basic' && capsStyle === 'full')
  )
}

/** Is a single control visible at this program mode? */
export function entryVisible(e: StyleEntry, capsStyle = 'full'): boolean {
  return !e.cap || e.cap === capsStyle
}

const G = 'graphStyle.labels.'
const TL = 'timeline.style.'
const SF = 'styleStudio.surface.'

/** The Surface chapter's controls, the same in the graph and the timeline. */
function surfaceEntries(scope: string): StyleEntry[] {
  return [
    {
      scope,
      chapter: 'surface',
      key: 'backdrop',
      labelKey: 'styleStudio.chapters.surface',
      words:
        'background material texture paper papyrus silk bamboo stone marble slate bronze clay wood stele tablet board'
    },
    { scope, chapter: 'surface', key: 'backdropGrain', labelKey: SF + 'texture', words: 'grain' },
    {
      scope,
      chapter: 'surface',
      key: 'backdropRelief',
      labelKey: SF + 'carving',
      words: 'carve carved relief engrave engraved chisel emboss deboss incised'
    },
    {
      scope,
      chapter: 'surface',
      key: 'backdropFrame',
      labelKey: SF + 'frame',
      words: 'border edge'
    }
  ]
}

/** Every control the studio renders, for search. Labels reuse the keys the
 *  controls already display, so search reads exactly like the panel. */
export const STYLE_ENTRIES: StyleEntry[] = [
  // ── app ──
  {
    scope: 'app',
    chapter: 'theme',
    key: 'theme',
    labelKey: 'settings.theme.title',
    words: 'dark light ink medieval codex parchment mode'
  },
  {
    scope: 'app',
    chapter: 'theme',
    key: 'accent',
    labelKey: 'settings.accent.title',
    words: 'colour color highlight'
  },
  {
    scope: 'app',
    chapter: 'palette',
    key: 'maleColor',
    labelKey: 'data.gender.male',
    words: 'gender colour color'
  },
  {
    scope: 'app',
    chapter: 'palette',
    key: 'femaleColor',
    labelKey: 'data.gender.female',
    words: 'gender colour color'
  },
  {
    scope: 'app',
    chapter: 'palette',
    key: 'unknownColor',
    labelKey: G + 'unknown',
    words: 'gender colour color'
  },
  {
    scope: 'app',
    chapter: 'palette',
    key: 'parentChildColor',
    labelKey: 'data.relTypes.parent_child',
    words: 'line bond colour color'
  },
  {
    scope: 'app',
    chapter: 'palette',
    key: 'spouseColor',
    labelKey: 'data.relTypes.spouse',
    words: 'line bond colour color'
  },
  {
    scope: 'app',
    chapter: 'palette',
    key: 'adoptedColor',
    labelKey: 'data.relTypes.adopted',
    words: 'line bond colour color'
  },
  {
    scope: 'app',
    chapter: 'palette',
    key: 'parentSides',
    labelKey: 'graphLooks.sides.toggle',
    words: 'mother father parent side maternal paternal lineage line colour color'
  },
  {
    scope: 'app',
    chapter: 'palette',
    key: 'fatherColor',
    labelKey: 'graphLooks.sides.father',
    words: 'father paternal parent side line colour color'
  },
  {
    scope: 'app',
    chapter: 'palette',
    key: 'motherColor',
    labelKey: 'graphLooks.sides.mother',
    words: 'mother maternal parent side line colour color'
  },
  {
    scope: 'app',
    chapter: 'palette',
    key: 'parentSideFade',
    labelKey: 'graphLooks.sides.fade',
    words: 'gradient fade child parent side line'
  },
  {
    scope: 'app',
    chapter: 'palette',
    key: 'dynamicsWarm',
    labelKey: 'sentiment.style.warm',
    words: 'dynamics sentiment feeling warm love lens colour color'
  },
  {
    scope: 'app',
    chapter: 'palette',
    key: 'dynamicsCold',
    labelKey: 'sentiment.style.cold',
    words: 'dynamics sentiment feeling cold rival estranged lens colour color'
  },
  {
    scope: 'app',
    chapter: 'icons',
    key: 'iconStyle',
    labelKey: 'styleStudio.icons.title',
    words: 'icon family brush ink seal paper cut stitch gold gilded neon duotone tile line knot'
  },
  {
    scope: 'app',
    chapter: 'loading',
    key: 'loaderMotion',
    labelKey: 'styleStudio.loading.title',
    words: 'loading loader animation weave heartbeat ripple lantern knot spinner wait rotate'
  },
  {
    scope: 'app',
    chapter: 'loading',
    key: 'loadingTips',
    labelKey: 'styleStudio.loading.tips',
    words: 'tips hints loading screen help'
  },
  {
    scope: 'app',
    chapter: 'profiles',
    key: 'profileStyle',
    labelKey: 'styleStudio.profile.title',
    words: 'cinematic scroll person'
  },
  {
    scope: 'app',
    chapter: 'auras',
    key: 'auras',
    labelKey: 'styleStudio.chapters.auras',
    words: 'effect special aura glow crown flame frost halo sparkle tag trait ornament'
  },
  // ── graph ──
  {
    scope: 'graph',
    chapter: 'looks',
    key: 'themePreset',
    labelKey: 'graphStyle.groups.themes',
    words: 'preset look'
  },
  ...surfaceEntries('graph'),
  {
    scope: 'graph',
    chapter: 'surface',
    key: 'bgImage',
    labelKey: 'graphLooks.bg.title',
    words: 'image picture photo background map wallpaper upload place blend opacity'
  },
  { scope: 'graph', chapter: 'nodes', key: 'nodeShape', labelKey: G + 'shape' },
  {
    scope: 'graph',
    chapter: 'nodes',
    key: 'nodeDecor',
    labelKey: G + 'ornament',
    words: 'decor aura'
  },
  { scope: 'graph', chapter: 'nodes', key: 'nodeRadius', labelKey: G + 'nodeSize' },
  { scope: 'graph', chapter: 'nodes', key: 'nodeOpacity', labelKey: G + 'nodeOpacity' },
  {
    scope: 'graph',
    chapter: 'nodes',
    key: 'labelSize',
    labelKey: G + 'labelSize',
    words: 'name text font'
  },
  {
    scope: 'graph',
    chapter: 'nodes',
    key: 'showLabels',
    labelKey: G + 'showLabels',
    words: 'name'
  },
  { scope: 'graph', chapter: 'nodes', key: 'showAge', labelKey: G + 'showAge' },
  { scope: 'graph', chapter: 'nodes', key: 'glowOnHover', labelKey: G + 'glowOnHover' },
  {
    scope: 'graph',
    chapter: 'nodes',
    key: 'highlightBreath',
    labelKey: 'graphLooks.breath.toggle',
    words: 'highlight ring breathe breathing pulse border glow animate'
  },
  {
    scope: 'graph',
    chapter: 'nodes',
    key: 'starTwinkle',
    labelKey: G + 'starTwinkle',
    words: 'star constellation night sky departed deceased'
  },
  {
    scope: 'graph',
    chapter: 'lines',
    key: 'linkRoute',
    labelKey: G + 'lineType',
    words: 'route path curve elbow trident bezier straight'
  },
  {
    scope: 'graph',
    chapter: 'lines',
    key: 'lineLooks',
    labelKey: G + 'lineStyle',
    words: 'arrow arrowhead start end cap dash dotted double glow taper fade brush relationship'
  },
  { scope: 'graph', chapter: 'lines', key: 'linkOpacity', labelKey: G + 'lineOpacity' },
  { scope: 'graph', chapter: 'lines', key: 'lineCurvature', labelKey: G + 'lineCurvature' },
  {
    scope: 'graph',
    chapter: 'lines',
    key: 'widths',
    labelKey: G + 'width',
    words: 'thickness line'
  },
  {
    scope: 'graph',
    chapter: 'effects',
    key: 'lineFx',
    labelKey: 'graphStyle.groups.fx',
    words: 'neon river blood shader'
  },
  { scope: 'graph', chapter: 'effects', key: 'lineFxSpeed', labelKey: G + 'speed' },
  { scope: 'graph', chapter: 'effects', key: 'lineFxGlow', labelKey: G + 'glow' },
  {
    scope: 'graph',
    chapter: 'air',
    key: 'ambientFx',
    labelKey: 'graphStyle.groups.atmosphere',
    words: 'particles fireflies snow'
  },
  {
    scope: 'graph',
    chapter: 'air',
    key: 'renderQuality',
    labelKey: 'graphStyle.performance',
    words: 'quality speed fps'
  },
  {
    scope: 'graph',
    chapter: 'camera',
    key: 'viewTilt',
    labelKey: G + 'tilt',
    words: 'perspective 3d board'
  },
  { scope: 'graph', chapter: 'camera', key: 'tiltYaw', labelKey: G + 'tiltYaw', words: 'rotate' },
  ...PHYSICS_CONTROLS.map((c): StyleEntry => ({
    scope: 'graph',
    chapter: 'physics',
    key: c.key,
    labelKey: c.labelKey,
    words: c.words,
    ...(c.advanced ? { cap: 'full' as const } : {})
  })),
  // ── timeline ──
  {
    scope: 'timeline',
    chapter: 'looks',
    key: 'looks',
    labelKey: 'styleStudio.chapters.looks',
    words: 'preset'
  },
  ...surfaceEntries('timeline'),
  {
    scope: 'timeline',
    chapter: 'lines',
    key: 'lifelineStyle',
    labelKey: 'styleStudio.chapters.lifelines',
    words: 'tube glass glow effect'
  },
  {
    scope: 'timeline',
    chapter: 'lines',
    key: 'lifelineWidth',
    labelKey: TL + 'thickness',
    words: 'width'
  },
  {
    scope: 'timeline',
    chapter: 'lines',
    key: 'avatarSize',
    labelKey: TL + 'portraits',
    words: 'avatar photo'
  },
  { scope: 'timeline', chapter: 'lines', key: 'shadows', labelKey: TL + 'shadows' },
  {
    scope: 'timeline',
    chapter: 'canvas',
    key: 'connectors',
    labelKey: TL + 'segs.connectors',
    words: 'bonds'
  },
  { scope: 'timeline', chapter: 'canvas', key: 'grid', labelKey: TL + 'segs.grid', words: 'year' },
  {
    scope: 'timeline',
    chapter: 'canvas',
    key: 'labels',
    labelKey: TL + 'segs.labels',
    words: 'names'
  },
  { scope: 'timeline', chapter: 'canvas', key: 'eventMarkers', labelKey: TL + 'segs.eventMarkers' },
  { scope: 'timeline', chapter: 'canvas', key: 'ageTicks', labelKey: TL + 'ageTicks' },
  {
    scope: 'timeline',
    chapter: 'canvas',
    key: 'eraIntensity',
    labelKey: TL + 'eraWash',
    words: 'chronicle era'
  },
  {
    scope: 'timeline',
    chapter: 'canvas',
    key: 'leaveHomeAge',
    labelKey: TL + 'leaveHome',
    words: 'rivers household channel adult age'
  },
  {
    scope: 'timeline',
    chapter: 'air',
    key: 'ambientFx',
    labelKey: 'graphStyle.groups.atmosphere',
    words: 'particles fireflies snow'
  },
  {
    scope: 'timeline',
    chapter: 'time',
    key: 'timeWarp',
    labelKey: TL + 'timeWarp',
    words: 'warp stretch fisheye density births axis'
  },
  {
    scope: 'timeline',
    chapter: 'time',
    key: 'warpStrength',
    labelKey: TL + 'warpStrength',
    words: 'warp stretch fisheye'
  },
  {
    scope: 'timeline',
    chapter: 'camera',
    key: 'viewTilt',
    labelKey: TL + 'tilt',
    words: '3d perspective board'
  },
  { scope: 'timeline', chapter: 'camera', key: 'tiltAngle', labelKey: TL + 'tiltAngle' },
  {
    scope: 'timeline',
    chapter: 'camera',
    key: 'tiltYaw',
    labelKey: TL + 'tiltYaw',
    words: 'rotate turn'
  },
  {
    scope: 'timeline',
    chapter: 'camera',
    key: 'arcLift',
    labelKey: TL + 'arcLift',
    words: 'arcs height parallax 3d'
  },
  // ── groups ──
  {
    scope: 'groups',
    chapter: 'shapes',
    key: 'zoneStyle',
    labelKey: 'styleStudio.groups.shape',
    words: 'venn rings membrane overlap circle shared'
  },
  {
    scope: 'groups',
    chapter: 'shapes',
    key: 'membraneSoftness',
    labelKey: 'styleStudio.groups.softness',
    words: 'venn membrane fluid taut'
  },
  {
    scope: 'groups',
    chapter: 'shapes',
    key: 'lensGlow',
    labelKey: 'styleStudio.groups.lens',
    words: 'venn overlap intersection'
  },
  // ── directory / map ──
  {
    scope: 'directory',
    chapter: 'cards',
    key: 'cardStyle',
    labelKey: 'directory.cardStyle.title',
    words: 'holo neon poster'
  },
  {
    scope: 'map',
    chapter: 'map',
    key: 'mapStyle',
    labelKey: 'map.menu.style',
    words: 'parchment fantasy atlas'
  },
  { scope: 'map', chapter: 'map', key: 'mapBase', labelKey: 'map.menu.ground', words: 'sea land' }
]

/** Fold case + accents so "enso" finds "Ensō" and "Farge" finds "farge". */
export function foldText(s: string): string {
  return s.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase()
}

export interface StyleHit extends StyleEntry {
  label: string
  score: number
}

/**
 * Rank entries against a query. `label(entry)` returns the entry's display
 * text in the UI language (the studio passes `t(entry.labelKey)`). Every
 * query word must match the label, the chapter name or the extra words;
 * label prefix hits rank first, then label substring, then the rest. Within
 * a score, the app layer and then `prefer` (the current view) come first.
 */
export function searchStyleEntries(
  entries: StyleEntry[],
  query: string,
  label: (e: StyleEntry) => string,
  chapterLabel: (e: StyleEntry) => string = () => '',
  prefer = ''
): StyleHit[] {
  const words = foldText(query).split(/\s+/).filter(Boolean)
  if (!words.length) return []
  const hits: StyleHit[] = []
  for (const e of entries) {
    const text = label(e)
    const own = foldText(text)
    const hay = own + ' ' + foldText(chapterLabel(e)) + ' ' + foldText(e.words || '')
    if (!words.every((w) => hay.includes(w))) continue
    const first = words[0]
    const score =
      own.startsWith(first) || own.includes(' ' + first) ? 0 : own.includes(first) ? 1 : 2
    hits.push({ ...e, label: text, score })
  }
  const rank = (h: StyleHit) => (h.scope === 'app' ? 0 : h.scope === prefer ? 1 : 2)
  return hits.sort((a, b) => a.score - b.score || rank(a) - rank(b))
}

/** How many of `keys` differ from their defaults (a chapter's tuned count). */
export function countTuned(
  settings: Record<string, unknown>,
  defaults: Record<string, unknown>,
  keys: string[] = []
): number {
  let n = 0
  for (const k of keys) if (k in defaults && settings[k] !== defaults[k]) n++
  return n
}

/** The defaults for just `keys` — the patch that resets one chapter. */
export function defaultsPatch(
  defaults: Record<string, unknown>,
  keys: string[] = []
): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const k of keys) if (k in defaults) out[k] = defaults[k]
  return out
}

/**
 * Direction of travel between two chapters in a strip, for the slide
 * transition: +1 = moving right (content enters from the right).
 */
export function chapterDirection(list: StyleChapter[], from: string, to: string): 1 | -1 {
  return list.findIndex((c) => c.id === to) >= list.findIndex((c) => c.id === from) ? 1 : -1
}
