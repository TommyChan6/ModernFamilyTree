import { defineStore } from 'pinia'
import { ref, computed, watch, nextTick, toRaw } from 'vue'
import { reconcileRows } from './reconcile'
import { createMediaSlice } from './mediaSlice'
import { createSourcesSlice } from './sourcesSlice'
import { createCalendarsSlice } from './calendarsSlice'
import { api, onUndoableMutation, onReadOnlyRefusal } from '../api'
import { beginVisit, endVisit } from '../api/visit'
import { planHasFeature } from '../../../shared/auth'
import { isPaidPlan, planHasPerk } from '../../../shared/billing'
import { setSessionToken, clearSessionToken, getSessionToken } from '../api/session'
import { latestDataYear } from './currentYear.js'
import { locale, setLocale, isSupportedLocale, translate } from '../i18n'
import { defaultNameLabel } from '../lib/dataLabels'
import { accentVars, normalizeHex, DEFAULT_ACCENT } from '../lib/accent.js'
import { DEFAULT_ICON_STYLE, isIconStyle } from '../lib/iconStyles'
import { LOADER_SETTINGS } from '../components/loader/loaderMotions'
import { revealTransition } from '../lib/themeReveal.js'
import { installInkAssets } from '../lib/inkArt'
import { installMedievalAssets } from '../lib/medievalArt'
import { toast } from '../lib/dialogs.js'
import { resolveAuras } from '../../../shared/auras'
import { SmartContext, followsTime, membershipIndex } from '../../../shared/smartTags'
import { computeFingerprintFeatures } from '../../../shared/fingerprint'
import { folderIndex } from '../../../shared/folders'
import { anomalyIndex } from '../../../shared/anomalies'
import { moreCurrent } from '../../../shared/timeframes'
import { worldlineIndex } from '../../../shared/physicalAge'
import { publishWorldlines } from '../lib/physicalAges'
import { dynamicsPalette as resolveDynamicsPalette } from '../../../shared/sentiment'
import { sanitizeLineLooks } from '../components/graph/lineLooks'
import { parseWheelSlots, wheelSettingKey } from '../components/wheel/wheelCore'

/** Validate the saved Sheet layout JSON: widths are clamped positive numbers,
 *  hidden is a string list, sort is { key, dir: ±1 } or null. Anything else
 *  falls back to the defaults. */
function parseSheetPrefs(raw) {
  let v = null
  try {
    v = raw ? JSON.parse(raw) : null
  } catch {
    v = null
  }
  const widths = {}
  if (v?.widths && typeof v.widths === 'object') {
    for (const [k, w] of Object.entries(v.widths)) {
      if (Number.isFinite(w)) widths[k] = Math.min(900, Math.max(48, Math.round(w)))
    }
  }
  const hidden = Array.isArray(v?.hidden) ? v.hidden.filter((k) => typeof k === 'string') : []
  const sort =
    typeof v?.sort?.key === 'string' && (v.sort.dir === 1 || v.sort.dir === -1)
      ? { key: v.sort.key, dir: v.sort.dir }
      : null
  return { widths, hidden, sort }
}

export const useMainStore = defineStore('main', () => {
  // ── Account / session ─────────────────────────────────────────────────────
  const authUser = ref(null) // { id, username, plan, created_at } or null
  const authUsage = ref(null) // { projects, maxProjects, persons, … } or null
  const authReady = ref(false) // true once the stored session was checked
  // A passwordless "look around" visitor. Guests are held to Standard mode —
  // Advanced (physics, Labs, 3D) is a signed-in-account affordance.
  const isGuest = computed(() => authUser.value?.plan === 'guest')

  // ── Supabase Auth (hosted web build only) ─────────────────────────────────
  // Active only when the app runs against the hosted Postgres backend
  // (VITE_API_BACKEND=supabase). Login is Supabase Auth's own email/password;
  // `user` / `session` mirror its state, and `authUser` above is derived from
  // `user` so the rest of the app (AccountMenu, undo gating, caps) is unchanged.
  const usingSupabase = import.meta.env.VITE_API_BACKEND === 'supabase'
  const user = ref(null) // the raw Supabase auth user, or null
  const session = ref(null) // the raw Supabase session, or null

  // ── Project management ────────────────────────────────────────────────────
  const projects = ref([])
  const activeProjectId = ref(null)

  // ── State ──────────────────────────────────────────────────────────────────
  const persons = ref([])
  const fieldDefs = ref([]) // trait definitions (FieldDef[]), ordered by `order`
  const fieldValues = ref([]) // per-person trait values (FieldValue[])
  const relationships = ref([])
  const relTypes = ref([]) // RelationshipTypeDef[], ordered by `order`
  const tags = ref([])
  const entityTags = ref([]) // the entity↔tag membership join rows
  const scenes = ref([]) // every saved Scene of the project, all views
  const sceneTags = ref([]) // tag placements ("Groups"): {id, scene_id, tag_id, x, y, visible}
  const characters = ref([]) // CharacterDocs (experimental Character view)
  const maps = ref([]) // MapDocs (the Map view)
  const eras = ref([]) // the chronicle: named stretches of time (shared/chronicle.ts)
  const events = ref([]) // the chronicle: story events with their cast
  const folders = ref([]) // the Directory roster's folder tree (shared/folders.ts)
  const anomalies = ref([]) // special statuses binding people (shared/anomalies.ts)
  // Sources & citations + confidence + the Certainty lens (store/sourcesSlice.js)
  const sourcesSlice = createSourcesSlice({ api, adoptRows, fieldValues, relationships, persons })
  // Custom calendars + the display calendar (store/calendarsSlice.js)
  const calendarsSlice = createCalendarsSlice({ api, adoptRows, persons })
  // Graph scene background pictures: [{ id, file_path }] (shared/sceneBackdrop.ts;
  // each scene's placement lives in its layouts bag, pointing here by id)
  const backdropImages = ref([])
  // The era / event editor dialog (ChronicleEditor.vue, mounted once in App):
  // { kind: 'era' | 'event', data: {…draft} } or null.
  const chronicleEditor = ref(null)
  const activeMapId = ref(null) // the map the Map view shows (per project)
  // Which scene is open, per spatial view ('groups' | 'graph' | 'timeline').
  const activeSceneIds = ref({ groups: null, graph: null, timeline: null })
  const draggingPersonId = ref(null) // person being dragged from the member list
  const selectedPersonId = ref(null)
  const selectedPersonIds = ref([]) // multi-selection set (graph canvas shift-click)
  const selectedRelationshipIds = ref([]) // multi-selected bonds (graph marquee)
  // Graph marquee selection: which object kinds it captures / the action pane
  // narrows to ('both' | 'nodes' | 'bonds'), the region shape, and whether a
  // marquee selection is currently the active one (drives the action pane mode).
  const selectionFilter = ref('both')
  const marqueeTool = ref('box') // 'box' | 'lasso'
  const marqueeActive = ref(false)
  const lastMarquee = ref({ personIds: [], relIds: [] }) // full capture, re-filtered live
  const inspectorTab = ref('directory') // right dock tab: 'inspector' | 'directory'
  const modalOpen = ref(false)
  const formOpen = ref(false)
  const editingPerson = ref(null)
  // 'dark' | 'light' | 'ink' | 'medieval' — ink (水墨) is a light, rice-paper
  // theme with calligraphy and a cinnabar accent (styles/ink.css,
  // lib/inkArt.ts); medieval is an illuminated codex on vellum with lapis and
  // gold (styles/medieval.css, lib/medievalArt.ts).
  const theme = ref('light') // new installs open on the Imperial paper theme
  const THEMES = ['dark', 'light', 'ink', 'medieval']
  /** Renderers' `isLight` flag — ink and medieval paint on pale paper too. */
  const isLightTheme = computed(() => theme.value !== 'dark')
  const isInk = computed(() => theme.value === 'ink')
  const isMedieval = computed(() => theme.value === 'medieval')
  // The plain theme to return to when the ink / medieval toggle is switched
  // off (session only).
  const returnTheme = ref('light')
  const accent = ref(DEFAULT_ACCENT) // user accent color (hex) — see lib/accent.js
  // How icons are drawn (lib/iconStyles.ts, styles/iconStyles.css) and what the
  // loading screen plays (components/loader/) — device-level, like the theme.
  const iconStyle = ref(DEFAULT_ICON_STYLE)
  const loaderMotion = ref('weave') // a LOADER_MOTIONS id, or 'rotate'
  const loadingTips = ref(true)
  const settingsOpen = ref(false) // the Style Studio (components/style/StyleStudio.vue)
  // Which studio layer is in front: 'view' (this view's own style) or 'app'
  // (the foundation every view paints on). Session only.
  const styleLayer = ref('view')
  const appSettingsOpen = ref(false) // the app-wide Settings modal (language, help, feedback)
  const appSettingsTab = ref('general') // which Settings tab opens (see openAppSettings)
  const userPageOpen = ref(false) // the full-screen profile / account page
  const projectsPageOpen = ref(false) // the full-screen Projects library page
  const browsePageOpen = ref(false) // the full-screen Browse (community trees) page
  // The full-screen Documentation page and the topic it shows ('' = its home).
  const docsPageOpen = ref(false)
  const docsTopic = ref('')
  /** Any full-screen page covering the workspace (views pause their hotkeys). */
  const fullPageOpen = computed(
    () => userPageOpen.value || projectsPageOpen.value || browsePageOpen.value || docsPageOpen.value
  )
  // A read-only VISIT of someone else's shared tree (opened from Browse; see
  // api/visit.ts). null when the viewer is in their own project, else
  // { project, browseId, title, author, returnProjectId, returnView }.
  const visiting = ref(null)
  /** True while visiting: every edit affordance hides and data writes are refused. */
  const readOnly = computed(() => visiting.value !== null)
  // Media attachments (audio / video / PDF) — store/mediaSlice.js
  const mediaSlice = createMediaSlice({ adoptRows, refreshUsage, readOnly })
  // Monetization (src/shared/billing.ts, docs/MONETIZATION.md): the pricing /
  // checkout dialog, plus the server's view of the account's subscription.
  const pricingOpen = ref(false)
  const pricingContext = ref({}) // { reason: 'menu'|'quota'|'ads'|'feature', detail?, plan? }
  const billingCatalog = ref(null) // billing:catalog — provider mode ('sandbox'|'none')
  const billingStatus = ref(null) // billing:status — { plan, subscription, invoices }
  // Cinematic transition curtain: a full-screen animated overlay shown during
  // sign in / out, project switches, and opening the profile. It doubles as a
  // loading screen — `runWithCurtain` keeps it up for the work plus a minimum
  // play time so the animation always completes. { active, kind, label, sub }.
  const curtain = ref({ active: false, kind: 'login', label: '', sub: '' })
  // Display language. The i18n `locale` ref is the source of truth for
  // rendering; this store field mirrors it so components already wired to the
  // store stay reactive, and persistence flows through globalSettings.
  const language = ref(locale.value)
  const lockNodes = ref(false)
  const lockLines = ref(false)
  const relPopup = ref(null)
  const cleanView = ref(false)
  // Time drag (graph Birth layout + timeline toggle): dragging people up/down
  // retimes their lives instead of only moving them on screen.
  const timeDrag = ref(false)
  // Current year. `userCurrentYear` is the explicit user override (null = follow
  // the data). While it's null the current year tracks the latest year present
  // in the data; once the user sets a value it stays pinned there regardless of
  // newly added later dates. `currentDate` ({ year } | null) is the effective
  // value every view reads.
  const userCurrentYear = ref(null)
  const autoCurrentYear = computed(() => latestDataYear(persons.value, relationships.value))
  const currentDate = computed(() => {
    const y = userCurrentYear.value ?? autoCurrentYear.value
    return y != null ? { year: y } : null
  })
  // The saved checkpoint: the user's last explicit Save of the project's
  // arrangement (scenes + placements + current-year override). Everything
  // autosaves; this is what Revert goes back to. null = never saved one.
  const checkpoint = ref(null)
  const activeView = ref('graph') // 'graph' | 'directory' | 'relationships' | 'timeline' | 'groups' | 'map'
  // What this project calls its entries ('Person', 'Character', 'Ship'…).
  // Per-project setting; the data layer keeps saying "person" regardless.
  const noun = ref('Person')
  // App-wide feature tier (progressive disclosure): 'simple' | 'standard' | 'advanced'
  const programMode = ref('standard')
  // Labs: the explicit opt-in for experimental features (Advanced mode only).
  const labsEnabled = ref(false)
  // Whether the Space (3D) controls hints were already shown once.
  const spaceHintSeen = ref(false)
  // The graph's Tab-hold action wheel: the user's 8 slot descriptors, or null
  // for the built-in defaults (see components/graph/wheelModes.js). Per project.
  const wheelSlots = ref(null)
  // The timeline / groups wheels' layouts (components/wheel/timelineWheel.ts,
  // groupsWheel.ts) — settings `wheelSlots:timeline` / `wheelSlots:groups`.
  const viewWheelSlots = ref({ timeline: null, groups: null })
  // The Directory Sheet's column layout: { widths: { colKey: px }, hidden:
  // [colKey], sort: { key, dir: 1|-1 } | null }. Per project; colKeys are
  // field-def ids or the sheet's derived columns (see people/sheetModel.ts).
  const sheetPrefs = ref({ widths: {}, hidden: [], sort: null })
  // Directory card style ('classic' | 'poster' | 'holo' | 'neon' | 'arcana').
  // Per-project setting; the picker lives in the Directory toolbar.
  const cardStyle = ref('classic')
  // 'scroll' = the 水墨 hanging scroll (立轴) — see people/PersonCard.vue
  const CARD_STYLES = ['classic', 'poster', 'holo', 'neon', 'arcana', 'scroll', 'moonfan']
  // Person profile (PersonModal) presentation: the cinematic default, or the
  // 水墨 handscroll ('scroll'). Per-project like the card style.
  const profileStyle = ref('cinematic')
  const PROFILE_STYLES = ['cinematic', 'scroll']
  // Directory viewing mode: the classic virtualized grid, one of the 3D card
  // stages (carousel ring / coverflow / hand fan / swipe deck), or a non-card
  // medium — 'hive' (honeycomb of hexagons) / 'reel' (a spinning drum of
  // film-strip rows) / 'sheet' (an editable spreadsheet of every trait).
  // Card style only applies to the card-based modes.
  const viewMode = ref('grid')
  const VIEW_MODES = [
    'grid',
    'wheel',
    'flow',
    'fan',
    'deck',
    'hive',
    'reel',
    'sheet',
    // Showcase mediums (the ✦ gallery in ViewModeSwitch)
    'roster',
    'codex',
    'board',
    'elements',
    'ranks',
    'bubbles',
    // 长卷 — a painted handscroll that unrolls through the family
    'handscroll'
  ]

  // Graph visual settings. GRAPH_SETTING_DEFAULTS is the single source of
  // truth for keys + defaults: init, reset, and the settings:getAll restore
  // (graph_* keys) all read from it, so adding a setting is a one-line change.
  const GRAPH_SETTING_DEFAULTS = {
    nodeRadius: 22,
    parentChildColor: '#8b6cc5',
    parentChildWidth: 1.8,
    spouseColor: '#d4af37',
    spouseWidth: 2,
    adoptedColor: '#2bb3a3',
    adoptedWidth: 1.8,
    maleColor: '#3a7bd5',
    femaleColor: '#c95fa0',
    unknownColor: '#5c6bc0',
    linkDistance: 160,
    chargeStrength: -380,
    // ── Physics chapter (Organic; components/graph/tagClusters.ts forces) ────
    linkStrength: 1, // spring stiffness × (0.2 stretchy … 2 stiff)
    centerGravity: 0, // pull toward the middle (0 = off, forceCenter only)
    collidePad: 30, // clearance around each node beyond its radius
    genPull: 0, // pull into rows by generation depth (0 = off)
    clusterStrength: 0.5, // how hard the tag strip's clusters pull (0..1)
    labelSize: 10,
    showLabels: true,
    showAge: false,
    lineCurvature: 0.04,
    glowOnHover: true,
    nodeOpacity: 1.0,
    linkOpacity: 0.6,
    // ── Aesthetics system (see components/graph/graphThemes.js) ─────────────
    nodeShape: 'circle', // circle|square|diamond|hexagon|shield|oval|octagon|heart|gravestone|plate|flatplate|star
    starTwinkle: true, // star nodes: the departed twinkle faintly (constellation skin)
    nodeDecor: 'none', // none|aura|runes|orbit|burst|pulse|enso
    decorColor: '#d4af37',
    linkRoute: 'organic', // organic|straight|arc|elbow|trident|circuit|wave|bezier|brush
    // How each relationship's line is painted — start · main line · end, for every
    // relationship ('*') and per relationship type (components/graph/lineLooks.ts).
    lineLooks: {},
    ambientFx: 'none', // none|fireflies|stars|petals|snow|embers|rain|motes|mist|plum
    ambientColorA: '#ffd27a',
    ambientColorB: '#7ac9ff',
    ambientDensity: 0.5,
    renderQuality: 'quality', // 'quality' | 'performance'
    themePreset: 'classic',
    // ── Line effects (components/graph/webgl/lineFx.js) ──────────────────────
    lineFx: 'none', // none|blood|river|neon|helix|ember|aurora|storm|stars|gilded
    lineFxScope: 'lineage', // lineage (parent→child) | family (+ couples) | all
    lineFxSpeed: 1, // animation speed ×
    lineFxGlow: 1, // glow strength ×
    lineFxKeep: false, // true = keep each relationship's own colour
    // ── Perspective tilt: the 2D layouts seen as a board in 3D ─────────────
    viewTilt: false,
    tiltAngle: 48, // degrees (8–64)
    tiltYaw: 0, // degrees the board is turned (-180–180), tilted view only
    // ── Relationship dynamics (the Dynamics lens; src/shared/sentiment.ts) ──
    dynamicsWarm: '', // '' = the theme's default warm
    dynamicsCold: '', // '' = the theme's default cold
    // ── Parent sides: parent → child lines in the parent's side colour ──────
    parentSides: false, // (components/graph/parentSides.ts)
    fatherColor: '', // '' = the male colour
    motherColor: '', // '' = the female colour
    parentSideFade: true, // the side colour fades toward the child's end
    // ── The highlight slot's ring slowly breathes (NodeMaterial) ─────────
    highlightBreath: true,
    // ── Surface: the material the graph is drawn on (lib/surfaces) ──────────
    backdrop: 'theme', // 'theme' (the theme's own backdrop) | a surface id: paper|stone|clay|wood…
    backdropGrain: 1, // texture strength 0..1 (0 = the flat tone)
    backdropRelief: 0, // 0..1: how deeply nodes and lines look carved into it
    backdropFrame: true // the surface's border around the view
  }
  const graphSettings = ref({ ...GRAPH_SETTING_DEFAULTS })
  // The Dynamics lens's warm↔cold ramp: the theme's defaults (muted ink-wash
  // tones on 水墨, lapis/vermilion on the codex) under the user's two picks.
  const dynamicsPalette = computed(() =>
    resolveDynamicsPalette(theme.value, {
      warm: graphSettings.value.dynamicsWarm,
      cold: graphSettings.value.dynamicsCold
    })
  )

  // Timeline visual settings (the Timeline's Style pane) — same persistence
  // scheme as the graph's (timeline_* keys, JSON values, type-checked restore).
  const TIMELINE_SETTING_DEFAULTS = {
    // classic | tube | glass | glow | a line-effect id (blood, river, neon, helix…)
    lifelineStyle: 'classic',
    lifelineWidth: 6,
    shadows: true,
    avatarSize: 1,
    connectors: 'curve', // curve | straight | hidden
    labels: 'full', // full | compact | hidden
    ageTicks: false, // decade ticks along each lifeline
    grid: 'bands', // bands | lines | none
    eraIntensity: 1,
    eventMarkers: 'pills', // pills | dots | hidden
    fxSpeed: 1,
    fxGlow: 1,
    fxKeep: false, // effects keep the person's colour instead of their own palette
    ambientFx: 'none',
    ambientColorA: '#ffd27a',
    ambientColorB: '#7ac9ff',
    ambientDensity: 0.5,
    // Time warp: stretch the year axis where births cluster (timeWarp.ts)
    timeWarp: false,
    warpStrength: 0.7,
    // Perspective tilt: the timeline laid down as a board (timelineTilt.ts);
    // family arcs rise off it by arcLift
    viewTilt: false,
    tiltAngle: 48,
    tiltYaw: 0,
    arcLift: 1,
    // Household rivers mode: unmarried adults get their own channel at this age
    leaveHomeAge: 25,
    // Surface: the material the timeline is drawn on (lib/surfaces)
    backdrop: 'theme',
    backdropGrain: 1,
    backdropRelief: 0,
    backdropFrame: true
  }
  const timelineSettings = ref({ ...TIMELINE_SETTING_DEFAULTS })

  // Groups view visual settings (the Style Studio's Groups layer) — groups_* keys,
  // same scheme as the timeline's.
  const GROUPS_SETTING_DEFAULTS = {
    zoneStyle: 'rings', // rings (discs + tethers) | venn (membranes wrap shared members)
    membraneSoftness: 0.5, // venn: 0 taut tendrils … 1 broad, fluid pull
    lensGlow: true // venn: shade the overlaps as lit lenses
  }
  const groupsSettings = ref({ ...GROUPS_SETTING_DEFAULTS })

  // ── Computed ───────────────────────────────────────────────────────────────
  const selectedPerson = computed(
    () => persons.value.find((p) => p.id === selectedPersonId.value) || null
  )
  const personCount = computed(() => persons.value.length)
  const coupleCount = computed(() => relationships.value.filter((r) => r.type === 'spouse').length)
  const activeProject = computed(
    () =>
      (visiting.value && visiting.value.project.id === activeProjectId.value
        ? visiting.value.project
        : null) ||
      projects.value.find((p) => p.id === activeProjectId.value) ||
      null
  )
  const groupsScenes = computed(() => scenes.value.filter((s) => s.view === 'groups'))
  const graphScenes = computed(() => scenes.value.filter((s) => s.view === 'graph'))
  const timelineScenes = computed(() => scenes.value.filter((s) => s.view === 'timeline'))
  /** The Groups view's active scene id (kept as an alias — that view predates
   *  the per-view map). */
  const activeSceneId = computed(() => activeSceneIds.value.groups)
  const activeScene = computed(() => scenes.value.find((s) => s.id === activeSceneId.value) || null)
  // O(1) membership lookups in both directions, rebuilt when the join changes:
  // tagsOf.get(entityId) → Tag[]; membersOf.get(tagId) → entityId[]
  const tagById = computed(() => new Map(tags.value.map((t) => [t.id, t])))
  // Smart tags (src/shared/smartTags.ts): members computed from each rule on
  // read, never stored. Only re-evaluated when a smart tag exists and its
  // inputs change; tagsOf / membersOf / the aura rows include them.
  // One context per data change (lazy indexes, shared with every as-of year).
  const smartBase = computed(() => {
    if (!tags.value.some((tg) => tg.source === 'derived')) return null
    return new SmartContext({
      persons: persons.value,
      defs: fieldDefs.value,
      values: fieldValues.value,
      relationships: relationships.value,
      relTypeRoles: relTypeRoles.value,
      entityTags: entityTags.value,
      tags: tags.value
    })
  })
  const smartMembers = computed(() => {
    const base = smartBase.value
    const out = new Map()
    if (!base) return out
    for (const tg of tags.value)
      if (tg.source === 'derived') out.set(tg.id, [...base.membersOfTag(tg.id)])
    return out
  })
  // Smart tags that follow the Time slider (rule.asOf): re-read as of the
  // scrubbed WHOLE year (smartAsOfYear, fed from useAsOf by
  // smartTags/useSmartTagTime.js; null = time travel off). Cached per year
  // until the data changes, and the merged map keeps its identity while a
  // scrub doesn't change anyone's membership — so nothing downstream
  // (tagsOf / membersOf / auras / views) recomputes for nothing.
  const smartAsOfYear = ref(null)
  let smartYearCache = { base: null, byYear: new Map() }
  const smartTimed = computed(() => {
    const y = smartAsOfYear.value
    const base = smartBase.value
    if (y == null || !base) return null
    const timed = tags.value.filter(followsTime)
    if (!timed.length) return null
    if (smartYearCache.base !== base) smartYearCache = { base, byYear: new Map() }
    let hit = smartYearCache.byYear.get(y)
    if (!hit) {
      const ctx = base.atYear(y)
      hit = new Map(timed.map((tg) => [tg.id, [...ctx.membersOfTag(tg.id)]]))
      if (smartYearCache.byYear.size >= 600) smartYearCache.byYear.clear()
      smartYearCache.byYear.set(y, hit)
    }
    return hit
  })
  let smartMerged = { base: null, timed: null, out: null }
  const sameLists = (a, b) => {
    if (a.size !== b.size) return false
    for (const [k, v] of a) {
      const w = b.get(k)
      if (!w || w.length !== v.length) return false
      for (let i = 0; i < v.length; i++) if (v[i] !== w[i]) return false
    }
    return true
  }
  const smartEffective = computed(() => {
    const base = smartMembers.value
    const timed = smartTimed.value
    if (!timed) return base
    const m = smartMerged
    if (m.base === base && m.timed && sameLists(m.timed, timed)) return m.out
    const out = new Map(base)
    for (const [k, v] of timed) out.set(k, v)
    smartMerged = { base, timed, out }
    return out
  })
  const membership = computed(() =>
    membershipIndex(tags.value, entityTags.value, smartEffective.value)
  )
  const tagsOf = computed(() => membership.value.tagsOf)
  const membersOf = computed(() => membership.value.membersOf)
  // Relationship-type lookup: relTypeByKey.get(rel.type) → RelationshipTypeDef.
  // Layout/render code reads def.weight and def.symmetryRole through this —
  // never type literals.
  const relTypeByKey = computed(() => new Map(relTypes.value.map((d) => [d.key, d])))
  // rel.type → symmetryRole, the shape the pure layout modules take.
  const relTypeRoles = computed(() => new Map(relTypes.value.map((d) => [d.key, d.symmetryRole])))
  // Trait lookups: fieldDefById.get(id) → FieldDef;
  // fieldValuesOf.get(personId) → Map(fieldId → FieldValue)
  const fieldDefById = computed(() => new Map(fieldDefs.value.map((d) => [d.id, d])))
  // A trait with a history (timeframes) has several rows: this map holds its
  // CURRENT row (timeframes.ts moreCurrent) — the as-of reads go through
  // components/timeframes/useAsOf.ts.
  const fieldValuesOf = computed(() => {
    const m = new Map()
    for (const v of fieldValues.value) {
      let pm = m.get(v.person_id)
      if (!pm) m.set(v.person_id, (pm = new Map()))
      const prev = pm.get(v.field_id)
      pm.set(v.field_id, prev ? moreCurrent(prev, v) : v)
    }
    return m
  })
  // Auras: the special effect each person wears, resolved from tag + trait
  // effects (src/shared/auras.ts). auraOf.get(personId) → ResolvedAura; the
  // graph and timeline read it at draw time. `counts` = bearers per source.
  const auraResolution = computed(() =>
    resolveAuras({
      tags: tags.value,
      entityTags: membership.value.rows,
      defs: fieldDefs.value,
      values: fieldValues.value,
      personIds: persons.value.map((p) => p.id)
    })
  )
  const auraOf = computed(() => auraResolution.value.byPerson)
  // What the Style Studio's Special effects chapter should open on
  // ({ kind: 'tag' | 'trait', id } | null) — set by openAuras().
  const auraFocus = ref(null)

  // Canonical, timestamp-free form of the arrangement state, for comparing the
  // working copy against the checkpoint.
  function arrangementFingerprint(sceneList, placements, userYear) {
    const s = sceneList
      .map(({ id, view, name, type, config, positions }) => ({
        id,
        view,
        name,
        type,
        config,
        positions
      }))
      .sort((a, b) => (a.id < b.id ? -1 : 1))
    const t = placements
      .map(({ id, scene_id, tag_id, x, y, visible }) => ({ id, scene_id, tag_id, x, y, visible }))
      .sort((a, b) => (a.id < b.id ? -1 : 1))
    return JSON.stringify({ s, t, y: userYear ?? null })
  }

  // Capability flags derived from the program mode — components read these
  // (never the mode itself) so features gate in exactly one place.
  //   Simple:   Graph + Directory only, one auto scene, Organic type only,
  //             no Focus / Style / tags
  //   Standard: all views, scenes, Focus + basic Style, manual tags
  //   Advanced: everything (full Style incl. physics sliders)
  const caps = computed(() => {
    // Plan switchboard (deployment plan Step 2.7): gated capabilities consult
    // the account's plan through PLAN_FEATURES before they may turn on — the
    // same clamp pattern as guests below. Free grants '*', so nothing changes
    // for anyone today; future paid tiers flip flags here, nowhere else.
    const allow = (flag) => planHasFeature(authUser.value?.plan, flag)
    // Guests never get Advanced — clamp the effective mode so every derived
    // capability (Labs, full Style, 3D Space, extra time controls) folds back
    // to Standard in one place. A plan without the 'advanced' flag clamps the
    // same way.
    const clamped =
      (isGuest.value || !allow('advanced')) && programMode.value === 'advanced'
        ? 'standard'
        : programMode.value
    const m = clamped
    const labs = m === 'advanced' && labsEnabled.value && allow('labs')
    return {
      views:
        m === 'simple'
          ? ['graph', 'directory']
          : visiting.value
            ? // A visit shows the tree's read-only views; the Map and Character
              // makers are editors (and shared trees don't carry maps yet).
              ['graph', 'directory', 'relationships', 'timeline', 'groups']
            : [
                'graph',
                'directory',
                'relationships',
                'timeline',
                'groups',
                'map',
                // The experimental Character view rides the same gate as Space 3D
                ...(labs && allow('character') ? ['character'] : [])
              ],
      scenes: m !== 'simple',
      typePicker: m !== 'simple',
      focus: m !== 'simple',
      /** 'none' | 'basic' (no physics sliders) | 'full' */
      style: m === 'simple' ? 'none' : m === 'standard' ? 'basic' : 'full',
      tags: m !== 'simple',
      /** Non-family relationship types in pickers (Simple = family band only). */
      relTypePicker: m !== 'simple',
      /** Creating/editing/deleting custom relationship types. */
      customRelTypes: m !== 'simple',
      /** Tuning a type's structural↔affinity weight (the physics of it). */
      tuneAffinity: m === 'advanced',
      /** The Labs toggle itself is an Advanced-mode affordance… */
      labs: m === 'advanced',
      /** Extra Time Travel transport (speed / reverse / event skip / loop);
       *  the slider itself is available in every mode. */
      timeControls: m === 'advanced',
      /** …and the experimental Space (3D) graph type needs it switched on too. */
      space3d: labs && allow('space3d'),
      /** The experimental Character view (buildable portraits). */
      character: labs && allow('character')
    }
  })

  function setLabsEnabled(on) {
    labsEnabled.value = !!on
    api.invoke('globalSettings:set', {
      key: 'labsEnabled',
      value: labsEnabled.value ? 'on' : 'off'
    })
  }

  // A hidden view must never stay active — whatever hid it (mode change, Labs
  // switched off, the guest clamp on sign-in), fall back to the graph.
  watch(caps, (c) => {
    if (!c.views.includes(activeView.value)) activeView.value = 'graph'
  })

  function markSpaceHintSeen() {
    spaceHintSeen.value = true
    api.invoke('globalSettings:set', { key: 'space3dHintSeen', value: 'yes' })
  }

  function setProgramMode(mode) {
    if (!['simple', 'standard', 'advanced'].includes(mode) || mode === programMode.value) return
    if (mode === 'advanced' && isGuest.value) return // Advanced is off-limits to guests
    programMode.value = mode
    api.invoke('globalSettings:set', { key: 'programMode', value: mode })
    // A hidden view must never stay active
    if (!caps.value.views.includes(activeView.value)) activeView.value = 'graph'
    if (mode === 'simple') settingsOpen.value = false
  }

  // The checkpoint's side only changes on Save/load — cached on its own so each
  // scene autosave serializes one arrangement, not two. Raw reads: the
  // fingerprint walks every position of every scene, and going through the
  // reactive proxies (thousands of tracked gets per scene) was the bulk of it.
  const checkpointFingerprint = computed(() => {
    const cp = checkpoint.value
    if (!cp) return null
    return arrangementFingerprint(
      Object.values(toRaw(cp).scenes || {}),
      Object.values(toRaw(cp).scene_tags || {}),
      cp.userCurrentYear
    )
  })
  const hasUnsavedChanges = computed(() => {
    const saved = checkpointFingerprint.value
    if (saved == null) return false // nothing to diverge from — first Save creates it
    // Track the lists (and each row's identity) reactively, then read raw.
    const sceneList = scenes.value.map((s) => toRaw(s))
    const placements = sceneTags.value.map((st) => toRaw(st))
    return arrangementFingerprint(sceneList, placements, userCurrentYear.value) !== saved
  })

  // The Groups view's display list: every tag placed in the active groups
  // scene, joined with its identity (tag) and members (entity_tags). Identity
  // is the TAG id — stable across scenes, so scene switches glide naturally.
  const activeGroups = computed(() => {
    const out = []
    for (const st of sceneTags.value) {
      if (st.scene_id !== activeSceneIds.value.groups) continue
      const tag = tagById.value.get(st.tag_id)
      if (!tag) continue
      out.push({
        id: tag.id,
        placement_id: st.id,
        name: tag.label,
        color: tag.color,
        icon: tag.icon,
        smart: tag.source === 'derived',
        member_ids: membersOf.value.get(tag.id) || [],
        x: st.x,
        y: st.y,
        visible: st.visible !== false
      })
    }
    return out
  })

  // Run an async task behind the transition curtain. The curtain shows the
  // given kind/label, stays up for at least `min` ms so the animation plays in
  // full even on instant operations, and comes down once the work is done.
  async function runWithCurtain(kind, label, task, opts = {}) {
    const { min = 900, sub = '' } = opts
    flushSettingWrites() // pending style writes belong to the project we're leaving
    curtain.value = { active: true, kind, label, sub }
    const started = Date.now()
    try {
      return await (typeof task === 'function' ? task() : task)
    } finally {
      const wait = Math.max(0, min - (Date.now() - started))
      if (wait) await new Promise((r) => setTimeout(r, wait))
      curtain.value = { ...curtain.value, active: false }
    }
  }

  // ── Account actions ───────────────────────────────────────────────────────
  // Auth mirrors the future hosted flow: register/login hand back a bearer
  // token the api seam then attaches to every request. After either succeeds
  // the user's data is (re)loaded exactly like a project switch.
  async function restoreSession() {
    try {
      if (!getSessionToken()) return false
      const res = await api.invoke('auth:session')
      if (!res.success) {
        clearSessionToken()
        return false
      }
      authUser.value = res.data.user
      authUsage.value = res.data.usage
      // A restored guest may carry a persisted Advanced setting (device-level,
      // applied before the session resolves) — clamp to Standard, same as sign-in.
      if (authUser.value?.plan === 'guest' && programMode.value === 'advanced') {
        programMode.value = 'standard'
      }
      return true
    } finally {
      authReady.value = true
    }
  }

  async function completeSignIn(res) {
    if (!res.success) return res
    setSessionToken(res.data.token)
    authUser.value = res.data.user
    // A persisted Advanced setting is device-level; a guest may inherit it.
    // Clamp to Standard locally without overwriting the device preference.
    if (authUser.value?.plan === 'guest' && programMode.value === 'advanced') {
      programMode.value = 'standard'
    }
    const name = authUser.value?.display_name || authUser.value?.username
    const welcome =
      authUser.value?.plan === 'guest'
        ? translate('storeMsg.welcomeGuest')
        : name
          ? translate('storeMsg.welcomeName', { name })
          : translate('storeMsg.welcome')
    await runWithCurtain(
      'login',
      welcome,
      async () => {
        await loadProjects()
        await loadAll()
      },
      { min: 1200, sub: translate('storeMsg.growingTree') }
    )
    refreshUsage()
    return res
  }

  function register({ username, password, acceptedTerms }) {
    return api.invoke('auth:register', { username, password, acceptedTerms }).then(completeSignIn)
  }

  function login({ username, password }) {
    return api.invoke('auth:login', { username, password }).then(completeSignIn)
  }

  function guestLogin() {
    return api.invoke('auth:guest').then(completeSignIn)
  }

  // Drop everything owned by the account so the next sign-in starts clean.
  // Shared by native logout and the Supabase signed-out transition.
  function clearWorkspace() {
    endVisit()
    visiting.value = null
    projects.value = []
    fingerprints.value = {}
    fingerprintProjectId.value = null
    activeProjectId.value = null
    persons.value = []
    fieldDefs.value = []
    fieldValues.value = []
    relationships.value = []
    relTypes.value = []
    tags.value = []
    entityTags.value = []
    scenes.value = []
    sceneTags.value = []
    characters.value = []
    maps.value = []
    activeSceneIds.value = { groups: null, graph: null, timeline: null }
    selectedPersonId.value = null
    selectedPersonIds.value = []
    selectedRelationshipIds.value = []
    marqueeActive.value = false
    modalOpen.value = false
    formOpen.value = false
    editingPerson.value = null
    relPopup.value = null
    checkpoint.value = null
    userCurrentYear.value = null
  }

  async function logout() {
    // On the hosted build, sign-out is Supabase's; the state teardown is shared.
    if (usingSupabase) return signOut()
    // Close the profile/projects pages first so they don't linger over the curtain.
    userPageOpen.value = false
    projectsPageOpen.value = false
    browsePageOpen.value = false
    docsPageOpen.value = false
    pricingOpen.value = false
    billingStatus.value = null
    await runWithCurtain(
      'logout',
      translate('storeMsg.signingOut'),
      async () => {
        await api.invoke('auth:logout')
        clearSessionToken()
        authUser.value = null
        authUsage.value = null
        clearWorkspace()
      },
      { min: 950, sub: translate('storeMsg.seeYouSoon') }
    )
  }

  // ── Supabase Auth actions (hosted web build) ──────────────────────────────
  // The supabase-js client persists its own session (localStorage) and attaches
  // the JWT to every query, so RLS just works once signed in. We lazy-import
  // the client so desktop/local builds never touch it (its module throws when
  // the .env is unset).
  let _sbClient = null
  function sbClient() {
    if (!_sbClient) _sbClient = import('../supabaseClient').then((m) => m.supabase)
    return _sbClient
  }

  // Derive the app's `authUser` from a Supabase user (or clear it). Keeps the
  // shape AccountMenu / caps expect; plan defaults to free (reads from the
  // profiles table can refine it later).
  function mirrorAuthUser(sbUser) {
    authUser.value = sbUser
      ? {
          id: sbUser.id,
          username: sbUser.email,
          plan: 'free',
          display_name: sbUser.user_metadata?.display_name || null,
          bio: null,
          avatar_hue: null,
          created_at: sbUser.created_at
        }
      : null
  }

  // Only (re)load data when the signed-in user actually changes, so the
  // repeated auth-state events supabase-js emits don't reload on every tick.
  let _loadedUserId = null
  async function applySupabaseSession(newSession, { initial = false } = {}) {
    session.value = newSession
    user.value = newSession?.user ?? null

    if (newSession?.user) {
      mirrorAuthUser(newSession.user)
      if (_loadedUserId === newSession.user.id) return
      _loadedUserId = newSession.user.id
      const load = async () => {
        await loadProjects()
        await loadAll()
      }
      // The very first restore on page load is silent; a fresh sign-in plays
      // the welcome curtain (same as the native flow).
      if (initial) await load()
      else {
        const name = newSession.user.email
        const welcome = name
          ? translate('storeMsg.welcomeName', { name })
          : translate('storeMsg.welcome')
        await runWithCurtain('login', welcome, load, {
          min: 1200,
          sub: translate('storeMsg.growingTree')
        })
      }
    } else {
      _loadedUserId = null
      mirrorAuthUser(null)
      clearWorkspace()
    }
  }

  // Called once on mount (hosted build). Resolves the stored session, then
  // keeps `user`/`session`/`authUser` in sync with Supabase for the app's life.
  async function initSupabaseAuth() {
    try {
      const supabase = await sbClient()
      const { data } = await supabase.auth.getSession()
      await applySupabaseSession(data.session, { initial: true })
      supabase.auth.onAuthStateChange((_event, newSession) => {
        applySupabaseSession(newSession)
      })
    } finally {
      authReady.value = true
    }
  }

  // { success, error?, needsConfirmation? }. With email confirmation on
  // (Supabase default) there is no session until the user confirms — the
  // login screen shows a "check your email" note in that case.
  async function signUp({ email, password }) {
    const supabase = await sbClient()
    const { data, error } = await supabase.auth.signUp({ email, password })
    if (error) return { success: false, error: error.message }
    return { success: true, needsConfirmation: !data.session }
  }

  // On success the onAuthStateChange listener does the data load (behind the
  // welcome curtain), so callers just need to know it worked.
  async function signIn({ email, password }) {
    const supabase = await sbClient()
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) return { success: false, error: error.message }
    return { success: true }
  }

  async function signOut() {
    userPageOpen.value = false
    projectsPageOpen.value = false
    browsePageOpen.value = false
    docsPageOpen.value = false
    pricingOpen.value = false
    billingStatus.value = null
    const supabase = await sbClient()
    await runWithCurtain(
      'logout',
      translate('storeMsg.signingOut'),
      // The listener fires SIGNED_OUT → applySupabaseSession(null) clears state.
      async () => {
        await supabase.auth.signOut()
      },
      { min: 950, sub: translate('storeMsg.seeYouSoon') }
    )
  }

  async function refreshUsage() {
    const res = await api.invoke('auth:usage')
    if (res.success) authUsage.value = res.data
  }

  // Profile fields only (display name / bio / avatar hue) — the handler
  // returns the fresh PublicUser, which replaces authUser wholesale.
  async function updateProfile(fields) {
    const res = await api.invoke('auth:updateProfile', fields)
    if (res.success) authUser.value = res.data
    return res
  }

  function changePassword({ currentPassword, newPassword }) {
    return api.invoke('auth:changePassword', { currentPassword, newPassword })
  }

  // Per-project headline counts for the profile page's project cards.
  // Returned (not stored) — the page fetches fresh numbers each open.
  async function fetchProjectsOverview() {
    fetchFingerprints() // the cards' mandalas, fetched alongside
    const res = await api.invoke('projects:overview')
    return res.success ? res.data.projects : []
  }

  // ── Family fingerprint (shared/fingerprint.ts → lib/familyFingerprint.ts) ──
  // Structural features per project for the mandala cover art. Non-active
  // projects come from `projects:fingerprints` (cached here); the active one
  // is derived live from the loaded rows — a lazy computed, so it only runs
  // while a mandala is on screen (the component debounces its redraws).
  const fingerprints = ref({}) // projectId → FingerprintFeatures
  const fingerprintProjectId = ref(null) // the large Family fingerprint dialog
  const activeFingerprint = computed(() => {
    if (!activeProjectId.value) return null
    return computeFingerprintFeatures({
      projectId: activeProjectId.value,
      persons: persons.value,
      relationships: relationships.value,
      typeRoles: relTypeRoles.value,
      tags: tags.value,
      entityTags: entityTags.value
    })
  })
  function fingerprintOf(projectId) {
    if (!projectId) return null
    if (projectId === activeProjectId.value) return activeFingerprint.value
    return fingerprints.value[projectId] ?? null
  }
  async function fetchFingerprints() {
    const res = await api.invoke('projects:fingerprints')
    if (res.success && res.data) fingerprints.value = { ...fingerprints.value, ...res.data }
  }
  function openFingerprint(projectId) {
    fingerprintProjectId.value = projectId || activeProjectId.value
    if (fingerprintProjectId.value && !fingerprintOf(fingerprintProjectId.value)) {
      fetchFingerprints()
    }
  }
  function closeFingerprint() {
    fingerprintProjectId.value = null
  }

  // ── Project actions ───────────────────────────────────────────────────────
  async function loadProjects() {
    const res = await api.invoke('projects:getAll')
    if (res.success) {
      projects.value = res.data.projects
      activeProjectId.value = res.data.activeProjectId
    }
  }

  async function createProject(name) {
    const res = await api.invoke('projects:create', { name: name || 'Unnamed Project' })
    if (res.success) {
      projects.value.push(res.data)
      refreshUsage()
      return res.data
    }
    if (res.error?.includes('limit')) toast(res.error, { tone: 'warning' })
    return null
  }

  async function renameProject(id, name) {
    const res = await api.invoke('projects:rename', { id, name })
    if (res.success) {
      const idx = projects.value.findIndex((p) => p.id === id)
      if (idx !== -1) projects.value[idx] = res.data
    }
  }

  // Card metadata (name / description / visibility / hue / favorite).
  // Returns the api envelope so the Projects page can surface errors inline.
  async function updateProject(id, patch) {
    const res = await api.invoke('projects:update', { id, ...patch })
    if (res.success) {
      const idx = projects.value.findIndex((p) => p.id === id)
      if (idx !== -1) projects.value[idx] = res.data
    }
    return res
  }

  async function duplicateProject(id, name) {
    const res = await api.invoke('projects:duplicate', { id, name })
    if (res.success) {
      projects.value.push(res.data)
      refreshUsage()
    }
    return res
  }

  /** Download a project (default: the active one) as a portable project
   *  file — see projects:export. Resolves { success, data: { file } }. */
  async function exportProjectFile(id = activeProjectId.value) {
    const res = await api.invoke('projects:export', { id })
    if (!res.success) return res
    const base =
      String(res.data.project?.name || 'project')
        .replace(/[\\/:*?"<>|]+/g, '')
        .trim() || 'project'
    const file = `${base}.familytree.json`
    const blob = new Blob([JSON.stringify(res.data, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = file
    a.click()
    // Revoking in the same tick can cancel the download in some browsers.
    setTimeout(() => URL.revokeObjectURL(url), 1000)
    return { success: true, data: { file } }
  }

  /** Import a project file's text as a NEW project (it does not switch to it). */
  async function importProjectFile(text) {
    let file
    try {
      file = JSON.parse(text)
    } catch {
      return { success: false, error: translate('storeMsg.notProjectFile') }
    }
    const res = await api.invoke('projects:import', { file })
    if (res.success) {
      projects.value.push(res.data)
      refreshUsage()
    }
    return res
  }

  async function deleteProject(id) {
    flushSettingWrites()
    const res = await api.invoke('projects:delete', { id })
    if (res.success) {
      projects.value = projects.value.filter((p) => p.id !== id)
      if (visiting.value) {
        // Mid-visit the workspace isn't the deleted project: just make sure
        // leaving the visit lands somewhere that still exists.
        if (visiting.value.returnProjectId === id) {
          visiting.value = { ...visiting.value, returnProjectId: res.data.newActiveProjectId }
        }
      } else if (res.data.newActiveProjectId) {
        await switchProject(res.data.newActiveProjectId)
      }
    }
  }

  async function switchProject(id) {
    if (visiting.value) {
      // Leaving a visit for one of the viewer's own projects.
      if (id === visiting.value.returnProjectId) return exitVisit({ toBrowse: false })
      endVisit()
      visiting.value = null
    }
    if (id === activeProjectId.value) return
    const target = projects.value.find((p) => p.id === id)
    await runWithCurtain(
      'switch',
      target?.name
        ? translate('storeMsg.opening', { name: defaultNameLabel(target.name) })
        : translate('storeMsg.switchingProject'),
      async () => {
        const res = await api.invoke('projects:setActive', { id })
        if (res.success) {
          activeProjectId.value = id
          // Reset UI state
          selectedPersonId.value = null
          selectedPersonIds.value = []
          selectedRelationshipIds.value = []
          marqueeActive.value = false
          modalOpen.value = false
          formOpen.value = false
          editingPerson.value = null
          relPopup.value = null
          userCurrentYear.value = null // revert to auto; restored from the project's saved layout
          // Reload data for new project
          await loadAll()
        }
      },
      { min: 850, sub: translate('storeMsg.loadingData') }
    )
  }

  // ── Data actions ──────────────────────────────────────────────────────────
  async function loadAll() {
    const [
      personsRes,
      fieldsRes,
      relsRes,
      relTypesRes,
      tagsRes,
      entityTagsRes,
      scenesRes,
      sceneTagsRes,
      charactersRes,
      mapsRes,
      erasRes,
      eventsRes,
      foldersRes,
      anomaliesRes,
      settingsRes,
      calendarsRes
    ] = await Promise.all([
      api.invoke('persons:getAll'),
      api.invoke('fields:list'),
      api.invoke('relationships:getAll'),
      api.invoke('relTypes:getAll'),
      api.invoke('tags:getAll'),
      api.invoke('entity_tags:getAll'),
      api.invoke('scenes:getAll'),
      api.invoke('scene_tags:getAll'),
      api.invoke('characters:getAll'),
      api.invoke('maps:getAll'),
      api.invoke('eras:getAll'),
      api.invoke('events:getAll'),
      api.invoke('folders:getAll'),
      api.invoke('anomalies:getAll'),
      api.invoke('settings:getAll'),
      api.invoke('calendars:getAll')
    ])
    // Calendars first: people dated in them read their ordinals on assignment.
    calendarsSlice.loadCalendars(calendarsRes, settingsRes.success ? settingsRes.data : {})
    if (personsRes.success) persons.value = personsRes.data
    if (fieldsRes.success) {
      fieldDefs.value = fieldsRes.data.defs
      fieldValues.value = fieldsRes.data.values
    }
    if (relsRes.success) relationships.value = relsRes.data
    if (relTypesRes.success) relTypes.value = relTypesRes.data
    if (tagsRes.success) tags.value = tagsRes.data
    if (entityTagsRes.success) entityTags.value = entityTagsRes.data
    if (scenesRes.success) scenes.value = scenesRes.data
    if (sceneTagsRes.success) sceneTags.value = sceneTagsRes.data
    if (charactersRes.success) characters.value = charactersRes.data
    if (mapsRes.success) maps.value = mapsRes.data
    // (A backend without the chronicle channels simply shows none.)
    eras.value = erasRes.success ? erasRes.data : []
    events.value = eventsRes.success ? eventsRes.data : []
    // (Likewise a backend without folders shows a plain roster.)
    folders.value = foldersRes.success ? foldersRes.data : []
    // (…and one without anomalies shows nobody special.)
    anomalies.value = anomaliesRes.success ? anomaliesRes.data : []
    void mediaSlice.loadMedia() // (…and one without media shows no attachments)
    refreshBackdrops() // (a backend without them shows no backgrounds)
    sourcesSlice.refreshSources() // (…nor without sources: none cited)
    // Restore each view's active scene (the legacy activeScenarioId key still
    // works for groups because scenes kept the scenario ids), falling back to
    // the view's first scene.
    const saved = settingsRes.success ? settingsRes.data : {}
    const pick = (view, legacyKey) => {
      const savedId = saved[`activeSceneId:${view}`] ?? (legacyKey ? saved[legacyKey] : null)
      const list = scenes.value.filter((s) => s.view === view)
      return list.find((s) => s.id === savedId)?.id ?? list[0]?.id ?? null
    }
    activeSceneIds.value = {
      groups: pick('groups', 'activeScenarioId'),
      graph: pick('graph'),
      timeline: pick('timeline')
    }
    // Restore the project's noun for its entries (default 'Person')
    noun.value = typeof saved.noun === 'string' && saved.noun.trim() ? saved.noun.trim() : 'Person'
    // Restore the current-year override (used to live in the graphState blob)
    const savedYear = parseInt(saved.userCurrentYear)
    userCurrentYear.value = Number.isFinite(savedYear) && savedYear > 0 ? savedYear : null
    // Restore the saved checkpoint (if the user ever saved one)
    try {
      checkpoint.value = saved.checkpoint ? JSON.parse(saved.checkpoint) : null
    } catch {
      checkpoint.value = null
    }
    // Restore the action wheel's custom slots (null / garbage → defaults)
    try {
      const ws = saved.wheelSlots ? JSON.parse(saved.wheelSlots) : null
      wheelSlots.value = Array.isArray(ws) ? ws : null
    } catch {
      wheelSlots.value = null
    }
    viewWheelSlots.value = {
      timeline: parseWheelSlots(saved[wheelSettingKey('timeline')]),
      groups: parseWheelSlots(saved[wheelSettingKey('groups')])
    }
    // Restore the Sheet's column layout (garbage → defaults)
    sheetPrefs.value = parseSheetPrefs(saved.sheetPrefs)
    // Restore the graph style settings (saved as JSON under graph_* keys).
    // Unknown keys are dropped; missing/garbage ones keep their default.
    const restoredGraph = { ...GRAPH_SETTING_DEFAULTS }
    for (const key of Object.keys(GRAPH_SETTING_DEFAULTS)) {
      const raw = saved[`graph_${key}`]
      if (raw == null) continue
      try {
        const v = JSON.parse(raw)
        if (typeof v === typeof GRAPH_SETTING_DEFAULTS[key]) restoredGraph[key] = v
      } catch {
        /* stale value — keep the default */
      }
    }
    restoredGraph.lineLooks = sanitizeLineLooks(restoredGraph.lineLooks)
    graphSettings.value = restoredGraph
    const restoredTimeline = { ...TIMELINE_SETTING_DEFAULTS }
    for (const key of Object.keys(TIMELINE_SETTING_DEFAULTS)) {
      const raw = saved[`timeline_${key}`]
      if (raw == null) continue
      try {
        const v = JSON.parse(raw)
        if (typeof v === typeof TIMELINE_SETTING_DEFAULTS[key]) restoredTimeline[key] = v
      } catch {
        /* stale value — keep the default */
      }
    }
    timelineSettings.value = restoredTimeline
    const restoredGroups = { ...GROUPS_SETTING_DEFAULTS }
    for (const key of Object.keys(GROUPS_SETTING_DEFAULTS)) {
      const raw = saved[`groups_${key}`]
      if (raw == null) continue
      try {
        const v = JSON.parse(raw)
        if (typeof v === typeof GROUPS_SETTING_DEFAULTS[key]) restoredGroups[key] = v
      } catch {
        /* stale value — keep the default */
      }
    }
    if (!['rings', 'venn'].includes(restoredGroups.zoneStyle)) restoredGroups.zoneStyle = 'rings'
    groupsSettings.value = restoredGroups
    // Restore the directory card style (unknown/stale values → classic)
    cardStyle.value = CARD_STYLES.includes(saved.cardStyle) ? saved.cardStyle : 'classic'
    profileStyle.value = PROFILE_STYLES.includes(saved.profileStyle)
      ? saved.profileStyle
      : 'cinematic'
    // Restore the directory viewing mode (unknown/stale values → grid)
    viewMode.value = VIEW_MODES.includes(saved.directoryViewMode) ? saved.directoryViewMode : 'grid'
    // Restore the Map view's open map (stale ids → the first map)
    activeMapId.value = maps.value.some((m) => m.id === saved.activeMapId)
      ? saved.activeMapId
      : maps.value[0]?.id || null
    // Undo stacks are per project — pick up this project's state
    refreshHistoryStatus()
  }

  // ── Undo / redo (data edits — see src/shared/history.ts) ──────────────────
  // The shared core snapshots every undoable data channel; these actions drive
  // the topbar buttons. Status is kept optimistically in sync (any successful
  // undoable mutation means "can undo, can't redo") and authoritatively after
  // undo/redo/load, so no extra round-trip rides on normal edits.
  //
  // On top of the data stack sits ONE client-side undo timeline per project
  // (the journal): every step the user can take back, in the order it
  // happened — data edits ({ kind: 'data' }, mirrored 1:1 by the server's
  // stack) interleaved with arrangement steps ({ kind: 'layout' }: a node
  // drag, a reshaped curve, a node restyle, a layout refresh). Ctrl+Z always
  // reverts the newest step of either kind. Layout steps carry a memento the
  // owning view (GraphCanvas, via registerLayoutHistory) captured BEFORE the
  // change; restoring it hands back the inverse memento for redo.
  const serverHistory = ref({
    canUndo: false,
    canRedo: false,
    undoChannel: null,
    redoChannel: null
  })
  const journals = new Map() // projectId → { undo: Entry[], redo: Entry[] }
  const journalTick = ref(0)
  const JOURNAL_CAP = 100
  function journalOf(pid = activeProjectId.value) {
    if (!journals.has(pid)) journals.set(pid, { undo: [], redo: [] })
    return journals.get(pid)
  }
  function pushJournal(entry) {
    const j = journalOf()
    j.undo.push(entry)
    if (j.undo.length > JOURNAL_CAP) j.undo.shift()
    j.redo.length = 0 // a new step forks history — the redo branch is gone
    journalTick.value++
  }
  const entryChannel = (e) => (!e ? null : e.kind === 'layout' ? 'layout:' + e.label : e.channel)

  // What the topbar buttons + undo toasts read. With an empty journal (e.g.
  // the desktop renderer reloaded while the main process kept its stacks) the
  // server's own status is the fallback.
  const historyStatus = computed(() => {
    void journalTick.value
    const j = journalOf()
    const s = serverHistory.value
    const top = j.undo[j.undo.length - 1]
    const rtop = j.redo[j.redo.length - 1]
    return {
      canUndo: j.undo.length > 0 || s.canUndo,
      canRedo: j.redo.length > 0 || (!j.undo.length && s.canRedo),
      undoChannel: top ? entryChannel(top) : s.undoChannel,
      redoChannel: rtop ? entryChannel(rtop) : s.redoChannel
    }
  })
  onUndoableMutation((channel) => {
    serverHistory.value = { canUndo: true, canRedo: false, undoChannel: channel, redoChannel: null }
    pushJournal({ kind: 'data', channel })
  })

  async function refreshHistoryStatus() {
    const res = await api.invoke('history:status')
    if (res.success) serverHistory.value = res.data
    journalTick.value++
  }

  // Arrangement history: each view registers the function that restores its
  // mementos (and returns the inverse one) — keyed by the memento's `view`
  // ('graph' when absent); views record steps as they happen.
  const layoutHistoryHandlers = new Map()
  function registerLayoutHistory(fn, view = 'graph') {
    layoutHistoryHandlers.set(view, fn)
    return () => {
      if (layoutHistoryHandlers.get(view) === fn) layoutHistoryHandlers.delete(view)
    }
  }
  /** Record one undoable arrangement step. `state` is the memento from
   *  BEFORE the change; `label` names it for the toast (move / curve / style
   *  / layout). */
  function recordLayoutStep(state, label = 'move') {
    if (!state) return
    pushJournal({ kind: 'layout', label, state })
  }
  /** Groups view: remember where these groups' rings sit (in the active
   *  groups scene) BEFORE they move, as one undo step. */
  function recordGroupMoves(tagIds, label = 'move') {
    const sceneId = activeSceneIds.value.groups
    const moves = []
    for (const tagId of tagIds) {
      const p = sceneTags.value.find((st) => st.scene_id === sceneId && st.tag_id === tagId)
      if (p) moves.push({ tagId, x: p.x, y: p.y })
    }
    if (moves.length)
      pushJournal({ kind: 'layout', label, state: { view: 'groups', sceneId, moves } })
  }
  async function restoreGroupMoves(state) {
    if (!scenes.value.some((s) => s.id === state.sceneId)) return null
    activeView.value = 'groups'
    if (activeSceneIds.value.groups !== state.sceneId) setActiveScene('groups', state.sceneId)
    const inverse = { view: 'groups', sceneId: state.sceneId, moves: [] }
    for (const m of state.moves) {
      const p = sceneTags.value.find((st) => st.scene_id === state.sceneId && st.tag_id === m.tagId)
      if (!p) continue
      inverse.moves.push({ tagId: m.tagId, x: p.x, y: p.y })
      await moveSceneTag(p.id, m.x, m.y)
    }
    return inverse.moves.length ? inverse : null
  }

  /** Forget every arrangement step (a checkpoint revert replaced the scenes
   *  wholesale, so old mementos would resurrect a discarded arrangement). */
  function dropLayoutHistory() {
    for (const j of journals.values()) {
      j.undo = j.undo.filter((e) => e.kind !== 'layout')
      j.redo = j.redo.filter((e) => e.kind !== 'layout')
    }
    journalTick.value++
  }

  /** Assign a re-fetched row list to a store ref only if its content changed;
   *  unchanged rows keep their previous objects (store/reconcile.ts). */
  function adoptRows(target, rows) {
    const prev = toRaw(target.value)
    const next = reconcileRows(prev, rows)
    if (next !== prev) target.value = next
  }

  /** Re-fetch every data slice a history restore can touch (arrangement state
   *  — scenes, settings — is outside the undo scope) and drop selections that
   *  no longer resolve. */
  async function reloadAfterHistory() {
    const [
      personsRes,
      fieldsRes,
      relsRes,
      relTypesRes,
      tagsRes,
      entityTagsRes,
      sceneTagsRes,
      charactersRes,
      erasRes,
      eventsRes,
      foldersRes,
      anomaliesRes
    ] = await Promise.all([
      api.invoke('persons:getAll'),
      api.invoke('fields:list'),
      api.invoke('relationships:getAll'),
      api.invoke('relTypes:getAll'),
      api.invoke('tags:getAll'),
      api.invoke('entity_tags:getAll'),
      api.invoke('scene_tags:getAll'),
      api.invoke('characters:getAll'),
      api.invoke('eras:getAll'),
      api.invoke('events:getAll'),
      api.invoke('folders:getAll'),
      api.invoke('anomalies:getAll')
    ])
    // adoptRows: only the slices the step actually changed are re-assigned, so
    // undoing a rename doesn't make every view rebuild its links, groups, …
    if (personsRes.success) adoptRows(persons, personsRes.data)
    if (fieldsRes.success) {
      adoptRows(fieldDefs, fieldsRes.data.defs)
      adoptRows(fieldValues, fieldsRes.data.values)
    }
    if (relsRes.success) adoptRows(relationships, relsRes.data)
    if (relTypesRes.success) adoptRows(relTypes, relTypesRes.data)
    if (tagsRes.success) adoptRows(tags, tagsRes.data)
    if (entityTagsRes.success) adoptRows(entityTags, entityTagsRes.data)
    if (sceneTagsRes.success) adoptRows(sceneTags, sceneTagsRes.data)
    if (charactersRes.success) adoptRows(characters, charactersRes.data)
    if (erasRes.success) adoptRows(eras, erasRes.data)
    if (eventsRes.success) adoptRows(events, eventsRes.data)
    if (foldersRes.success) adoptRows(folders, foldersRes.data)
    if (anomaliesRes.success) adoptRows(anomalies, anomaliesRes.data)
    await mediaSlice.reloadMedia()
    await calendarsSlice.refreshCalendars() // an undone calendar edit / delete
    const alive = new Set(persons.value.map((p) => p.id))
    selectedPersonIds.value = selectedPersonIds.value.filter((id) => alive.has(id))
    if (selectedPersonId.value && !alive.has(selectedPersonId.value)) {
      selectedPersonId.value = selectedPersonIds.value.at(-1) ?? null
      modalOpen.value = false
    }
    const relAlive = new Set(relationships.value.map((r) => r.id))
    selectedRelationshipIds.value = selectedRelationshipIds.value.filter((id) => relAlive.has(id))
    // relPopup holds { rel } — the bond stays selected if it survived.
    if (relPopup.value && !relAlive.has(relPopup.value.rel?.id)) relPopup.value = null
    refreshUsage()
    refreshBackdrops() // an undone pick / replace / removal of a scene background
    sourcesSlice.refreshSources() // an undone source edit / delete
  }

  /** Undo/redo the newest step (data or arrangement). Resolves to the
   *  reverted/replayed channel name — 'layout:<label>' for arrangement steps —
   *  for the toast label, or null when there was nothing to do. */
  async function undo() {
    return stepHistory('undo')
  }
  async function redo() {
    return stepHistory('redo')
  }
  async function stepHistory(dir) {
    const j = journalOf()
    const from = dir === 'undo' ? j.undo : j.redo
    const to = dir === 'undo' ? j.redo : j.undo
    const top = from[from.length - 1]
    if (top?.kind === 'layout') {
      const view = top.state?.view || 'graph'
      const restore = view === 'groups' ? restoreGroupMoves : layoutHistoryHandlers.get(view)
      if (!restore) return null
      from.pop()
      const inverse = await restore(top.state)
      if (inverse) to.push({ ...top, state: inverse })
      journalTick.value++
      return entryChannel(top)
    }
    // A data step (or an empty journal → the server's own stack).
    const res = await api.invoke(dir === 'undo' ? 'history:undo' : 'history:redo')
    if (!res.success) {
      // The server has nothing to give (its stack is capped at 50): drop the
      // orphaned marker so the timeline doesn't stall on it.
      if (top) {
        from.pop()
        journalTick.value++
      }
      return null
    }
    if (top) to.push(from.pop())
    serverHistory.value = res.data.status
    journalTick.value++
    await reloadAfterHistory()
    return res.data.channel
  }

  // ── Save model: checkpoint + revert ────────────────────────────────────────
  async function saveCheckpoint() {
    const res = await api.invoke('checkpoint:save')
    if (res.success) checkpoint.value = res.data
    return res
  }

  async function revertToCheckpoint() {
    const res = await api.invoke('checkpoint:revert')
    if (res.success) {
      dropLayoutHistory() // the arrangement mementos describe discarded scenes
      const byDate = (a, b) => (a.created_at > b.created_at ? 1 : -1)
      scenes.value = Object.values(res.data.scenes || {}).sort(byDate)
      sceneTags.value = Object.values(res.data.scene_tags || {}).sort(byDate)
      const y = parseInt(res.data.userCurrentYear)
      userCurrentYear.value = Number.isFinite(y) && y > 0 ? y : null
      // Re-validate each view's active scene (it may have been created after
      // the checkpoint and just got reverted away)
      const next = { ...activeSceneIds.value }
      for (const view of ['groups', 'graph', 'timeline']) {
        if (!scenes.value.some((s) => s.id === next[view] && s.view === view)) {
          next[view] = scenes.value.find((s) => s.view === view)?.id ?? null
        }
      }
      activeSceneIds.value = next
    }
    return res
  }

  /** `data.tag_ids` tags the newcomer in the same write (one undo step);
   *  `onCreated(id)` runs before the views see the new person (e.g. to say
   *  where its node should appear). */
  async function createPerson(data, { onCreated } = {}) {
    const res = await api.invoke('persons:create', data)
    if (res.success) {
      const { entity_tags: tagRows, ...person } = res.data
      res.data = person
      onCreated?.(person.id)
      if (tagRows?.length) entityTags.value = entityTags.value.concat(tagRows)
      // Replace the array, never push: views watch it at depth 1 (inside a
      // multi-source watch that depth is spent on the outer list, so an
      // in-place push went unseen — the graph missed the newcomer).
      persons.value = [...persons.value, person]
      refreshFields() // the payload was adopted into trait values server-side
      refreshUsage()
      if (data?.folder_id) refreshFolders() // filed into a folder in the same step
    } else if (res.error?.includes('limit')) {
      toast(res.error, { tone: 'warning' })
    }
    return res
  }

  async function updatePerson(data) {
    const res = await api.invoke('persons:update', data)
    if (res.success) {
      const idx = persons.value.findIndex((p) => p.id === data.id)
      if (idx !== -1) persons.value[idx] = res.data
      refreshFields()
    }
    return res
  }

  async function deletePerson(id) {
    const res = await api.invoke('persons:delete', { id })
    if (res.success) {
      persons.value = persons.value.filter((p) => p.id !== id)
      fieldValues.value = fieldValues.value.filter((v) => v.person_id !== id)
      relationships.value = relationships.value.filter(
        (r) => r.person_a_id !== id && r.person_b_id !== id
      )
      entityTags.value = entityTags.value.filter((row) => row.entity_id !== id)
      dropFromCasts(new Set([id]))
      dropFromFolders(new Set([id]))
      dropFromAnomalies(new Set([id]))
      mediaSlice.dropMediaOf(new Set([id]))
      selectedPersonIds.value = selectedPersonIds.value.filter((x) => x !== id)
      if (selectedPersonId.value === id) {
        selectedPersonId.value = selectedPersonIds.value.at(-1) ?? null
        modalOpen.value = false
      }
      refreshUsage()
    }
    return res
  }

  /** Create several people as one write / undo step (the Sheet's paste past
   *  the last row). rows: [{ values: [{ field_id, value }] }]. onCreated(ids)
   *  runs synchronously BEFORE the rows reach the store, so a caller can
   *  claim them (e.g. pin them) before any watcher sees them arrive. */
  async function createPersons(rows, { onCreated } = {}) {
    if (!rows.length) return { success: true, data: { persons: [], values: [] } }
    const res = await api.invoke('persons:createMany', { rows: JSON.parse(JSON.stringify(rows)) })
    if (res.success) {
      onCreated?.(res.data.persons.map((p) => p.id))
      persons.value = persons.value.concat(res.data.persons)
      fieldValues.value = fieldValues.value.concat(res.data.values)
      refreshUsage()
    }
    return res
  }

  /** Delete several people as one write / undo step (the Sheet's row delete,
   *  the graph's multi-select delete). `relationshipIds` also removes those
   *  bonds in the same step (a marquee selection of people + links). */
  async function deletePersons(ids, { relationshipIds = [] } = {}) {
    if (!ids.length && !relationshipIds.length) return { success: true, data: { ids: [] } }
    const res = await api.invoke('persons:deleteMany', {
      ids: [...ids],
      relationshipIds: [...relationshipIds]
    })
    if (res.success) {
      const gone = new Set(res.data.ids)
      const relGone = new Set(res.data.relationshipIds || [])
      persons.value = persons.value.filter((p) => !gone.has(p.id))
      fieldValues.value = fieldValues.value.filter((v) => !gone.has(v.person_id))
      relationships.value = relationships.value.filter(
        (r) => !relGone.has(r.id) && !gone.has(r.person_a_id) && !gone.has(r.person_b_id)
      )
      selectedRelationshipIds.value = selectedRelationshipIds.value.filter((id) => !relGone.has(id))
      entityTags.value = entityTags.value.filter((row) => !gone.has(row.entity_id))
      dropFromCasts(gone)
      dropFromFolders(gone)
      dropFromAnomalies(gone)
      mediaSlice.dropMediaOf(gone)
      selectedPersonIds.value = selectedPersonIds.value.filter((x) => !gone.has(x))
      if (gone.has(selectedPersonId.value)) {
        selectedPersonId.value = selectedPersonIds.value.at(-1) ?? null
        modalOpen.value = false
      }
      refreshUsage()
    }
    return res
  }

  // ── Trait actions (field defs + per-person values) ─────────────────────────
  /** Re-fetch defs + values wholesale — def-level mutations recompute every
   *  person's snapshot server-side, so persons refresh alongside. */
  async function refreshFields({ withPersons = false } = {}) {
    const [fieldsRes, personsRes] = await Promise.all([
      api.invoke('fields:list'),
      withPersons ? api.invoke('persons:getAll') : Promise.resolve(null)
    ])
    // Most callers changed one person or one def: keep every untouched slice
    // (and row object) so views don't rebuild for data that didn't move.
    if (fieldsRes.success) {
      adoptRows(fieldDefs, fieldsRes.data.defs)
      adoptRows(fieldValues, fieldsRes.data.values)
    }
    if (personsRes?.success) adoptRows(persons, personsRes.data)
  }

  async function createFieldDef(data) {
    // A calendar-pinned date trait defaults to the display (else first) calendar.
    if (/^custom_date/.test(data?.type || '') && !data.config?.calendar) {
      const key =
        calendarsSlice.displayCalendar.value?.key || calendarsSlice.calendars.value[0]?.key
      data = { ...data, config: { ...(data.config || {}), calendar: key || 'gregorian' } }
    }
    const res = await api.invoke('fields:createDef', data)
    if (res.success) {
      fieldDefs.value.push(res.data.def)
      if (res.data.value) fieldValues.value.push(res.data.value)
    }
    return res
  }

  async function updateFieldDef(patch) {
    const res = await api.invoke('fields:updateDef', patch)
    if (res.success) {
      const idx = fieldDefs.value.findIndex((d) => d.id === patch.id)
      if (idx !== -1) fieldDefs.value[idx] = res.data
      refreshFields({ withPersons: true })
    }
    return res
  }

  /** Replace a trait's effect rules ([] removes them). One undo step. */
  function setTraitAuras(defId, auras) {
    return updateFieldDef({ id: defId, auras: JSON.parse(JSON.stringify(auras || [])) })
  }

  async function deleteFieldDef(id) {
    const res = await api.invoke('fields:deleteDef', { id })
    if (res.success) {
      fieldDefs.value = fieldDefs.value.filter((d) => d.id !== id)
      fieldValues.value = fieldValues.value.filter((v) => v.field_id !== id)
      refreshFields({ withPersons: true })
    }
    return res
  }

  async function reorderFieldDefs(orderedIds) {
    // Optimistic: reorder locally, then persist.
    const byId = new Map(fieldDefs.value.map((d) => [d.id, d]))
    fieldDefs.value = orderedIds.map((id) => byId.get(id)).filter(Boolean)
    const res = await api.invoke('fields:reorderDefs', { orderedIds })
    if (res.success) fieldDefs.value = res.data
    return res
  }

  /** Trait menu → Change type: the preview (no write). */
  function previewFieldTypeChange(fieldId, to) {
    return api.invoke('fields:getTypeChangePlan', { fieldId, to })
  }
  /** Commit a type change — def, every value, default and effects as ONE
   *  undo step; snapshots (names, dates…) are re-read with the people. */
  async function changeFieldType(fieldId, to) {
    const res = await api.invoke('fields:changeType', { fieldId, to })
    if (res.success) await refreshFields({ withPersons: true })
    return res
  }
  /** Trait menu → Default value (null clears it). One undo step. */
  function setFieldDefault(fieldId, value) {
    return updateFieldDef({
      id: fieldId,
      default_value: value == null ? null : JSON.parse(JSON.stringify(value))
    })
  }
  /** Name-slot word order from a chip drag — one write, one undo step. */
  async function reorderNameSlot(orderedIds) {
    // Optimistic: the dropped chip stays where it landed while the write runs.
    const before = fieldDefs.value
    const pos = new Map(orderedIds.map((id, i) => [id, i]))
    fieldDefs.value = before.map((d) => (pos.has(d.id) ? { ...d, slot_order: pos.get(d.id) } : d))
    const res = await api.invoke('fields:reorderSlot', { orderedIds: [...orderedIds] })
    if (!res.success) fieldDefs.value = before
    if (res.success) {
      fieldDefs.value = res.data
      refreshFields({ withPersons: true })
    }
    return res
  }

  async function setFieldSlot(fieldId, slot, slotOrder) {
    const res = await api.invoke('fields:setSlot', { fieldId, slot, slotOrder })
    if (res.success) {
      fieldDefs.value = res.data
      refreshFields({ withPersons: true })
    }
    return res
  }

  /** Batch-save one person's trait values (the form's save path).
   *  values: [{ field_id, value, timeframe?, display_in_graph? }],
   *  removals: [fieldId]. */
  async function setFieldValues(personId, values, removals = []) {
    const res = await api.invoke('fields:setValues', { personId, values, removals })
    if (res.success) {
      const idx = persons.value.findIndex((p) => p.id === personId)
      const renamed = idx !== -1 && persons.value[idx].name !== res.data.person?.name
      if (idx !== -1) persons.value[idx] = res.data.person
      fieldValues.value = fieldValues.value
        .filter((v) => v.person_id !== personId)
        .concat(res.data.values)
      refreshAfterRename(renamed)
    }
    return res
  }

  /** A rename also rewrote the link labels in OTHER people's lore pages
   *  server-side (lore.ts renameLinksInDb, same undo step): re-read the values
   *  — only when a name really changed and the project has lore pages. */
  function refreshAfterRename(renamed) {
    if (!renamed || !fieldDefs.value.some((d) => d.type === 'markdown')) return
    refreshFields({ withPersons: true })
  }

  /** Batch-save several people's trait values as ONE atomic write and one
   *  undo step (the Sheet's paste / fill / clear-range path).
   *  updates: [{ personId, values?, removals? }] — same shape per person as
   *  setFieldValues. JSON-cloned: callers often pass values read straight off
   *  reactive store rows, which Electron IPC can't clone. */
  async function setFieldValuesBatch(updates) {
    if (!updates.length) return { success: true, data: { persons: [], values: [] } }
    const res = await api.invoke('fields:setValuesBatch', {
      updates: JSON.parse(JSON.stringify(updates))
    })
    if (res.success) {
      // Patch rows in place (like setFieldValues) so the persons array keeps
      // its identity — views watching it don't rebuild for a cell edit.
      const byId = new Map(res.data.persons.map((p) => [p.id, p]))
      const list = persons.value
      let renamed = false
      for (let i = 0; i < list.length; i++) {
        const next = byId.get(list[i].id)
        if (!next) continue
        if (next.name !== list[i].name) renamed = true
        list[i] = next
      }
      fieldValues.value = fieldValues.value
        .filter((v) => !byId.has(v.person_id))
        .concat(res.data.values)
      refreshAfterRename(renamed)
    }
    return res
  }

  /** Replace one person's history of one trait (timeframes) — entries:
   *  [{ id?, value, timeframe }]. One undo step. */
  async function setFieldHistory(personId, fieldId, entries, displayInGraph) {
    const res = await api.invoke('fields:setHistory', {
      personId,
      fieldId,
      entries: JSON.parse(JSON.stringify(entries || [])),
      ...(displayInGraph === undefined ? {} : { display_in_graph: !!displayInGraph })
    })
    if (res.success) {
      const idx = persons.value.findIndex((p) => p.id === personId)
      if (idx !== -1) persons.value[idx] = res.data.person
      fieldValues.value = fieldValues.value
        .filter((v) => v.person_id !== personId)
        .concat(res.data.values)
    }
    return res
  }

  async function applyFieldDisplayAll(fieldId, on) {
    const res = await api.invoke('fields:applyDisplayAll', { fieldId, on })
    if (res.success) refreshFields({ withPersons: true })
    return res
  }

  async function createRelationship(data) {
    const res = await api.invoke('relationships:create', data)
    if (res.success) relationships.value.push(res.data)
    return res
  }

  async function updateRelationship(data) {
    const res = await api.invoke('relationships:update', data)
    if (res.success) {
      const idx = relationships.value.findIndex((r) => r.id === data.id)
      if (idx !== -1) relationships.value[idx] = res.data
    }
    return res
  }

  async function deleteRelationship(id) {
    const res = await api.invoke('relationships:delete', { id })
    if (res.success) relationships.value = relationships.value.filter((r) => r.id !== id)
    return res
  }

  // ── Relationship-type actions (the registry) ───────────────────────────────
  async function createRelType(data) {
    const res = await api.invoke('relTypes:create', data)
    if (res.success) relTypes.value.push(res.data)
    return res
  }

  async function updateRelType(patch) {
    const res = await api.invoke('relTypes:update', patch)
    if (res.success) {
      const idx = relTypes.value.findIndex((d) => d.id === patch.id)
      if (idx !== -1) relTypes.value[idx] = res.data
    }
    return res
  }

  /** Deleting a custom type also removes its relationships (server cascade). */
  async function deleteRelType(id) {
    const res = await api.invoke('relTypes:delete', { id })
    if (res.success) {
      const removed = new Set(res.data.removedRelationships || [])
      relTypes.value = relTypes.value.filter((d) => d.id !== id)
      relationships.value = relationships.value.filter((r) => !removed.has(r.id))
    }
    return res
  }

  // ── Tag actions ───────────────────────────────────────────────────────────
  async function createTag(data) {
    const res = await api.invoke('tags:create', data)
    if (res.success) tags.value.push(res.data)
    return res
  }

  async function updateTag(data) {
    const res = await api.invoke('tags:update', data)
    if (res.success) {
      const idx = tags.value.findIndex((t) => t.id === data.id)
      if (idx !== -1) tags.value[idx] = res.data
      // Becoming a smart tag drops the hand-picked members (server did too).
      if (res.data.source === 'derived' && entityTags.value.some((r) => r.tag_id === data.id)) {
        entityTags.value = entityTags.value.filter((r) => r.tag_id !== data.id)
      }
    }
    return res
  }

  // ── Smart tags ──────────────────────────────────────────────────────────────
  // The rule editor (SmartTagEditor.vue, mounted in App.vue): null = closed,
  // else { tagId } (edit) or { tagId: null, seed } (create).
  const smartTagEditor = ref(null)
  function openSmartTagEditor(tagId = null, seed = null) {
    if (readOnly.value) return
    smartTagEditor.value = { tagId, seed }
  }
  function closeSmartTagEditor() {
    smartTagEditor.value = null
  }
  // One soft shimmer on a smart tag's chips after its rule is saved:
  // { id, at } — chips compare `id` and replay on a new `at`.
  const tagShimmer = ref(null)
  /** Create or update a smart tag (one undo step). */
  async function saveSmartTag({ id = null, label, color, icon, type, rule }) {
    const payload = JSON.parse(JSON.stringify({ label, color, icon, type, rule }))
    const res = id ? await updateTag({ id, ...payload }) : await createTag(payload)
    if (res.success) {
      const at = Date.now()
      tagShimmer.value = { id: res.data.id, at }
      setTimeout(() => {
        if (tagShimmer.value?.at === at) tagShimmer.value = null
      }, 1400)
    }
    return res
  }
  /** A smart tag's membership follows its rule — explain instead of writing. */
  function refuseSmartTagEdit(tagId) {
    const tag = tagById.value.get(tagId)
    if (tag?.source !== 'derived') return false
    toast(translate('smartTags.refused', { name: defaultNameLabel(tag.label) }), {
      tone: 'info',
      icon: 'wand-sparkles'
    })
    return true
  }

  /** Give a tag a special effect (null removes it). One undo step. */
  function setTagAura(tagId, aura) {
    return updateTag({ id: tagId, aura: aura ? JSON.parse(JSON.stringify(aura)) : null })
  }

  async function deleteTag(id) {
    const res = await api.invoke('tags:delete', { id })
    if (res.success) {
      tags.value = tags.value.filter((t) => t.id !== id)
      entityTags.value = entityTags.value.filter((row) => row.tag_id !== id)
      sceneTags.value = sceneTags.value.filter((row) => row.tag_id !== id)
    }
    return res
  }

  async function addEntityTag(entityId, tagId) {
    if (refuseSmartTagEdit(tagId)) return { success: false, error: 'smart' }
    if (entityTags.value.some((row) => row.entity_id === entityId && row.tag_id === tagId))
      return null
    const res = await api.invoke('entity_tags:add', { entity_id: entityId, tag_id: tagId })
    if (res.success && !entityTags.value.some((row) => row.id === res.data.id)) {
      entityTags.value.push(res.data)
    }
    return res
  }

  async function removeEntityTag(entityId, tagId) {
    if (refuseSmartTagEdit(tagId)) return { success: false, error: 'smart' }
    const res = await api.invoke('entity_tags:remove', { entity_id: entityId, tag_id: tagId })
    if (res.success) {
      entityTags.value = entityTags.value.filter(
        (row) => !(row.entity_id === entityId && row.tag_id === tagId)
      )
    }
    return res
  }

  // ── Scene actions ──────────────────────────────────────────────────────────
  /** Create a view's default scene if it has none yet (and make it active).
   *  Concurrent callers share one in-flight request per view so only a single
   *  default is ever created. */
  const ensureScenePromises = {}
  async function ensureScene(view, name, extra = {}) {
    if (activeSceneIds.value[view]) return activeSceneIds.value[view]
    if (!ensureScenePromises[view]) {
      ensureScenePromises[view] = api
        .invoke('scenes:create', { view, name, ...extra })
        .then((res) => {
          if (res.success) {
            scenes.value.push(res.data)
            setActiveScene(view, res.data.id)
          }
          return activeSceneIds.value[view]
        })
        .finally(() => {
          ensureScenePromises[view] = null
        })
    }
    return ensureScenePromises[view]
  }

  async function createScene(view, name, extra = {}) {
    const res = await api.invoke('scenes:create', { view, name, ...extra })
    if (res.success) scenes.value.push(res.data)
    return res
  }

  async function renameScene(id, name) {
    const res = await api.invoke('scenes:rename', { id, name })
    if (res.success) {
      const idx = scenes.value.findIndex((s) => s.id === id)
      if (idx !== -1) scenes.value[idx] = res.data
    }
    return res
  }

  /** Deep-copy a scene (config/positions and its tag placements). */
  async function duplicateScene(id, name) {
    const res = await api.invoke('scenes:duplicate', { id, name })
    if (res.success) {
      scenes.value.push(res.data.scene)
      sceneTags.value.push(...res.data.scene_tags)
    }
    return res
  }

  /** Persist a scene's arrangement (type/config/positions, optionally name). */
  async function saveScene(patch) {
    const res = await api.invoke('scenes:save', patch)
    if (res.success) {
      const idx = scenes.value.findIndex((s) => s.id === patch.id)
      if (idx !== -1) scenes.value[idx] = res.data
    }
    return res
  }

  async function deleteScene(id) {
    const scene = scenes.value.find((s) => s.id === id)
    const res = await api.invoke('scenes:delete', { id })
    if (res.success) {
      scenes.value = scenes.value.filter((s) => s.id !== id)
      sceneTags.value = sceneTags.value.filter((row) => row.scene_id !== id)
      if (scene && activeSceneIds.value[scene.view] === id) {
        const next = scenes.value.find((s) => s.view === scene.view)
        setActiveScene(scene.view, next?.id ?? null)
      }
    }
    return res
  }

  // ── Scene-tag (placement) actions ─────────────────────────────────────────
  async function addSceneTag(sceneId, tagId, opts = {}) {
    const res = await api.invoke('scene_tags:add', {
      scene_id: sceneId,
      tag_id: tagId,
      ...opts
    })
    if (res.success && !sceneTags.value.some((row) => row.id === res.data.id)) {
      sceneTags.value.push(res.data)
    }
    return res
  }

  /** Place several tags in a scene as ONE write / undo step (a new scene
   *  seeded from tag types). items: [{ tag_id, x, y }]. */
  async function addSceneTags(sceneId, items) {
    if (!items.length) return { success: true, data: [] }
    const res = await api.invoke('scene_tags:addMany', {
      scene_id: sceneId,
      items: JSON.parse(JSON.stringify(items))
    })
    if (res.success) {
      const have = new Set(sceneTags.value.map((row) => row.id))
      for (const row of res.data) if (!have.has(row.id)) sceneTags.value.push(row)
    }
    return res
  }

  async function moveSceneTag(id, x, y) {
    const res = await api.invoke('scene_tags:move', { id, x, y })
    if (res.success) {
      const idx = sceneTags.value.findIndex((row) => row.id === id)
      if (idx !== -1) sceneTags.value[idx] = res.data
    }
    return res
  }

  async function setSceneTagVisible(id, visible) {
    const res = await api.invoke('scene_tags:setVisible', { id, visible })
    if (res.success) {
      const idx = sceneTags.value.findIndex((row) => row.id === id)
      if (idx !== -1) sceneTags.value[idx] = res.data
    }
    return res
  }

  async function removeSceneTag(id) {
    const res = await api.invoke('scene_tags:remove', { id })
    if (res.success) sceneTags.value = sceneTags.value.filter((row) => row.id !== id)
    return res
  }

  function setActiveScene(view, id) {
    if (id === activeSceneIds.value[view]) return
    activeSceneIds.value = { ...activeSceneIds.value, [view]: id }
    // Fire-and-forget persistence — switching stays instant
    if (id) api.invoke('settings:set', { key: `activeSceneId:${view}`, value: id })
  }

  // ── Group actions (the Groups view's verbs over tags + placements) ─────────
  /** Find the active scene's placement of a tag. */
  function placementOf(tagId) {
    return (
      sceneTags.value.find(
        (row) => row.scene_id === activeSceneIds.value.groups && row.tag_id === tagId
      ) || null
    )
  }

  /** Create a tag and place it in the active groups scene. Returns the tag. */
  async function createGroup({ name, color, icon, x = 0, y = 0 } = {}) {
    const sceneId = await ensureScene('groups', 'Scene 1')
    const tagRes = await createTag({ label: name, color, icon })
    if (!tagRes.success) return tagRes
    const placeRes = await addSceneTag(sceneId, tagRes.data.id, { x, y })
    return placeRes.success ? tagRes : placeRes
  }

  /** Rename / recolor / re-icon a group — edits the shared tag identity. */
  function updateGroup({ id, name, color, icon }) {
    return updateTag({ id, label: name, color, icon })
  }

  /** Remove a group from the active scene. If the tag isn't placed in any
   *  other scene, delete the tag too (membership included) — matching the old
   *  "delete faction" outcome; people are never deleted. */
  async function deleteGroup(tagId) {
    const placement = placementOf(tagId)
    if (placement) {
      const res = await removeSceneTag(placement.id)
      if (!res.success) return res
    }
    const placedElsewhere = sceneTags.value.some((row) => row.tag_id === tagId)
    if (!placedElsewhere) return deleteTag(tagId)
    return { success: true }
  }

  function moveGroup(tagId, x, y) {
    const placement = placementOf(tagId)
    return placement ? moveSceneTag(placement.id, x, y) : null
  }

  function setGroupVisible(tagId, visible) {
    const placement = placementOf(tagId)
    return placement ? setSceneTagVisible(placement.id, visible) : null
  }

  /** Put an existing tag on the active groups scene (the tag manager's "add to
   *  scene"). Idempotent: a tag already placed keeps its spot. */
  async function placeGroup(tagId, x = 0, y = 0) {
    const existing = placementOf(tagId)
    if (existing) return { success: true, data: existing }
    const sceneId = await ensureScene('groups', 'Scene 1')
    return addSceneTag(sceneId, tagId, { x, y })
  }

  /** Take a tag off the active scene without deleting it or its members. */
  async function unplaceGroup(tagId) {
    const placement = placementOf(tagId)
    return placement ? removeSceneTag(placement.id) : { success: true }
  }

  function addPersonToGroup(personId, tagId) {
    return addEntityTag(personId, tagId)
  }

  function removePersonFromGroup(personId, tagId) {
    return removeEntityTag(personId, tagId)
  }

  // ── Map actions (the Map view) ─────────────────────────────────────────────
  /** Upsert a MapDoc (create without an id; patch the given fields with one).
   *  The Map view edits its own working copy and autosaves through here. */
  async function saveMap(data) {
    const res = await api.invoke('maps:save', data)
    if (res.success) {
      const idx = maps.value.findIndex((m) => m.id === res.data.id)
      if (idx !== -1) maps.value[idx] = res.data
      else maps.value.push(res.data)
    }
    return res
  }

  async function deleteMap(id) {
    const res = await api.invoke('maps:delete', { id })
    if (res.success) {
      maps.value = maps.value.filter((m) => m.id !== id)
      if (activeMapId.value === id) setActiveMapId(maps.value[0]?.id || null)
    }
    return res
  }

  // ── Chronicle actions (eras + story events — src/shared/chronicle.ts) ───────
  // Saves upsert (no id = create). Payloads are JSON-cloned at the boundary
  // (Vue proxies can't cross Electron IPC). Deleting a person drops them from
  // events' casts server-side, so person deletes refresh events below.
  const plain = (v) => JSON.parse(JSON.stringify(v))
  function upsertInto(list, row) {
    const idx = list.value.findIndex((x) => x.id === row.id)
    if (idx !== -1) list.value[idx] = row
    else list.value.push(row)
  }
  async function saveEra(data) {
    const res = await api.invoke('eras:save', plain(data))
    if (res.success) upsertInto(eras, res.data)
    return res
  }
  /** Several eras in one write / one undo step (the preset packs). */
  async function saveEras(list) {
    const res = await api.invoke('eras:saveMany', { eras: plain(list) })
    if (res.success) for (const e of res.data) upsertInto(eras, e)
    return res
  }
  async function deleteEra(id) {
    const res = await api.invoke('eras:delete', { id })
    if (res.success) eras.value = eras.value.filter((e) => e.id !== id)
    return res
  }
  async function saveEvent(data) {
    const res = await api.invoke('events:save', plain(data))
    if (res.success) upsertInto(events, res.data)
    return res
  }
  async function deleteEvent(id) {
    const res = await api.invoke('events:delete', { id })
    if (res.success) events.value = events.value.filter((e) => e.id !== id)
    return res
  }
  /** Mirror the server: deleted people leave every event's cast. */
  function dropFromCasts(gone) {
    if (!events.value.some((e) => e.person_ids.some((p) => gone.has(p)))) return
    events.value = events.value.map((e) =>
      e.person_ids.some((p) => gone.has(p))
        ? { ...e, person_ids: e.person_ids.filter((p) => !gone.has(p)) }
        : e
    )
  }
  async function refreshEvents() {
    const res = await api.invoke('events:getAll')
    if (res.success) events.value = res.data
  }
  /** Open the era editor on an existing era (by id) or a fresh draft. */
  function openEraEditor(seed = {}) {
    const existing = seed.id ? eras.value.find((e) => e.id === seed.id) : null
    chronicleEditor.value = { kind: 'era', data: plain(existing || seed) }
  }
  /** Open the event editor on an existing event (by id) or a fresh draft
   *  (e.g. { date: {year}, person_ids: [id] }). */
  function openEventEditor(seed = {}) {
    const existing = seed.id ? events.value.find((e) => e.id === seed.id) : null
    chronicleEditor.value = { kind: 'event', data: plain(existing || seed) }
  }
  function closeChronicleEditor() {
    chronicleEditor.value = null
  }

  // ── Directory folders (shared/folders.ts; the right dock's roster) ─────────
  // Each is one undoable step. Every folders:* write answers with the
  // project's whole folder list, adopted row by row (unchanged folders keep
  // their objects, so the roster only redraws what moved).
  function adoptFolders(res) {
    if (res.success) adoptRows(folders, res.data.folders)
    return res
  }
  /** New folder (under `parentId`, or top level); `personIds` are filed into
   *  it in the same step. Resolves to the api result ({ id, folders }). */
  async function createFolder({ name = '', parentId = null, color = '', personIds = [] } = {}) {
    const res = await api.invoke('folders:create', {
      name,
      parent_id: parentId,
      color,
      person_ids: [...personIds]
    })
    return adoptFolders(res)
  }
  /** Rename / recolour: patch = { name?, color? }. */
  async function updateFolder(id, patch) {
    return adoptFolders(await api.invoke('folders:update', { id, ...plain(patch) }))
  }
  /** Nest under `parentId` (null = top level), before sibling `beforeId` (null = last). */
  async function moveFolder(id, parentId, beforeId = null) {
    return adoptFolders(
      await api.invoke('folders:move', { id, parent_id: parentId, before_id: beforeId })
    )
  }
  /** Delete a folder; its people and subfolders move up a level. */
  async function deleteFolder(id) {
    return adoptFolders(await api.invoke('folders:delete', { id }))
  }
  /** File people into a folder (null = out of every folder), one step. */
  async function fileIntoFolder(personIds, folderId) {
    const ids = [...personIds]
    if (!ids.length) return { success: true, data: { folders: folders.value } }
    return adoptFolders(
      await api.invoke('folders:assign', { person_ids: ids, folder_id: folderId || null })
    )
  }
  /** Mirror the server: deleted people leave their folders. */
  function dropFromFolders(gone) {
    if (!folders.value.some((f) => f.person_ids.some((p) => gone.has(p)))) return
    folders.value = folders.value.map((f) =>
      f.person_ids.some((p) => gone.has(p))
        ? { ...f, person_ids: f.person_ids.filter((p) => !gone.has(p)) }
        : f
    )
  }
  async function refreshFolders() {
    const res = await api.invoke('folders:getAll')
    if (res.success) adoptRows(folders, res.data)
  }
  /** person id → the folder they're filed in. */
  const folderOfPerson = computed(() => folderIndex(folders.value))

  // ── Anomalies (shared/anomalies.ts; drawn by components/anomalies/) ────────
  // Each write is one undoable step answering with the project's whole list.
  /** person id → the anomalies they belong to. */
  const anomaliesOf = computed(() => anomalyIndex(anomalies.value))
  /** person id → worldline, for everyone whose physical age is bent by an
   *  anomaly (shared/physicalAge.ts); every age reader asks lib/physicalAges. */
  const worldlines = computed(() => {
    if (!anomalies.value.length) return new Map()
    const byId = new Map(persons.value.map((p) => [p.id, p]))
    return worldlineIndex((id) => byId.get(id), anomalies.value)
  })
  publishWorldlines(worldlines)
  /** The editor dialog: null | { data } (a draft or a copy of a saved one). */
  const anomalyEditor = ref(null)
  /** The anomaly the pointer is on in a list (the graph lifts it). */
  const anomalyFocusId = ref(null)
  /** The last anomaly created or re-cast: { id, at } — the views play its
   *  ignition (a shockwave + burst) once. */
  const anomalyIgnite = ref(null)
  // Per-viewer display choices (like the family loops): on/off, motion level
  // ('full' | 'calm'), and the role pills next to people.
  const ANOMALY_PREFS_KEY = 'familytree.anomalies'
  function loadAnomalyPrefs() {
    const d = { on: true, motion: 'full', labels: true }
    try {
      const v = JSON.parse(localStorage.getItem(ANOMALY_PREFS_KEY) || 'null')
      if (!v || typeof v !== 'object') return d
      return {
        on: v.on !== false,
        motion: v.motion === 'calm' ? 'calm' : 'full',
        labels: v.labels !== false
      }
    } catch {
      return d
    }
  }
  const anomalyPrefs = ref(loadAnomalyPrefs())
  function setAnomalyPrefs(patch) {
    anomalyPrefs.value = { ...anomalyPrefs.value, ...patch }
    try {
      localStorage.setItem(ANOMALY_PREFS_KEY, JSON.stringify(anomalyPrefs.value))
    } catch {
      /* storage blocked: the choice just won't persist */
    }
  }
  function adoptAnomalies(res) {
    if (res.success) adoptRows(anomalies, res.data.anomalies)
    return res
  }
  /** Create (no id) or update an anomaly. Resolves to the api result
   *  ({ id, anomalies }). */
  async function saveAnomaly(data) {
    const before = data?.id ? anomalies.value.find((a) => a.id === data.id) : null
    const res = adoptAnomalies(await api.invoke('anomalies:save', plain(data)))
    if (res.success) {
      const after = anomalies.value.find((a) => a.id === res.data.id)
      const recast =
        !before ||
        before.kind !== after?.kind ||
        before.person_ids.join() !== after?.person_ids.join()
      if (recast) anomalyIgnite.value = { id: res.data.id, at: performance.now() }
    }
    return res
  }
  // ── Graph scene backgrounds (GraphCanvas places them; this owns the bytes) ──
  async function refreshBackdrops() {
    const res = await api.invoke('images:getBackdrops')
    const list = res.success && Array.isArray(res.data) ? res.data : []
    const same =
      list.length === backdropImages.value.length &&
      list.every(
        (r, i) =>
          backdropImages.value[i]?.id === r.id && backdropImages.value[i]?.file_path === r.file_path
      )
    if (!same) backdropImages.value = list
  }
  /** Store a (renderer-downscaled) picture; `replaceId` swaps an existing
   *  background's picture in place. One undo step either way. */
  async function addBackdropImage(dataUrl, replaceId = null) {
    const res = await api.invoke('images:addBackdrop', { dataUrl, replaceId })
    if (res.success) {
      const rest = backdropImages.value.filter((r) => r.id !== res.data.id)
      backdropImages.value = [...rest, res.data]
      refreshUsage()
    } else if (res.error?.includes('limit')) {
      toast(res.error, { tone: 'warning' })
    }
    return res
  }
  async function deleteBackdropImage(id) {
    const res = await api.invoke('images:delete', { imageId: id })
    if (res.success) {
      backdropImages.value = backdropImages.value.filter((r) => r.id !== id)
      refreshUsage()
    }
    return res
  }

  async function deleteAnomaly(id) {
    return adoptAnomalies(await api.invoke('anomalies:delete', { id }))
  }
  /** Mirror the server after people are deleted (members leave; anomalies
   *  left too small are gone) — re-read only when one was touched. */
  function dropFromAnomalies(gone) {
    if (anomalies.value.some((a) => a.person_ids.some((p) => gone.has(p)))) refreshAnomalies()
  }
  async function refreshAnomalies() {
    const res = await api.invoke('anomalies:getAll')
    if (res.success) adoptRows(anomalies, res.data)
  }
  /** Open the editor on a saved anomaly (by id) or a fresh draft
   *  (e.g. { kind: 'time_traveler', person_ids: [id] }). */
  function openAnomalyEditor(seed = {}) {
    const existing = seed.id ? anomalies.value.find((a) => a.id === seed.id) : null
    anomalyEditor.value = { data: plain(existing || seed) }
  }
  function closeAnomalyEditor() {
    anomalyEditor.value = null
  }
  /** Ask the graph to draw an anomaly's people into its formation (twin
   *  souls side by side, a rebirth chain on an arc, selves mirrored…) —
   *  GraphCanvas answers it as one undoable arrangement step. */
  const anomalyGatherReq = ref(null)
  function gatherAnomaly(id) {
    anomalyGatherReq.value = { id, at: Date.now() }
  }

  // ── Character actions (experimental Character view) ────────────────────────
  /** Upsert a CharacterDoc (create without an id; patch with one). */
  async function saveCharacter(data) {
    const res = await api.invoke('characters:save', data)
    if (res.success) {
      const idx = characters.value.findIndex((c) => c.id === res.data.id)
      if (idx !== -1) characters.value[idx] = res.data
      else characters.value.push(res.data)
    }
    return res
  }

  async function deleteCharacter(id) {
    const res = await api.invoke('characters:delete', { id })
    if (res.success) characters.value = characters.value.filter((c) => c.id !== id)
    return res
  }

  /** Mark one of a person's docs as THE portrait (null clears). The rendered
   *  image itself goes through the images pipeline separately (CharacterView). */
  async function setCharacterPortrait(personId, characterId) {
    const res = await api.invoke('characters:setPortrait', { personId, characterId })
    if (res.success) {
      characters.value = characters.value.map((c) =>
        c.person_id === personId ? { ...c, is_portrait: c.id === characterId } : c
      )
    }
    return res
  }

  function selectPerson(id, { modal = true } = {}) {
    selectedPersonId.value = id
    selectedPersonIds.value = id ? [id] : []
    selectedRelationshipIds.value = []
    marqueeActive.value = false
    if (modal) modalOpen.value = !!id
  }

  // Set the multi-selection outright (the roster's Shift-click range); the
  // primary selection is the last id. No modal.
  function selectPeople(ids) {
    const list = [...new Set(ids)]
    selectedPersonIds.value = list
    selectedPersonId.value = list.length ? list[list.length - 1] : null
    selectedRelationshipIds.value = []
    marqueeActive.value = false
  }

  // Shift-click on the graph canvas: add/remove a person from the multi-selection
  // without opening the detail modal. The primary selection tracks the last touch.
  function toggleSelectPerson(id) {
    if (!id) return
    const cur = selectedPersonIds.value
    const next = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]
    selectedPersonIds.value = next
    selectedPersonId.value = next.length ? next[next.length - 1] : null
    selectedRelationshipIds.value = []
    marqueeActive.value = false
  }

  // Graph marquee (box / lasso) result: remember the full capture, then apply the
  // active type filter to derive what's actually selected.
  function setMarqueeSelection({ personIds = [], relIds = [] }) {
    lastMarquee.value = { personIds: [...personIds], relIds: [...relIds] }
    marqueeActive.value = personIds.length > 0 || relIds.length > 0
    relPopup.value = null
    applySelectionFilter(selectionFilter.value)
  }
  // Re-derive the selection from the last marquee capture for a given filter, so
  // the action pane's Both / Nodes / Bonds toggle narrows (and restores) live.
  function applySelectionFilter(f) {
    selectionFilter.value = f
    const { personIds, relIds } = lastMarquee.value
    const pids = f === 'bonds' ? [] : personIds
    const rids = f === 'nodes' ? [] : relIds
    selectedPersonIds.value = [...pids]
    selectedPersonId.value = pids.length ? pids[pids.length - 1] : null
    selectedRelationshipIds.value = [...rids]
    if (modalOpen.value) modalOpen.value = false
  }
  function clearGraphSelection() {
    selectedPersonId.value = null
    selectedPersonIds.value = []
    selectedRelationshipIds.value = []
    marqueeActive.value = false
    lastMarquee.value = { personIds: [], relIds: [] }
    relPopup.value = null
  }

  // Pending links a NEW person's form opens with ("Add child of X" from a
  // context menu): [{ personId, defKey, dir }] — dir is the side the EXISTING
  // person takes (PersonForm's intent semantics: 'a' = role_a, 'b' = role_b,
  // 'sym'). PersonForm consumes it when it populates.
  const formPreset = ref(null)
  // The Directory folder a NEW person's form files them into ("Add a person
  // here" on a folder); PersonForm passes it as persons:create's folder_id.
  const formFolderId = ref(null)
  function openForm(person = null, { links = null, folderId = null } = {}) {
    if (readOnly.value) {
      notifyReadOnly()
      return
    }
    formPreset.value = !person && Array.isArray(links) && links.length ? links : null
    formFolderId.value = !person && folderId ? folderId : null
    editingPerson.value = person || null
    formOpen.value = true
  }

  function closeModal() {
    modalOpen.value = false
  }
  function closeForm() {
    formOpen.value = false
    editingPerson.value = null
    formFolderId.value = null
  }

  // `animate` grows the new theme out of the clicked control as a circle
  // (lib/themeReveal.js); startup restores pass false so nothing flashes.
  function setTheme(t, { animate = true, origin } = {}) {
    if (!THEMES.includes(t)) return
    const changed = t !== theme.value
    const ornate = (th) => th === 'ink' || th === 'medieval'
    if (t === 'ink') installInkAssets() // paper/brush textures as CSS vars, generated once
    if (t === 'medieval') installMedievalAssets() // vellum, flourishes, seal — once
    if (ornate(t) && !ornate(theme.value)) returnTheme.value = theme.value
    const apply = async () => {
      theme.value = t
      document.documentElement.dataset.theme = t
      await nextTick() // let watchers (renderers) recolour inside the snapshot
    }
    // into or out of ink, the new theme bleeds across as an ink blot; into or
    // out of medieval, it burns through the page
    const reveal =
      t === 'medieval' || theme.value === 'medieval'
        ? 'burn'
        : t === 'ink' || theme.value === 'ink'
          ? 'ink'
          : 'circle'
    if (animate && changed) revealTransition(apply, origin, { style: reveal })
    else apply()
    if (animate) api.invoke('globalSettings:set', { key: 'theme', value: t })
  }

  /** Apply (and, unless `persist` is false, save) the UI accent color. */
  function setAccent(hex, { persist = true } = {}) {
    const clean = normalizeHex(hex) ?? DEFAULT_ACCENT
    accent.value = clean
    const style = document.documentElement.style
    for (const [k, v] of Object.entries(accentVars(clean))) style.setProperty(k, v)
    if (persist) api.invoke('globalSettings:set', { key: 'accent', value: clean })
  }

  /** Open the Style Studio on its Special effects chapter, optionally focused
   *  on one tag / trait ({ kind: 'tag' | 'trait', id }). */
  function openAuras(focus = null) {
    auraFocus.value = focus ? { ...focus, at: Date.now() } : { at: Date.now() }
    toggleSettings(true, { layer: 'app' })
  }

  /** Open/close the Style Studio. `open` forces a state; `layer` brings
   *  that layer ('app' | 'view') to the front as it opens. */
  function toggleSettings(open, { layer } = {}) {
    settingsOpen.value = typeof open === 'boolean' ? open : !settingsOpen.value
    if (settingsOpen.value && (layer === 'app' || layer === 'view')) styleLayer.value = layer
  }

  function toggleAppSettings(open) {
    appSettingsOpen.value = typeof open === 'boolean' ? open : !appSettingsOpen.value
    if (appSettingsOpen.value) appSettingsTab.value = 'general'
  }

  /** Open Settings on a specific tab ('general' | 'help' | 'feedback' | 'about'). */
  function openAppSettings(tab = 'general') {
    appSettingsTab.value = tab
    appSettingsOpen.value = true
  }

  function toggleUserPage(open) {
    userPageOpen.value = typeof open === 'boolean' ? open : !userPageOpen.value
  }

  function toggleProjectsPage(open) {
    projectsPageOpen.value = typeof open === 'boolean' ? open : !projectsPageOpen.value
  }

  function toggleBrowsePage(open) {
    browsePageOpen.value = typeof open === 'boolean' ? open : !browsePageOpen.value
  }

  /** Open the Documentation page, optionally on a topic (docs/docsCatalog.ts
   *  id, or 'topic#section'). Other full-screen pages step aside. */
  function openDocs(topic = '') {
    docsTopic.value = typeof topic === 'string' ? topic : ''
    appSettingsOpen.value = false
    docsPageOpen.value = true
  }
  function closeDocs() {
    docsPageOpen.value = false
  }

  // ── Visits (read-only tours of shared trees — api/visit.ts) ───────────────
  // Same UI reset a project switch does, so no selection/dialog carries over.
  function resetProjectUi() {
    selectedPersonId.value = null
    selectedPersonIds.value = []
    selectedRelationshipIds.value = []
    marqueeActive.value = false
    modalOpen.value = false
    formOpen.value = false
    editingPerson.value = null
    relPopup.value = null
    userCurrentYear.value = null
  }

  /** Open a shared tree read-only in the real views. `file` is a project file
   *  (Browse builds it with toProjectFile); `meta` = { browseId, title,
   *  author } for the visit banner; `portraits` = [[personIndex, url]]. */
  async function visitTree({ file, portraits = [], meta = {} }) {
    let result = { success: false, error: '' }
    await runWithCurtain(
      'switch',
      translate('storeMsg.opening', { name: meta.title || file?.project?.name || '' }),
      async () => {
        const res = await beginVisit(JSON.parse(JSON.stringify(file)), { portraits })
        result = res
        if (!res.success) return
        const returnProjectId = visiting.value
          ? visiting.value.returnProjectId
          : activeProjectId.value
        const returnView = visiting.value ? visiting.value.returnView : activeView.value
        visiting.value = {
          project: res.data,
          browseId: meta.browseId || null,
          title: meta.title || res.data.name,
          author: meta.author || null,
          // The owner's access mode allows downloads → image export is fine too.
          canExport: !!meta.canExport,
          returnProjectId,
          returnView
        }
        activeProjectId.value = res.data.id
        resetProjectUi()
        timeDrag.value = false // retiming writes birth/death — not for visitors
        settingsOpen.value = false
        browsePageOpen.value = false
        projectsPageOpen.value = false
        userPageOpen.value = false
        activeView.value = 'graph'
        await loadAll()
      },
      { min: 850, sub: translate('storeMsg.loadingData') }
    )
    return result
  }

  /** End the visit and go back to the viewer's own project. `toBrowse`
   *  reopens the Browse page (on the tree they were looking at). */
  async function exitVisit({ toBrowse = true } = {}) {
    const v = visiting.value
    if (!v) return
    await runWithCurtain(
      'switch',
      translate('visit.leaving'),
      async () => {
        endVisit()
        visiting.value = null
        activeProjectId.value = v.returnProjectId
        resetProjectUi()
        await loadAll()
        if (caps.value.views.includes(v.returnView)) activeView.value = v.returnView
        if (toBrowse) {
          browseReturnId.value = v.browseId
          browsePageOpen.value = true
        }
      },
      { min: 650, sub: translate('storeMsg.loadingData') }
    )
  }
  // Which Browse tree to reopen after a visit (BrowsePage consumes + clears it).
  const browseReturnId = ref(null)

  // One gentle note per burst of refused edits (a drag or paste can fire many).
  let readOnlyToastAt = 0
  function notifyReadOnly() {
    const now = Date.now()
    if (now - readOnlyToastAt < 2500) return
    readOnlyToastAt = now
    toast(translate('visit.readOnlyToast'), { tone: 'info', icon: 'lock' })
  }
  onReadOnlyRefusal(() => notifyReadOnly())

  // ── Monetization ───────────────────────────────────────────────────────────
  // Plan perks (not caps flags): paid plans are ad-free and wear a badge.
  const adFree = computed(() => planHasPerk(authUser.value?.plan, 'adFree'))
  const isPaid = computed(() => isPaidPlan(authUser.value?.plan))

  /** Open the pricing dialog. `ctx.reason` tailors its headline (a quota
   *  hit, the "remove ads" link…); `ctx.plan` preselects a tier. */
  function openPricing(ctx = {}) {
    pricingContext.value = ctx
    pricingOpen.value = true
  }
  function closePricing() {
    pricingOpen.value = false
  }

  // The server owns the plan: whenever billing reports one that differs from
  // the session's, adopt it and re-read the (plan-dependent) quotas.
  function applyBillingStatus(status) {
    billingStatus.value = status
    if (authUser.value && status?.plan && authUser.value.plan !== status.plan) {
      authUser.value = { ...authUser.value, plan: status.plan }
      refreshUsage()
    }
  }

  async function loadBilling() {
    const [catalog, status] = await Promise.all([
      api.invoke('billing:catalog', {}),
      api.invoke('billing:status', {})
    ])
    billingCatalog.value = catalog.success ? catalog.data : { provider: 'none' }
    if (status.success) applyBillingStatus(status.data)
    return status
  }

  function quoteBilling(plan, interval, coupon) {
    return api.invoke('billing:quote', { plan, interval, coupon: coupon || null })
  }

  /** Begin checkout. Resolves the session; a real provider will hand back a
   *  hosted-checkout `url` to open (docs/MONETIZATION.md). */
  function startCheckout(plan, interval, coupon) {
    return api.invoke('billing:createCheckout', { plan, interval, coupon: coupon || null })
  }

  /** SANDBOX ONLY — finish a checkout as 'success' | 'fail' | 'cancel'. */
  async function completeSandboxCheckout(id, outcome) {
    const res = await api.invoke('billing:completeSandboxCheckout', { id, outcome })
    if (res.success) applyBillingStatus(res.data.status)
    return res
  }

  async function cancelSubscription() {
    const res = await api.invoke('billing:cancel', {})
    if (res.success) applyBillingStatus(res.data)
    return res
  }

  async function resumeSubscription() {
    const res = await api.invoke('billing:resume', {})
    if (res.success) applyBillingStatus(res.data)
    return res
  }

  // Open the profile page behind the curtain so the (brief) fetch of the
  // per-project overview is hidden and the entrance feels deliberate.
  function openUserPage() {
    return runWithCurtain(
      'profile',
      translate('storeMsg.yourProfile'),
      async () => {
        userPageOpen.value = true
        // Give the page a beat to mount and kick off its overview fetch.
        await new Promise((r) => setTimeout(r, 80))
      },
      { min: 700, sub: translate('storeMsg.gatheringAccount') }
    )
  }

  // Switch the display language app-wide and remember it. Guards against
  // unknown codes so a stale/garbage stored value can't wedge the UI.
  function setLanguage(code) {
    if (!isSupportedLocale(code)) return
    language.value = code
    setLocale(code)
    api.invoke('globalSettings:set', { key: 'language', value: code })
  }

  // Set (or clear, with a falsy value) the explicit current year. Clearing
  // reverts to auto-tracking the latest year in the data. Persisted as its
  // own per-project setting.
  function setCurrentYear(year) {
    const y = parseInt(year)
    userCurrentYear.value = Number.isFinite(y) && y > 0 ? y : null
    api.invoke('settings:set', { key: 'userCurrentYear', value: userCurrentYear.value })
  }

  /** Rename what this project calls its entries (blank reverts to 'Person'). */
  function setNoun(word) {
    const w = String(word ?? '').trim()
    noun.value = w || 'Person'
    api.invoke('settings:set', { key: 'noun', value: noun.value })
  }

  /** Ink theme on/off (the topbar 墨 seal): off returns to the theme it left. */
  function toggleInk(opts = {}) {
    setTheme(theme.value === 'ink' ? returnTheme.value || 'light' : 'ink', opts)
  }

  /** Medieval theme on/off (the topbar shield): off returns to the theme it left. */
  function toggleMedieval(opts = {}) {
    setTheme(theme.value === 'medieval' ? returnTheme.value || 'light' : 'medieval', opts)
  }

  /** Pick the icon family (Style Studio → Icons); <html data-icon-style> drives the CSS. */
  function setIconStyle(id, { persist = true } = {}) {
    if (!isIconStyle(id)) return
    iconStyle.value = id
    document.documentElement.dataset.iconStyle = id
    if (persist) api.invoke('globalSettings:set', { key: 'iconStyle', value: id })
  }

  /** Pick the loading-screen animation: one motion, or 'rotate' through them. */
  function setLoaderMotion(id, { persist = true } = {}) {
    if (!LOADER_SETTINGS.includes(id)) return
    loaderMotion.value = id
    if (persist) api.invoke('globalSettings:set', { key: 'loaderMotion', value: id })
  }

  /** Show a tip on loading screens (on by default). */
  function setLoadingTips(on, { persist = true } = {}) {
    loadingTips.value = !!on
    if (persist) api.invoke('globalSettings:set', { key: 'loadingTips', value: on ? 'on' : 'off' })
  }

  /** Switch the person profile's presentation and remember it for this project. */
  function setProfileStyle(id) {
    if (!PROFILE_STYLES.includes(id) || id === profileStyle.value) return
    profileStyle.value = id
    api.invoke('settings:set', { key: 'profileStyle', value: id })
  }

  /** Switch the Directory's card style and remember it for this project. */
  function setCardStyle(id) {
    if (!CARD_STYLES.includes(id) || id === cardStyle.value) return
    cardStyle.value = id
    api.invoke('settings:set', { key: 'cardStyle', value: id })
  }

  /** Open a map in the Map view and remember it for this project. */
  function setActiveMapId(id) {
    if (id === activeMapId.value) return
    activeMapId.value = id
    api.invoke('settings:set', { key: 'activeMapId', value: id })
  }

  /** Switch the Directory's viewing mode and remember it for this project. */
  function setViewMode(id) {
    if (!VIEW_MODES.includes(id) || id === viewMode.value) return
    viewMode.value = id
    api.invoke('settings:set', { key: 'directoryViewMode', value: id })
  }

  /** Merge a patch into the Sheet's column layout and remember it. */
  function setSheetPrefs(patch) {
    sheetPrefs.value = parseSheetPrefs(JSON.stringify({ ...sheetPrefs.value, ...patch }))
    api.invoke('settings:set', { key: 'sheetPrefs', value: JSON.stringify(sheetPrefs.value) })
  }

  /** Save a view's action-wheel slot layout (null reverts to the defaults).
   *  The graph keeps the original `wheelSlots` key; see wheelSettingKey. */
  function setWheelSlots(slots, view = 'graph') {
    const next = slots ? JSON.parse(JSON.stringify(slots)) : null
    if (view === 'graph') wheelSlots.value = next
    else viewWheelSlots.value = { ...viewWheelSlots.value, [view]: next }
    api.invoke('settings:set', { key: wheelSettingKey(view), value: JSON.stringify(next) })
  }
  /** A view's stored wheel layout (null = its catalog's defaults). */
  function wheelSlotsFor(view = 'graph') {
    return view === 'graph' ? wheelSlots.value : viewWheelSlots.value[view] || null
  }

  // Style controls fire on every input tick, and each settings:set rewrites
  // the WHOLE database (desktop: the JSON file; web: an IndexedDB clone) — a
  // slider drag in a big project meant dozens of full saves a second. The
  // reactive value still updates at once; the write is coalesced per key and
  // lands ~300 ms after the last tick — and never while a pointer is still
  // held (a janky drag can leave 300 ms between ticks). Anything that changes
  // the active project (curtains, deletes) flushes first, since the server
  // scopes the key by the project active when the write arrives.
  const pendingSettingWrites = new Map()
  let settingWriteTimer = 0
  let pointerHeld = false
  function scheduleSettingWrites() {
    clearTimeout(settingWriteTimer)
    settingWriteTimer = setTimeout(() => {
      if (pointerHeld) scheduleSettingWrites()
      else flushSettingWrites()
    }, 300)
  }
  function persistSetting(key, value) {
    pendingSettingWrites.set(key, value)
    scheduleSettingWrites()
  }
  if (typeof window !== 'undefined') {
    window.addEventListener('pointerdown', () => (pointerHeld = true), true)
    const release = () => {
      pointerHeld = false
      if (pendingSettingWrites.size) scheduleSettingWrites()
    }
    window.addEventListener('pointerup', release, true)
    window.addEventListener('pointercancel', release, true)
    window.addEventListener('blur', release)
  }
  function flushSettingWrites() {
    clearTimeout(settingWriteTimer)
    settingWriteTimer = 0
    if (!pendingSettingWrites.size) return
    const batch = [...pendingSettingWrites]
    pendingSettingWrites.clear()
    for (const [key, value] of batch) api.invoke('settings:set', { key, value })
  }
  if (typeof window !== 'undefined') {
    window.addEventListener('pagehide', flushSettingWrites)
    // Mobile browsers may kill a backgrounded tab without a pagehide.
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') flushSettingWrites()
    })
  }

  function updateTimelineSetting(key, value) {
    timelineSettings.value = { ...timelineSettings.value, [key]: value }
    persistSetting(`timeline_${key}`, JSON.stringify(value))
  }
  /** Apply several timeline settings at once (looks, chapter resets) — one
   *  reactive update, then persist each key. */
  function applyTimelineSettings(patch) {
    timelineSettings.value = { ...timelineSettings.value, ...patch }
    for (const [key, value] of Object.entries(patch))
      persistSetting(`timeline_${key}`, JSON.stringify(value))
  }
  /** Apply Groups view style settings (one control, a chapter reset) — one
   *  reactive update, then persist each key. */
  function applyGroupsSettings(patch) {
    groupsSettings.value = { ...groupsSettings.value, ...patch }
    for (const [key, value] of Object.entries(patch))
      persistSetting(`groups_${key}`, JSON.stringify(value))
  }
  function updateGroupsSetting(key, value) {
    applyGroupsSettings({ [key]: value })
  }
  function resetTimelineSettings() {
    for (const [key, value] of Object.entries(TIMELINE_SETTING_DEFAULTS))
      updateTimelineSetting(key, value)
  }

  function updateGraphSetting(key, value) {
    graphSettings.value[key] = value
    persistSetting(`graph_${key}`, JSON.stringify(value))
  }

  /** Apply several graph settings at once (theme presets) — one reactive
   *  update, then persist each key. */
  function applyGraphSettings(patch) {
    graphSettings.value = { ...graphSettings.value, ...patch }
    for (const [key, value] of Object.entries(patch))
      persistSetting(`graph_${key}`, JSON.stringify(value))
  }

  function resetGraphSettings() {
    applyGraphSettings({ ...GRAPH_SETTING_DEFAULTS })
  }

  return {
    // media attachments (store/mediaSlice.js)
    ...mediaSlice,
    // sources & citations + confidence (store/sourcesSlice.js)
    ...sourcesSlice,
    // custom calendars + display calendar (store/calendarsSlice.js)
    ...calendarsSlice,
    // account
    authUser,
    authUsage,
    authReady,
    isGuest,
    restoreSession,
    register,
    login,
    guestLogin,
    logout,
    // Supabase Auth (hosted web build)
    usingSupabase,
    user,
    session,
    initSupabaseAuth,
    signUp,
    signIn,
    signOut,
    refreshUsage,
    updateProfile,
    changePassword,
    fetchProjectsOverview,
    fingerprints,
    fingerprintProjectId,
    activeFingerprint,
    fingerprintOf,
    fetchFingerprints,
    openFingerprint,
    closeFingerprint,
    // project
    projects,
    activeProjectId,
    activeProject,
    loadProjects,
    createProject,
    renameProject,
    updateProject,
    duplicateProject,
    exportProjectFile,
    importProjectFile,
    deleteProject,
    switchProject,
    // state
    persons,
    fieldDefs,
    fieldValues,
    fieldDefById,
    fieldValuesOf,
    relationships,
    relTypes,
    relTypeByKey,
    relTypeRoles,
    tags,
    entityTags,
    scenes,
    sceneTags,
    characters,
    maps,
    eras,
    events,
    folders,
    folderOfPerson,
    anomalies,
    backdropImages,
    refreshBackdrops,
    addBackdropImage,
    deleteBackdropImage,
    anomaliesOf,
    worldlines,
    anomalyEditor,
    anomalyFocusId,
    anomalyIgnite,
    anomalyPrefs,
    setAnomalyPrefs,
    saveAnomaly,
    deleteAnomaly,
    refreshAnomalies,
    openAnomalyEditor,
    closeAnomalyEditor,
    anomalyGatherReq,
    gatherAnomaly,
    createFolder,
    updateFolder,
    moveFolder,
    deleteFolder,
    fileIntoFolder,
    formFolderId,
    selectPeople,
    chronicleEditor,
    saveEra,
    saveEras,
    deleteEra,
    saveEvent,
    deleteEvent,
    refreshEvents,
    openEraEditor,
    openEventEditor,
    closeChronicleEditor,
    activeSceneId,
    activeSceneIds,
    draggingPersonId,
    selectedPersonId,
    selectedPersonIds,
    selectedRelationshipIds,
    selectionFilter,
    marqueeTool,
    marqueeActive,
    lastMarquee,
    setMarqueeSelection,
    applySelectionFilter,
    clearGraphSelection,
    inspectorTab,
    modalOpen,
    formOpen,
    editingPerson,
    theme,
    isLightTheme,
    isInk,
    toggleInk,
    isMedieval,
    toggleMedieval,
    accent,
    setAccent,
    settingsOpen,
    styleLayer,
    appSettingsOpen,
    userPageOpen,
    projectsPageOpen,
    toggleProjectsPage,
    browsePageOpen,
    toggleBrowsePage,
    docsPageOpen,
    docsTopic,
    openDocs,
    closeDocs,
    fullPageOpen,
    formPreset,
    visiting,
    readOnly,
    visitTree,
    exitVisit,
    browseReturnId,
    notifyReadOnly,
    pricingOpen,
    pricingContext,
    billingCatalog,
    billingStatus,
    adFree,
    isPaid,
    openPricing,
    closePricing,
    loadBilling,
    quoteBilling,
    startCheckout,
    completeSandboxCheckout,
    cancelSubscription,
    resumeSubscription,
    curtain,
    runWithCurtain,
    openUserPage,
    language,
    graphSettings,
    dynamicsPalette,
    timelineSettings,
    updateTimelineSetting,
    groupsSettings,
    updateGroupsSetting,
    applyGroupsSettings,
    GROUPS_SETTING_DEFAULTS,
    resetTimelineSettings,
    lockNodes,
    cleanView,
    timeDrag,
    currentDate,
    userCurrentYear,
    autoCurrentYear,
    lockLines,
    relPopup,
    activeView,
    noun,
    setNoun,
    programMode,
    caps,
    setProgramMode,
    labsEnabled,
    setLabsEnabled,
    spaceHintSeen,
    markSpaceHintSeen,
    wheelSlots,
    setWheelSlots,
    viewWheelSlots,
    wheelSlotsFor,
    cardStyle,
    setCardStyle,
    profileStyle,
    setProfileStyle,
    iconStyle,
    setIconStyle,
    loaderMotion,
    setLoaderMotion,
    loadingTips,
    setLoadingTips,
    viewMode,
    setViewMode,
    sheetPrefs,
    setSheetPrefs,
    // computed
    selectedPerson,
    personCount,
    coupleCount,
    groupsScenes,
    graphScenes,
    timelineScenes,
    activeScene,
    activeGroups,
    tagsOf,
    membersOf,
    smartMembers,
    smartAsOfYear,
    smartTagEditor,
    openSmartTagEditor,
    closeSmartTagEditor,
    saveSmartTag,
    tagShimmer,
    previewFieldTypeChange,
    changeFieldType,
    setFieldDefault,
    reorderNameSlot,
    // actions
    loadAll,
    createPerson,
    updatePerson,
    deletePerson,
    deletePersons,
    createPersons,
    refreshFields,
    flushSettingWrites,
    createFieldDef,
    updateFieldDef,
    deleteFieldDef,
    reorderFieldDefs,
    setFieldSlot,
    setFieldValues,
    setFieldValuesBatch,
    applyFieldDisplayAll,
    setFieldHistory,
    createRelationship,
    updateRelationship,
    deleteRelationship,
    createRelType,
    updateRelType,
    deleteRelType,
    createTag,
    updateTag,
    setTagAura,
    setTraitAuras,
    auraResolution,
    auraOf,
    auraFocus,
    openAuras,
    deleteTag,
    addEntityTag,
    removeEntityTag,
    createGroup,
    updateGroup,
    deleteGroup,
    moveGroup,
    setGroupVisible,
    placeGroup,
    unplaceGroup,
    addSceneTags,
    addPersonToGroup,
    removePersonFromGroup,
    ensureScene,
    createScene,
    renameScene,
    duplicateScene,
    saveScene,
    deleteScene,
    setActiveScene,
    addSceneTag,
    moveSceneTag,
    setSceneTagVisible,
    removeSceneTag,
    saveMap,
    deleteMap,
    activeMapId,
    setActiveMapId,
    saveCharacter,
    deleteCharacter,
    setCharacterPortrait,
    selectPerson,
    toggleSelectPerson,
    openForm,
    closeModal,
    closeForm,
    setTheme,
    toggleSettings,
    toggleAppSettings,
    openAppSettings,
    appSettingsTab,
    toggleUserPage,
    setLanguage,
    setCurrentYear,
    updateGraphSetting,
    applyGraphSettings,
    resetGraphSettings,
    applyTimelineSettings,
    GRAPH_SETTING_DEFAULTS,
    TIMELINE_SETTING_DEFAULTS,
    hasUnsavedChanges,
    saveCheckpoint,
    revertToCheckpoint,
    historyStatus,
    refreshHistoryStatus,
    undo,
    redo,
    registerLayoutHistory,
    recordLayoutStep,
    recordGroupMoves,
    dropLayoutHistory
  }
})
