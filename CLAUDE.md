# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm run dev          # run the app with hot reload (electron-vite)
npm run build        # bundle main, preload, renderer into out/
npm run dev:web      # run the app as a plain website (browser, IndexedDB backend)
npm run build:web    # static web build into dist/ (plain Vite, no Electron code)
npm run preview:web  # serve the built dist/ locally
npm run typecheck    # tsc --noEmit over the TS files (CI runs this)
npm test             # run the Vitest suite once
npm run test:watch   # Vitest watch mode
npm run lint         # ESLint (flat config, eslint.config.js)
npm run lint:fix     # ESLint with auto-fix
npm run format       # Prettier write
npm run format:check # Prettier check (CI runs this)
```

Run a single test file or test:

```bash
npx vitest run tests/db.test.js
npx vitest run -t "migrates an old single-tree database"   # by test name
```

Requires Node 18.18+. There are **no native modules** — no SQLite, no rebuild step, no
build tools. (Ignore any older notes mentioning `better-sqlite3` / `npm run rebuild` /
`sql.js`.) ESLint + Prettier are configured; CI (`.github/workflows/ci.yml`) gates on
lint, format check, typecheck, and the Vitest suite. New source files should be
TypeScript per the Step 0 decision in `docs/MID_DEVELOPMENT.md`; `src/shared/` and the
api module already are; existing JS converts opportunistically (store next).

**Project constraints (2026-07-10):** deployment is deferred — current work is
client-side features in the local app, but web parity is mandatory (check changes in
`npm run dev:web` too). **Zero cost**: no paid services and nothing that asks for
card/bank details, even free tiers. Mobile is planned web-first (responsive → PWA;
store apps deferred). See `docs/DEPLOYMENT_PLAN.md` and `docs/MID_DEVELOPMENT.md`.

**Product name: Kith 千丝** (Traditional 千絲 under zh-Hant), renamed from "Family Tree"
(2026-11). Brand strings come from `lib/appInfo.ts` (`APP_NAME`, `appNameZh(locale)`,
`appLockup`). Keep the package `name` `family-tree` and the `familytree.*` storage keys —
Electron derives the userData folder from the package name, so renaming it would orphan
every user's data. "家谱/family tree" as a common noun in copy stays.
**Brand kit (2026-11):** mark = "Warp & Weft" 经纬 (`ui/KithMark.vue`, drawn with real gaps
so it reads on any surface; inline SVG favicon in `index.html`); palette = "Imperial" 宫墙
(global.css dark/light tokens, `--brand-2` teal second thread, DEFAULT_ACCENT vermilion
`#a83221`, new installs open on light); lettering = Manrope (bundled
`assets/fonts/`, OFL) + Noto Sans SC / system Hei; tagline `brand.tagline`. **Icon
families** (`lib/iconStyles.ts`, `styles/iconStyles.css`, Style Studio → Icons,
`store.iconStyle` → `<html data-icon-style>`, default `brush`): app icons in `icons.js`
CUSTOM carry `.ui-knot`/`.ui-dot`/`.ui-faint`; every rule has a global selector
(`:not(.ipv *)`) and a preview one (`.ipv-<style>`) — iconStyles.css was generated from a
rule table, keep both halves when editing. Paint servers `#kith-brush`/`#kith-gilt` live
in index.html. **Loading** (`components/loader/`: pure `loaderMotions.ts` + `LoaderMotion.vue`,
tests `tests/loaderMotions.test.js`): the curtain plays `store.loaderMotion` (weave
default, any motion, or `rotate` — per-device turn counter) and shows a tip from
`loadingTips.list` (`store.loadingTips`), never on sign-out.

## Architecture

Electron desktop app **and** browser web app from one codebase: **Vue 3 renderer** +
swappable data backends behind one seam. Desktop persists to a plain JSON file via the
Node main process; the web build runs the same logic in-page against IndexedDB.
Extended docs live in [`docs/`](docs/README.md) — this is the condensed version.

**Process split:**
- `src/shared/` — platform-free TypeScript used by BOTH the main process and the
  browser backend. `dbCore.ts` holds every API channel's business logic
  (`channelHandlers`, pure functions over the DB object), the empty-DB shape, the
  first-run seed, and `WRITE_CHANNELS`; `types.ts` holds the entity types + `Env`
  (injected platform services: uuid, clock, image-file storage). **New data
  operations go here**, not in bespoke `ipcMain.handle`s — then they work on desktop
  and web at once.
- `src/main/` — Node side. `index.js` (BrowserWindow, `appimg://` protocol, unsaved-
  changes close confirmation), `db.js` (the JSON file store + migrations), `ipc.js`
  (a thin Electron shell that registers every `channelHandlers` entry with `ipcMain`
  plus the platform-bound channels `images:openDialog` / `images:bytes`).
- `src/preload/index.js` — the only bridge across the isolation boundary. Exposes
  `window.electronAPI.invoke(channel, data)` and `getImageUrl(path)`. `contextIsolation`
  is on and `nodeIntegration` is off — the renderer has no Node access by design.
- `src/renderer/` — Vue 3 SPA (Composition API, `<script setup>`), identical on
  desktop and web. `src/api/` is the data-access seam: `index.ts` auto-selects
  `backends/ipc.ts` (Electron) or `backends/local.ts` (browser: shared core over
  IndexedDB; photos as data URLs); a future HTTP/Supabase backend slots in beside
  them (`VITE_API_BACKEND`).

**The mandatory data-access chain** — never skip a layer:
```
component → Pinia store action → api.invoke()
   desktop: → electronAPI → ipcRenderer → ipcMain.handle (main)
                → channelHandlers[channel](db, data, env) + save() → { success, data }
   web:     → backends/local.ts → same channelHandlers → IndexedDB persist
```
Components must not call `api.invoke`/`window.electronAPI` directly for
persons/relationships/trees; add a store action instead. (Image lists are the one
pragmatic exception — some components call `images:*` directly.) `window.electronAPI`
may only be referenced inside `api/backends/ipc.ts` (plus feature-detection), so the
web build keeps working.

**Persistence** (`src/main/db.js`): all data is one pretty-printed JSON file at
`<userData>/db/familytree.json`, rewritten in full on every `save()`. Photos are
copied into `<userData>/images/<uuid>.<ext>` and served via the privileged `appimg://`
protocol (never `file://`). `initDB()` is idempotent and self-migrating (tree→project rename,
years→DateValues, scenarios→scenes, factions→tags, graphState→graph scenes) and
seeds a sample family on first run. Data is scoped per project via `project_id`;
deletes cascade explicitly (person → its relationships + image files +
`entity_tags` rows; tag/scene → their join/placement rows; project → its maps). On the web build the same data (including the
same seed) lives in a single IndexedDB record instead, with photos stored inline as
data URLs — see `src/renderer/src/api/backends/local.ts`. Like IPC, it hands back
a `structuredClone` of every result (handlers return live DB rows; without the copy
an in-place update returned the very object the store held and Vue saw no change).

**Channel conventions** (`src/shared/dbCore.ts` + shells): channels are named
`domain:action`. Handlers mutate the raw DB and return plain data or throw; the shell
wraps that in `{ success: true, data }` / `{ success: false, error }` — exceptions
never cross the seam. Callers check `success` before reading `data`. The shell
persists after any channel in `WRITE_CHANNELS` before returning. Writes tag new
records with the active `project_id`; reads filter by it. Handlers may be async
(the auth ones are) — both shells `await` them.

**Undo/redo** (`src/shared/history.ts` + the `history:*` channels): dbCore wraps
every channel in `UNDOABLE_CHANNELS` (data edits: persons/fields/relationships/
relTypes/tags/entity_tags/scene_tags add-remove/images/characters — NOT scenes or
settings, which the checkpoint owns) with a before-snapshot of the active
project's rows; `history:undo`/`redo` swap the live rows against the top snapshot
(per-project stacks, in-memory only, cap 50). A throwing handler rolls back to
its snapshot, so writes are atomic. Image-file deletion is deferred + GC'd so
undoing a delete keeps photos. The store's `undo()`/`redo()` reload the data
slices and `historyStatus` drives the topbar buttons (Ctrl+Z / Ctrl+X; the api
seam's `onUndoableMutation` keeps status fresh). Tests: `tests/history.test.js`.
On top sits ONE client-side **undo timeline** per project in the store (the
journal): data steps (mirroring the server stack 1:1) interleaved with
**arrangement steps** — graph node drags, bezier curve reshapes/resets, node
size/colour styles, layout refreshes, Directory drops, Spotlight recasts (mementos
from GraphCanvas `captureLayoutState`, restored by `restoreLayoutState`, which
the store calls through `registerLayoutHistory`), and Groups ring moves
(`recordGroupMoves`, restored in the store). Ctrl+Z reverts the newest step of
either kind; `historyStatus` is computed from the journal (`undoChannel`
'layout:<label>' for arrangement steps, so `undoToast` never reverts the wrong
edit). A checkpoint revert drops the arrangement steps.

**Accounts & auth** (`src/shared/auth.ts` + the `auth:*` channels in `dbCore.ts`):
the app is username/password gated, built website-shaped so the hosted backend can
adopt it wholesale. Passwords are PBKDF2-SHA256 (Web Crypto, 600k iterations,
per-user salt + stored iteration count); login is throttled (5 fails → 5-minute
lock) and failures stay deliberately vague. `auth:register`/`auth:login` return a
30-day bearer token; the api seam (`api/index.ts` + `api/session.ts`, token in
localStorage) wraps EVERY `invoke` payload in a request envelope with that token —
the local stand-in for a session cookie. Both shells run the same middleware:
`unwrapRequest` → `resolveSession` → an `AuthCtx` (`{ user, token }`) passed as the
handlers' 4th arg; channels outside `PUBLIC_CHANNELS` (auth + globalSettings) are
rejected without a live session. Projects carry `user_id` (the first registered
account claims pre-auth projects; ownership violations read as "not found"), and
per-plan quotas (`PLAN_LIMITS` — people/projects/photos on the free tier) are
enforced in `persons:create`/`projects:create`/`images:add`. UI: `AuthGate.vue`
(sign in / register + `LegalModal.vue` Terms & Privacy), `AccountMenu.vue` (topbar
chip: plan, usage bars, sign out), `UserPage.vue` (full-screen profile page —
profile fields via `auth:updateProfile`, password via `auth:changePassword`,
project cards via `projects:overview`, plus a disabled preview of the planned
sharing feature; see the `ProjectShare` placeholder in `types.ts`); `App.vue`
only loads data behind a restored session. When adding a channel, decide whether
it needs `ctx` and NEVER return password/salt fields to the renderer.

**Monetization** (`src/shared/billing.ts` + the `billing:*` channels,
`components/billing/`, `lib/ads.ts`; full status + backend to-do in
[`docs/MONETIZATION.md`](docs/MONETIZATION.md)): plans Free/Plus/Pro
(`PLAN_CATALOG` prices + `PLAN_LIMITS`; paid `PLAN_FEATURES` are `'*'` — paying
never removes a feature). Ads/badges are plan **perks** (`planHasPerk`), not caps
flags. NO real payments exist: checkout runs a **sandbox** provider, enabled only
when the shell sets `env.billingSandbox` (dev builds); otherwise checkout refuses.
The server owns the plan — the renderer adopts `billing:status`
(`store.applyBillingStatus`), never sets it itself. UI: `PricingModal.vue`
(`store.openPricing(ctx)`), `BillingPanel.vue` on the profile page, `PlanBadge.vue`,
topbar ✦ Go Plus, and `AdSlot.vue` house ads on discovery surfaces only (Browse,
Projects page — never editor views, never paid plans). Quota refusals anywhere
surface an upgrade toast via `onPlanLimit()` in `api/index.ts`. Tests:
`tests/billing.test.js`.

**Browse page** (`BrowsePage.vue` + `components/browse/`, topbar 🧭 Browse,
`store.browsePageOpen`): community trees in four cumulative **access modes**
(`ShareAccess` in `types.ts`: glasshouse = view · seedbank = + download ·
graft = + fork · grove = + co-edit; owners set theirs as `Project.access` in
the Projects page edit dialog, validated by `projects:update`). The community
is MOCK until the hosted backend (`browseData.ts`: profiles + projects with real
people/edges in a tiny edge DSL); pure search/filter/recommend/layout/fun-facts
and the graft file builder live in `browseModel.ts` (tests:
`tests/browseModel.test.js`). Grafting = `toProjectFile()` → the ordinary
`projects:import`. Viewer likes/saves/follows are per-account localStorage
(`browseSignals.ts`). **Open tree = a read-only VISIT** (`api/visit.ts`,
`store.visitTree` / `exitVisit`, topbar `browse/VisitBar.vue`): the project file is
imported into a throwaway in-memory DB and the api seam routes every project-scoped
channel there (auth/billing/globalSettings/projects stay real) — reads served, data
writes refused (`READ_ONLY_ERROR` → one `notifyReadOnly` toast), arrangement writes
(scenes, scene_tags, settings) kept in the visit only. `store.readOnly` hides edit
affordances (add/edit/delete, edit modes, wheel, time drag); new edit UI must check
it. Owners allow it per project (`Project.explore`, default on; `canExplore` —
implied by download-or-more access). Tests: `tests/visit.test.js`. Full-screen pages gate hotkeys on
`userPageOpen || projectsPageOpen || browsePageOpen`.

**The trait system** (`src/shared/fields.ts` + the `fields:*` channels): every
person property is a user-defined typed **FieldDef** (text/boolean/number/
number_range/select/slider/date/date_range; `custom_date*` reserved for custom
calendars) with per-person **FieldValue** rows — all optional. Defs are
project-scoped; `locked` = rendered on every form; five **slots**
(name/gender/birth/death/highlight) drive graph rendering — gender resolves to
a 0..1 gradient position (`gender_t`) between the Style Studio palette's male/female
colors. The legacy Person columns (`name`, `birth`, `death`, `gender`,
bio/occupation/location, plus `graph_label` and `highlight`) are **derived
snapshots** recomputed by `recomputeSnapshots()` on every trait write, so views
and layout math read them unchanged — never write them directly.
`persons:create/update` still accept the legacy column payload (adapted onto
the system defs via `sys` keys) and/or a `values` array.
`migrateFieldSystem` gives old projects default locked defs and adopts their
column values; the seed and `projects:create` do the same for new ones. The
Add/Edit Person form (`PersonForm.vue` + `components/personForm/`) is a
two-panel sheet: live node preview, Slot Dock, drag-reorderable trait list,
searchable `PersonPicker` (inline person creation — also used in
RelationshipsView), named image slots (`ImageRecord.role`), typed tags. UI
labels come from `store.noun` (per-project setting; the data layer stays
"person"). **Payloads crossing `api.invoke` must be plain JSON** — Vue
reactive proxies make Electron IPC throw "An object could not be cloned".
Tests: `tests/fields.test.js`.
**Types & the Groups-view manager** (`components/factions/`): a "type" is a free-text
organising label — `Tag.type` for tags, `FieldDef.category` for traits (UI says "Type";
`FieldDef.type` stays the input kind). Both are cleaned by `cleanTypeLabel` (fields.ts) in
the `tags:*` / `fields:*` handlers; absent/'' = untyped. `TagTraitManager.vue` (Groups
toolbar → Manage; pure list math in `manageModel.ts`) edits names/colours/types, scene
placement (`store.placeGroup`/`unplaceGroup`), lock/order/effects/delete, with a type chip
strip. The Groups "+" scene button opens `NewSceneDialog.vue` when any manual tag exists:
pick tag types (`sceneSeed.ts`) and the scene is created pre-populated — placements go in
as ONE atomic, undoable `scene_tags:addMany` (`store.addSceneTags`, also in `supabase.ts`),
laid out with `arrangeInRing`, BEFORE the scene is activated so the view refits. The
Directory's filter panel gains **trait filters** (`people/TraitFilters.vue`, pure matching
in `people/traitFilters.ts`: select = any-of, yes/no, number range, text contains; filters
AND; dates stay with the Life facet) and a Groups facet sectioned by tag type (a type's
name toggles all its tags). Tests: `tests/types.test.js`, `tests/groupsManage.test.js`.

**Name generator** (pure `lib/nameGen.ts` + corpora `lib/nameCorpora.ts`; UI
`personForm/NameDice.vue`, the dice in SlotDock's Name bay): an order-3 character
Markov chain (never backs off below order 2; syllable mode for pinyin/romaji), seeded
RNG, rejects training copies/near-copies, degenerate strings and out-of-range lengths.
`suggestNames` blends a culture corpus (`NAME_CORPORA`: english/norse/roman/slavic/
celtic/elvish/dwarven/japanese/chinese; labels `nameGen.corpus.*`) with a tag's members
(tag weight n/(n+`TAG_PRIOR`); `closestCorpus` picks the base culture), honours the
gender slot (`genderFromT`), and takes the surname from the parents (keeping the
family's name order) → the tag's commonest surname → generated (Norse patronymics,
gendered Slavic surnames). Source remembered per project (localStorage
`familytree.nameGen.source`). Tests: `tests/nameGen.test.js`.

**The relationship-type registry** (`src/shared/relTypes.ts` + the `relTypes:*`
channels): every `Relationship.type` points at a project-scoped
**RelationshipTypeDef** (like traits point at FieldDefs). Built-in defs
(parent_child/adopted/spouse/sibling/partner/friends/likes/rival/mentor/
subordinate) are seeded per project by `migrateRelationshipTypes` / the seed /
`projects:create`; they can be tuned (label/weight/color/glyph/statuses) but
never deleted; custom defs are user-created (key = their id; deleting one
cascades its relationships). Two def fields drive ALL graph behavior — never
match type literals in layout/render code: **`weight`** (−1..+1 structural↔
affinity spectrum) is each link's spring strength in the 2D and 3D force
simulations (0 = decorative overlay, negative = the `repelLinks` force pushes
the pair apart), and **`symmetryRole`** ('vertical' | 'horizontal' | 'none')
tells the hierarchy math (`familyTreeLayout.ts` — pure, takes an optional
`typeRoles` map) which edges are parent→child vs couple vs invisible to the
tree. `relationships:create/update` validate the type against the registry;
rows also carry optional `label` (per-edge display text) and `ended`. The
legacy trio keeps color '' → the Style Studio palette's per-type colors. UI: PersonForm
intent chips are generated from the registry (grouped by `band`; Simple mode =
family band only, per `caps.relTypePicker`/`customRelTypes`), and
`RelTypesPanel.vue` (Relationships view → ⚙ Types) edits defs — the weight
slider needs `caps.tuneAffinity` (Advanced). Tests: `tests/relTypes.test.js`.
**Relationship dynamics** (`src/shared/sentiment.ts`; WILD_IDEAS A3): every
`RelationshipTypeDef` carries a `sentiment` (−1 cold … +1 warm; built-ins from
`BUILTIN_SENTIMENT`, backfilled by `backfillRelSentiment` in
`migrateRelationshipTypes` and after `projects:import`); edges may override it with
`Relationship.sentiment` / `intensity` (null = inherit / `DEFAULT_INTENSITY`; clamped
in `relationships:create/update` and `relTypes:*`; hosted columns in
`supabase/add_rel_sentiment.sql`). Pure math: effective values, `nodeTemperatures`
(intensity-weighted mean) and a diverging OKLab ramp (`sentimentColor`, per-theme
`DYNAMICS_PALETTES` under the user's `graphSettings.dynamicsWarm/Cold`, '' = theme
default → `store.dynamicsPalette`). UI: Feeling sliders in `RelTypesPanel` and the
Relationships view editor (`components/sentiment/`). The graph's **Dynamics lens**
(Relationships pane switch + `graph/DynamicsLegend.vue`) recolours links on the ramp,
sizes them by intensity, dashes cold bonds and rings people by temperature (colours
precomputed in the `dynamicsLinks` / `dynamicsNodes` computeds). The `relTypes` deep
watcher only restarts the simulation on weight/role/direction changes. Tests:
`tests/sentiment.test.js` + dynamics blocks in `relTypes` / `projectFile`.
**Auras** (`src/shared/auras.ts`; UI in `components/auras/`, Style Studio →
Whole app → Special effects, plus "Special effect…" in a trait's menu and on tag
chips → `store.openAuras(focus)`): special effects attached to a **tag**
(`Tag.aura`) or a **trait** (`FieldDef.auras` — rules with a condition: select
"is one of", text "contains", numeric/date "range" by value/year, boolean = true;
numeric rules may `scale` strength with the value). Written through
`tags:update` / `fields:updateDef` (so one undo step each; sanitized by
`sanitizeAura` / `sanitizeTraitAuras`, rules re-checked when a select loses an
option). `resolveAuras` → `store.auraOf` (personId → ResolvedAura) merges slots
by priority: specific trait rules > tags > "has any value" rules. Drawn as: an
**ornament** in the node shader (`NodeMaterial.js` `auraLayers` — halo, flame,
frost, sparkle, crown, shadow, storm, bloom + the five decor ornaments in the
aura's colour; per-instance `iAura` = (id, strength, ignite start, colour packed
as 0xRRGGBB by `packRGB`) on `NodeLayer`, so graph nodes AND timeline avatar pins
wear it; it replaces the global decor on bearers; `avatar: -2` = rim-only, used
under the ink timeline's 2D seals). **Gotcha:** the node shader's scalars are packed
four to an attribute (`iLook`, `iState`, `iAura` in `NodeLayer`) because desktop
Electron's ANGLE/D3D11 backend also spends an attribute slot on `gl_InstanceID` —
one too many and the program fails to link ("Too many attributes" = nodes and
timeline pins vanish, links still draw). Headless Edge/the web build does NOT
catch it; pack new per-node scalars into vec4s and check on desktop. Also drawn: a
**line effect** on the bearer's timeline lifeline and on graph bonds whose two
ends share it (`auraLineBetween`), and an optional **tint** (node ring, lifeline
colour). Newly assigned auras **ignite**: a staggered shockwave cascading down the
generations (`iAura.z` ignite start, `AURA_IGNITE_DUR`; never under reduced
motion). Hosted: `factions.aura` column (`supabase/add_tag_auras.sql`). Tests:
`tests/auras.test.js` (also pins `AURA_LINES` to `LINE_FX` and the shader ids).
**Aura pieces** (2026-12): an aura may also wear a **crest** above the node (`AURA_CRESTS`:
cross/arrow/star/heart/diamond/crescent/flame/sword/eye), **sides** (`AURA_SIDES`: wings,
batwings, horns, laurel, blades, spikes, ribbons), a name **underline** (`AURA_UNDERLINES`,
Canvas-2D `auras/underlineDraw.js`, drawn by `TextGuideOverlay` and the classic timeline
labels off the decor clock) and a `color2`. Every slot resolves separately (highest
priority wins each). No new attributes: `iAura.x` = ornament + 32·crest + 512·sides
(`packAuraId`), `iAura.y` = strength (4 bits) + 16·piece strength + 256·piece rgb555
(`packAuraK`); bearers of a crest or sides get a quad `AURA_GROW`× larger. `auras/auraVisual.js`
maps a ResolvedAura to what the renderers take (graph, timeline, `AuraStage` preview share it).
Ordered traits (number/range/slider/date) can **ramp**: the colour mixes `color` → `color2`
in OKLab by `valuePosition` (rule range → trait min/max → the project's observed span; scale
uses the same span). Starters live in `auraCatalog.js` (`newRuleFor`, `valueGlowRule`,
`tierRules`, `optionRules`). In the person form every trait row and slot card has a
`personForm/TraitFxChip.vue` that opens `auras/TraitEffectsPanel.vue` inline (starters, rule
list with a live "this person" badge, AuraEditor). Not yet drawn on the ink timeline.
**Chronicle** (`src/shared/chronicle.ts` + the `eras:*` / `events:*` channels;
UI in `components/chronicle/`, 📜 toggle on the Timeline and Graph): project-scoped
**eras** (named spans, open ends allowed, colour + icon) and **story events** (a
date or span, kind from `EVENT_KINDS`, importance 1–3, a cast of `person_ids`,
place, description). Sanitized on every write (`applyEraPatch` /
`applyEventPatch`), undoable (history.ts snapshots both), carried by project
copy/export/import, cascaded on project delete; deleting a person drops them from
casts. `eras:saveMany` adds a preset pack (`presetEras`: world history,
generations, centuries, fantasy ages) as one undo step. One dialog
(`ChronicleEditor.vue`, `store.openEraEditor` / `openEventEditor`) edits both.
Drawn on the Timeline by `timeline/chronicleDraw.js` (era bands + gutter rail +
sticky headers, event pills on a rail with hairlines and cast rings; classic and
ink renderers), on the Birth layout by `TextGuideOverlay._drawChronicle`, in the
profile's Chronicle section ("Lived through", events, era dawns) and as the
current-era chip + track stripes on the Time slider. Dated events stretch the
Timeline axis (`computeTimelineLayout` `extraYears`). Not yet in `supabase.ts`
(the store treats a failed load as an empty chronicle). Tests:
`tests/chronicle.test.js`.
**Directory folders** (`src/shared/folders.ts` + the `folders:*` channels; UI = the right
dock's Directory roster `RightSidebar.vue`, pure rows/drop math in
`components/roster/rosterTree.ts`, verbs in `lib/menus.ts` — `folderMenu`,
`moveToFolderEntry` in every person/selection menu): a project-scoped folder TREE
(`Folder.parent_id`, ≤ `FOLDER_DEPTH_MAX` deep, dense sibling `sort`) whose
`person_ids` file each person in at most ONE folder (none = "Unfiled"). Organising only —
membership lives on the folder, never on Person, so filing someone doesn't touch
`store.persons` or wake the canvases. Every write answers with the project's whole folder
list (`store.folders`, adopted via `adoptRows`); undoable (history.ts snapshots them);
deleting a folder moves its people + subfolders up a level; person delete drops them
(`unfile`); copy/export/import remap ids (`repairFolders` on import);
`persons:create` takes an optional `folder_id` (folder menu → "Add person here").
Open/closed state is per viewer (localStorage `familytree.roster.collapsed`). Roster
drags: people → folder (multi-select with Ctrl/Shift-click), folder top/bottom band =
reorder, middle = nest; the dragged row stays mounted (`dragKey`). Not yet in
`supabase.ts` (a failed load = a plain roster). Tests: `tests/folders.test.js`.
**Census** (`components/time/censusMath.ts` + `CensusPanel.vue`, people button on the
Time slider): a live demographic ticker for the scrubbed year. `buildCensus(persons,
relationships, relTypeRoles, { refYear })` sweeps the data span once per data change
so `censusAt(index, year)` is an O(1) read: alive, couples (`symmetryRole`
'horizontal', not `ended`), mean/median age, decade-to-date births/deaths, generations
alive, gender split (`gender_t`), oldest living; series via `populationSeries` /
`decadeSeries` / `groupSum`. Rules (file header): whole years; born/died in Y counts
in Y; unknown death = alive ≤ 100 years and not past `store.currentDate`; undated
bonds start 25 years into the shared life (as on the Timeline). Numbers ease via rAF
(instant under reduced motion); sparkline click = travel there; open state per viewer
(localStorage `familytree.census.open`); only mounted while open. An **Ages** pyramid
(`agePyramid`: 10-year bands, 90+ on top, gender palette sides) follows the scrubbed
year. Tests: `tests/census.test.js`.
**Family fingerprint** (WILD_IDEAS D4; `src/shared/fingerprint.ts` + the read channel
`projects:fingerprints`, `lib/familyFingerprint.ts`, `components/fingerprint/`): pure
O(n + e) `FingerprintFeatures` per project (generations via `symmetryRole`,
families/branching, couples, founding lines, islands, decade span, gender balance, top
tag colours, FNV seed) → a deterministic mandala; ONE shape list rendered by both
`drawMandala` (canvas) and `mandalaToSvg`. Rings = generations, petals = families,
star = founding lines, rosette = couples, halo = decades, satellites = islands.
Randomness is seeded by (seed, slot), never by counts, so growth nudges it gently. The
store caches other projects (`fingerprints`, fetched with `fetchProjectsOverview`) and
derives the active one live (`activeFingerprint`). `FingerprintMandala.vue` draws
lazily, debounces, spins via CSS only; `FingerprintDialog.vue`
(`store.openFingerprint(id)`) = legend + PNG/SVG download. Cover art on Projects page
cards/rows and UserPage project cards. Supabase computes it from paged selects, falling
back to `countsOnlyFeatures`. Tests: `tests/fingerprint.test.js`.
**Kinship** (`components/kinship/`, graph header 🧬): a pure engine in
`kinshipGraph.ts` (KinIndex from persons + relationships via `symmetryRole`;
`bloodFrom` = closest common ancestor → (up, down) on the cousin chart with
half/adoptive flags; `kinshipLens` = everyone's relation to one person incl.
spouse/in-law/affine/step/co-parent/social; kinship coefficient φ → shared-DNA r,
inbreeding F, the Bloodline meter bands; ancestor fan + pedigree collapse;
linchpins (articulation points), founders, tangled couples, `walkChain`) and
`kinshipNames.ts` naming in **English / Norsk / 简体 / 繁體** (Chinese reads the
link chain: 堂/表, 伯/叔 by age, 的-chain fallback). The naming language is its
own per-viewer choice (`kinshipLang.ts`, localStorage). `useKinship()` shares
one index + a per-anchor lens cache. UI: `KinshipPane` (Lens — node rings +
overlay pills drawn by `TextGuideOverlay._drawKin`, ripple reveal; Walk; Insights),
`KinshipCard` (trace card headline + `KinArch` + DNA + `BloodMeter`),
`KinshipSection` in the profile (named relatives + `FanChart`), `KinshipQuiz`.
Only `parent_child` counts toward DNA; `adopted` is legal kin. Tests:
`tests/kinship.test.js`.
**Arrange** (pure `components/graph/arrangeFamily.ts`, tests `tests/arrangeFamily.test.js`;
UI `components/arrange/ArrangeMenu.vue` beside Refresh on the Graph and Timeline bars, its
menu TELEPORTED to body — the bars' `overflow-x: auto` clips anything above them): sort
siblings by birth (eldest left/right) and couples together (man left / right / random; the
married-in partner joins the blood relative). On the graph both go through
`arrangeFamilyXY`, which re-lays every row it touches as a packed, tidy-tree list: units =
a blood child + joined partners (`SPOUSE_GAP`), siblings `NODE_GAP` apart but pushed apart
by their descendants' per-row outlines (cousins `NODE_GAP + FAMILY_GAP`), each family's
blood children centred under their parents, a person's families ordered by where they hang
so lines never cross (half-siblings by different partners stay in separate runs), every
row below a re-laid one re-laid too, root families packed apart (`placeApart`,
least-squares `isotonicPlace`). Married-in partners always come along; two blood partners
only when already together (`reach`). Birth keeps y (`keepY`); other types level each row.
People outside the touched rows don't move. The timeline reorders `laneOrder` (union runs,
`arrangeSiblingsOrder`). One undoable step (`'arrange'`). With a selection, arrange AND
Refresh move only the selected (graph arrange: the selected one's row, a selected parent's
children's rows, and what hangs below them); a scoped graph refresh lays the fresh layout over the current picture
(`scopedRefreshTargets`), the timeline re-seats lanes (`scopedRefreshOrder`). Hidden in
Spotlight and 3D.
**Graph lanes** (pure `graph/graphLanes.ts`, tests `tests/graphLanes.test.js`; wiring
`graph/useGraphLanes.js`, bar button `arrange/LanesMenu.vue`, key **L**, stripes
`TextGuideOverlay._drawLanes`): Free / Birth / Generations only, per scene layout type as
`scene.layouts[type].config.lanes = { width }` (absent = off). Everyone stands at x = lane·width
(`laneWidthFor`); positions stay the source of truth (lane = round(x / w)). Lanes are SHARED —
two people collide only in the same lane with |Δy| < clearance (Generations: same row). Drag =
live preview (others ease aside per rAF, outside Vue), drop = `planDrop`: left half of a lane
pushes right, right half left, the ripple stops at the first gap; Shift-drop inserts a lane.
`ctx.laneSnap` (set from the composable) makes EVERY `animateToPositionsWithReset` glide land on
lanes (`snapAll`, order-preserving) except history restores; newcomers take free cells
(`seatFresh`), Directory drops push. Turning on remembers everyone's spot (`config.lanes.home`, `homeOf`); turning off
glides them back (`returnHome`; Birth/Generations restore x only) unless the viewer ticked
"Keep positions" (localStorage `familytree.graphLanes.keep`). "Always open a new lane"
(`familytree.graphLanes.insert`) makes a plain drop insert and Shift push. On/off, width and Close gaps = one `'lanes'` arrangement
step; `captureLayoutState` carries `lanes` so undo flips the switch too (`lanes.read()` after a
restore).
**Family loops** (Focus pane → Family loops; pure `graph/familyLoops.ts`, drawing
`graph/webgl/familyLoopsDraw.js` via `TextGuideOverlay`, UI `graph/FamilyLoopsSection.vue`,
tests `tests/familyLoops.test.js`): formless loops around a mother / father / couple and
their children, 1–4 generations. With "all children" a loop descends through children of
the root's sex (couples: everyone); a daughters/sons filter keeps and follows only those.
Outline = marching-squares zero contour of a smooth union of node discs + spanning-tree
capsules, traced in WORLD space and cached per loop (re-traced on member moves within a
per-frame budget). Styles halo/haze/watercolor/lasso/ants/dotted/aurora/bubble/comet; shapes
round / square (`roundBox` members + elbow-connector bridges) / cloud (`scallop` on the traced
ring); sliders Line (stroke ×), Room (pad ×) and Waist (`loopOutline`'s `waist` 0..1 = bridge
girth; absent = the old `bridge` default, which tag clusters rely on) — `LOOP_TUNING`; intro inflates + traces
each loop oldest generation first; hovering a loop or person lifts its loops (overlay
`loopAt`); `overlay.wantsFrame` keeps the renderer's loop alive only while animating.
Prefs per viewer (localStorage `familytree.familyLoops`).
**Shaped links** (break points; pure `graph/linkPath.ts`, tests `tests/linkPath.test.js`;
interaction `graph/linkShapeEditor.js`, handles `graph/webgl/linkShapeDraw.js` via
`TextGuideOverlay`): a link's hand-made path lives in the scene `curves` map as
`{ p: [[u, v, kind]], s }` — points in the chord frame (u along S→T, v along its left
normal, in chord lengths; mirrored when `s` ≠ person_a) so they follow their nodes; kind 0 =
smooth (centripetal Catmull-Rom), 1 = corner (rounded fillet `CORNER_FILLET`); ≤
`SHAPE_MAX_POINTS` (24). Legacy cubic `{a,b,s}` records still work. `applyCurves` stamps
`d._shape`; `routePoints` routes it under EVERY line type, so trimEnds, caps/bodies, line
effects, picking, overlay and exports follow. LinkLayer's ribbon buffer is laid out PER
LINK (`_seg`/`_off`, `linkSegments(d)`, `needsGeometry`/`takeRelaid`) — never assume a
fixed SEG per link. Edit mode `shape` (Edit pill / wheel, pen-tool): click/drag a line =
insert + drag a point; snaps H/V/45° and to neighbours / node centres (Alt off; node guides
stop at the rim); dblclick morphs smooth↔corner (tweened); Delete / Alt-click removes;
arrow keys nudge (burst = one step); right-click menu. Each gesture = one `'curve'`
arrangement step. Hidden under readOnly, in 3D and when `caps.style === 'none'`.
**Fan chart** (7th graph layout type `fan`; pure `graph/fanLayout.ts`, tests
`tests/fanLayout.test.js`; composable `graph/useFanMode.js`, header `graph/FanHud.vue`,
guides `graph/webgl/fanGuidesDraw.js` via `TextGuideOverlay`): one centre person
(`layouts.fan.config.mainId` — default the selection → Spotlight main → deepest ancestry)
with ancestors on concentric arcs, father's line left / mother's right (parents ordered by
`gender_t`, birth before adoptive, then birth year); wedges halve per generation (`compact`
sizes them by known people), ring radii grow so slots never overlap; `span` 180/270/360;
`descendants` (null = auto) adds a bow-tie of descendants opposite (none at 360°). Spouses +
siblings (`baselineKin`) stand on the baseline beside the centre (a small inner ring at
270/360). Pedigree-collapse repeats = ghost "echo" slots; adoptive parents a dashed thread;
unknown parents empty slots whose click opens Add parent (not under readOnly). Everyone
else is parked on dimmed orbits hugging the fan (> 40: 0.55× size, names only on
hover/select/search via `fanQuietLabel` in `labelOpacityOf`); bonds into them fade
(`fanLinkDim`); the camera fits the fan + baseline kin only. Generation captions sit in the
largest name-free stretch of their ring (`arcLabelSpot`). Entrance unfolds by generation via
`animateToPositionsWithReset`'s `path` (`fanPath`) + `fit` options; re-centring glides;
Arrange hidden; undo like Spotlight (memento `fanCfg`). **Trace picker:** Trace arms
`kinship/TracePicker.vue` (graph + timeline TraceCard): pick someone and the camera frames
both (`frameIds`) before the chain draws; the person menu's "Trace connection to…"
(`traceEntry` in menus.ts) goes through `lib/traceRequest.ts`. Not in Space 3D (no trace
drawing there).
**Tag clusters** (graph header magnet → `graph/TagClusterStrip.vue`; pure
`graph/tagClusters.ts`, wiring `graph/useTagClusters.js`, membranes
`graph/webgl/tagClusterDraw.js` via `TextGuideOverlay`, tests `tests/tagClusters.test.js`):
pick a tag type, then chips or "Cluster all" — a VIEW LENS stored in
`scene.layouts[type].config.tagClusters` (`{tags, type, home?, placed?}`), deliberately not
an undo step, allowed in read-only visits. Organic: a live `clusterForce` (one tag → its
centroid; several → `layoutCentres`); cross-cluster links slacken (`linkFactor`, multiplied
into the link strength; `relink` re-reads it); above `GATHER_MIN` (120) people a toggle first
glides people into packed discs (`gatherTargets`) because a pull can't sort a jammed
packing. Free/Birth/Generations plan with `pinnedTargets` (Free 2D, the row layouts
sideways only) and glide (`applyArrangement(moved, { record: false })`); Clear sends people
home unless hand-moved since. `keepInView` fits into the canvas minus the strip's rect
(`stripRect`), never zooms in, skips tilt. Spotlight/Fan/Space show a hint. Membranes reuse
`loopOutline` (family loops untouched), then `solidRings` keeps outer outlines only (holes
and small islands dropped); cached per cluster, re-traced within an 8 ms frame budget,
round-robin. **Physics chapter** (Graph Style Studio): `PHYSICS_CONTROLS` /
`PHYSICS_KEYS` in styleCatalog.ts — gravity, link distance, generation pull from Standard;
link strength, repulsion, collision padding, cluster strength Advanced only (`entryVisible`,
entry `cap: 'full'`); settings `centerGravity`, `linkStrength`, `collidePad`, `genPull`,
`clusterStrength`. Each row has a `style/StHelp.vue` "?" popover (opens beside the studio
panel) with a `style/PhysicsDemo.vue` loop (transform-only, off under reduced motion);
gravity + generation pull are `physicsForce` in the same sim.
**Graph looks** (tests `tests/graphLooks.test.js`, `tests/sceneBackdrop.test.js`):
*parent lines by side* (`graph/parentSides.ts`, Whole app → Palette; `parentSides`,
`fatherColor`/`motherColor` '' = gender colours, `parentSideFade`): vertical-role links take
the parent's side (`gender_t` mix, OKLab-lifted per ground by `sideForGround`) via linkVisual
`colorEndHex` — a per-vertex gradient in LinkLayer, no new attribute; the Lineage focus and
legend use the same colours (`sideEnds`); Dynamics lens and delete arm win. *Breathing
highlights* (`highlightBreath`): nodeVisual `breathe` → negative `iLook.x` (|x| = border
px) → NodeMaterial breathes the ring off `uDecorTime` (`BREATH_PERIOD` 3.6 s); `_hasBreath`
joins `_decorAnim`, frozen under reduced motion / performance / captures. *Background
picture* (`graph/background/`): per graph scene `layouts.background = { imageId, x, y, w,
stretch, rot, opacity, blend, locked }` (world units) + an `ImageRecord` `source:'backdrop'`
(`src/shared/sceneBackdrop.ts`; channels `images:getBackdrops` / `images:addBackdrop` —
replace swaps the file in place under the same id; carried by duplicate/export/import as
project-file `backdrops`; orphans dropped on `scenes:delete`; counts toward the photo
quota). `BackgroundImageLayer` is a DOM layer between the Surface and the GL canvas whose
CSS matrix3d = `bgPlacement.pictureToScreen` (the coords.js homography — tilt-exact).
`useGraphBackground` owns edits (`style/BackgroundImagePanel.vue`, place mode
`BackgroundPlacer.vue`, drop-a-file `BackgroundDropPrompt.vue`); placement edits are journal
steps (view `'graph-bg'`), choose/replace/remove are data steps; exports draw it as
`scene.underlay`. Dark theme maps multiply → luminosity print, soft-light → dim screen;
labels get a halo while a picture shows (`overlay.labelHalo`). Not in `supabase.ts`.
**Action wheels** (`components/wheel/`; tests `tests/wheelModes.test.js`): graph, Timeline
and Groups each have the hold-W / Tab radial wheel. Pure core `wheelCore.ts` (slot geometry,
`normalizeSlots`/`assignSlot`/`railModes`, `wheelOpenKey`, `WHEEL_TAP_MS`,
`wheelSettingKey`); catalogs `graph/wheelModes.js`, `timelineWheel.ts` (the six rail tools
mirrored with the Edit rail and keys 1–6, + trace, kinship, time drag, select),
`groupsWheel.ts` (add, assign, remove, join:<tag>, new group, place, unplace,
paint:<colour>, edit, delete — modes change clicks only; drags pan). `useActionWheel(opts)`
owns the UI state, key protocol and gating (view active, readOnly, modals, full pages,
`singleKeyAllowed`, typing targets, host `blocked()`), flash/burst, `justClosed()` and
`escape()`; the host owns the mode (`activeId`/`activate`/`exit`) and renders `<WheelLayer>`
(+ `--wheel-hud-bottom`) and `<WheelConfigModal :view>`. Slots per project: `wheelSlots`
(graph), `wheelSlots:<view>` (`store.setWheelSlots(slots, view)` / `wheelSlotsFor`).
Gotcha: Chrome marks a mouse-focused element `:focus-visible` on keydown, so pointer focus
is tracked at window level (`hasPointerFocus`) — don't go back to a `:focus-visible` check.
`persons:create` takes optional `tag_ids` (validated per project, joined in the same undo
step) — the Groups add bubble uses it.
**Calendars** (`src/shared/calendars.ts` + `calendarMath.ts`, the `calendars:*` channels, UI
`components/calendars/`, store `calendarsSlice.js`, tests `tests/calendars.test.js`):
project-scoped `CalendarDef`s (months of any length + intercalary days, a leap rule, ≤ 12
forward/backward eras, a Gregorian `anchor`, format, unit names, optional "today").
`DateValue.calendar` stores the calendar's stable `key` (`cal-<uuid>`, kept across
copy/export/import); every date maps to absolute days and onto the shared Gregorian
fractional-year axis, so layout keeps reading `toOrdinal` unchanged (a custom date sits at its
first day). Custom years are continuous (0 and negatives real); eras only re-label.
`calendarMath` holds a registry (`setCalendars`, fed by the store; `store.calendarsRev`):
an unknown/deleted key shows raw numbers + a warning, never throws. Trait types
`custom_date`/`custom_date_range` pin a calendar via `FieldConfig.calendar`; plain date traits
and chronicle dates get the `CalendarDateInput` chip once calendars exist. Display calendar =
project setting `calendar` (`store.displayCalendar`, `displayDate`/`displayYear`/`displayAge`,
store-free `lib/yearText.ts` for leaf components; Timeline pill `CalendarSwitch`). Timeline
axis ticks + Birth-layout guides come from `store.axisCalendar` (`timeline/timelineAxis.js`,
`graph/guideLines.js` `setGuideCalendar`); a switch cross-fades the ticks, never moves the
layout. `calendars:delete` refuses a calendar in use unless `convertTo` (deep-walk
`convertProjectDates`, one undo step) and resets the display setting in the same step
(history.ts `SETTINGS_OF`). Editor `CalendarEditor.vue` (`store.openCalendars`) with the live
`AlmanacWheel`. Several Directory mediums, Groups, RelationshipsView and the scroll profile
still print raw Gregorian-field years. Not in `supabase.ts`.
**Smart tags & trait reshaping** (`src/shared/smartTags.ts`, `src/shared/traitConvert.ts`; UI
`components/smartTags/`, `personForm/ChangeTypeDialog.vue` / `DefaultValueDialog.vue` /
`useDragList.js`; tests `tests/smartTags.test.js`, `tests/traitConvert.test.js`): a tag with
`rule` (`{match, asOf?, conditions:[{id, fieldId, op, value}]}`; ops per trait kind
`OPS_BY_KIND`; built-ins `@birthDecade`/`@aliveIn`/`@generation`/`@relType`/`@tag`) is
`source: 'derived'`; its members are COMPUTED (`evaluateSmartTags`, lazy `SmartContext`,
cycle-guarded; temporal traits read the CURRENT row only) and never stored in `entity_tags`.
The store merges them in `membershipIndex` (`tagsOf`/`membersOf`/aura rows) — never read
`entityTags` directly for membership. Manual add/remove is refused (`refuseSmartTagEdit`
toast; server `entity_tags:add` throws `SMART_TAG_ERROR`). Rules go through `tags:update`
(sanitized, one undo step), remapped in `copyProjectInto`; a missing trait/option/tag matches
nobody (`conditionIssue`). `rule.asOf` follows the Time slider via `store.smartAsOfYear`
(fed by `smartTags/useSmartTagTime.js` in App.vue; results cached per whole year, contexts
per year from `SmartContext.atYear`). Editor `store.openSmartTagEditor(id, seed)`; chips wear
`SmartTagMark`; `store.tagShimmer` = one-off shimmer (`FactionsRenderer.shimmerZone`).
**Change type**: `TYPE_CONVERSIONS` (narrowed by `slotAccepts`; text↔markdown via
`textToLore`/`loreToText`), dry run = read channel `fields:getTypeChangePlan`, commit =
`fields:changeType` (atomic, one step, converts `default_value`/auras). **Default value**:
`FieldDef.default_value` (`cleanDefault`), pre-filled by `persons:create`/`createMany`
(`defaultsFor`) when the payload lacks it; the form sends an explicit null when cleared.
**Name order**: drag the SlotDock grip (`useDragList`) or ←/→; one `fields:reorderSlot` per
drop, optimistic in the store.
**Sources & confidence** (`src/shared/sources.ts` + the `sources:*` channels; UI
`components/sources/`, store `store/sourcesSlice.js`, tests `tests/sources.test.js`):
project-scoped `Source`s (title, kind `SOURCE_KINDS`, author, date, http(s) url, repository,
note, reliability). `FieldValue` and `Relationship` carry optional `source_ids` (deduped, same
project, ≤ `MAX_CITATIONS`) and `confidence` (0..1; ≥ `CERTAIN_AT` 0.9 stored as null =
certain/unstated), written via `applyCitationPatch` (only keys present) in `upsertValue` and
`relationships:create/update`. UI steps `CONFIDENCE_STEPS` (Certain/Probable/Possible/
Speculative). `sources:delete` uncites everywhere in one undo step; copied/exported/imported
with remapped ids, cascaded on project delete, snapshotted by history.ts. UI: `CiteControl`
(quote chip + popover) beside traits, slot cards and RelationshipsView rows; `CitationChips`
(numbered, hover card, click → `store.openSources({focusId})`); the profile's footnote-style
Sources section; `SourcesLibrary.vue` (App.vue; palette "Sources"). Looks (pure
`sources/certainty.ts`): uncertain graph bonds are DOTTED — bead body, spacing packed as a
NEGATIVE `aDash.x` (no new attribute; ink draws irregular brush dots), they drop the selection
halo underlay; ended stays dashed. **Certainty lens** (Relationships pane / palette;
`graph/useCertaintyLens.js`, `CertaintyLegend.vue`; localStorage `familytree.certaintyLens`)
colours uncertain bonds by step, rings people with uncertain facts, ripples out from the
selection via `setRankReveal`. Timeline: uncertain birth/death feather the lifeline end
(`iLook.x = style + 100·(start + 4·end)`, decoded in LifelineLayer); uncertain marriages/
branches/stems dot. Not in `supabase.ts`; the scroll profile shows no chips.
**Trait timeframes** (`src/shared/timeframes.ts` pure + `timeframeOps.ts` DB ops; UI
`components/timeframes/`; tests `tests/timeframes.test.js`): a `has_timeframe` trait holds
SEVERAL FieldValue rows per person, each with `timeframe {from, to}` (spans on the calendarMath
ordinal axis; no dates = "always"). As of a year (`valueAsOf`/`buildHistory` + binary-search
`entryAt`): the latest-starting covering row wins; no covering row = gap; overlaps flagged
(`findOverlaps`, same-year handover exempt). Snapshot / `fieldValuesOf` / smart tags use the
CURRENT entry (open-ended first, latest start; else latest end — `compareCurrent`,
`currentEntry`/`moreCurrent`), never "last row by array order" and never the scrubbed year.
Writes: `fields:setHistory` (one undo step) or a values-array item carrying `history` /
`entry_id` / `as_of` (`applyTemporalPatch`, so `fields:setValuesBatch` stays atomic); turning
`has_timeframe` off runs `collapseHistory`. `useAsOf()` (singleton; year = the Time slider's
while time travel is on) feeds graph labels (`createAsOfLabeler`, cross-fade
`webgl/labelFade.js` — frames only while fading; a "Labels as of Y" pill on the Time slider),
the Sheet (as-of cells; edits target the entry in force) and Timeline change ticks
(`timeline/traitTicks.ts` pure + `TimelineTraitTicks.js`, `display_in_graph` traits, hover
card). Profile `ProfileTimeframes.vue` (own scrubber, `FlapText` split-flap only while
rolling); form `TraitHistory.vue` + `HistoryBar.vue` (drag-to-retime, Gregorian years only).
Not in `supabase.ts` or Space 3D labels.
**Media attachments** (`src/shared/media.ts` + the `media:*` channels; UI `components/media/`,
store `store/mediaSlice.js`; tests `tests/media.test.js`): a person carries audio/video/PDF
`MediaRecord`s (`db.media`). `media:add/update/delete` are undoable; `media:probe` (peaks /
poster / pages / duration, measured by the renderer once per record, never in a visit) is not.
File bytes never enter the DB: desktop copies them to `<userData>/media/<uuid>.<ext>`
(`main/mediaFiles.js`) served by the privileged `appmedia://` scheme (`stream: true`, Range →
206, ACAO `*` for poster capture; PDFs in Chromium's viewer via `plugins: true`;
`media:openExternal` → `shell.openPath`); web keeps Blobs in their own IndexedDB database
`familytree-media` (`api/backends/mediaStore.ts`; staged as `pending:` tokens until quotas pass;
refcounted object URLs). File removal is deferred + GC'd by history.ts (key prefix `media:`)
and refcounted (duplicate/import share refs). Project files carry metadata only — files stay
on the device, imported records show "File missing"; visits show "not shared". Quotas
`PLAN_LIMITS.maxMedia`/`maxMediaBytes`, 200 MB per file. Profile `MediaSection`/`MediaTile`
(the audio waveform fills with the accent while playing — written per rAF only then);
`MediaViewer` (`store.openMediaViewer`): `AudioStage`, native video, `PdfStage` paper unfold →
iframe; drop files onto the profile (desktop paths via `webUtils.getPathForFile`). Not in
`supabase.ts` or the scroll profile. Desktop external links: `setWindowOpenHandler` +
`will-navigate` guard in `main/index.js` send http(s)/mailto to `shell.openExternal`.
**Lore pages** (`src/shared/lore.ts`; UI `components/lore/`; tests `tests/lore.test.js`): the
`markdown` trait type ("Lore page") holds a SAFE Markdown subset (headings, emphasis, lists,
quotes, code, https links, internal links `[[person|event|era:id|label]]` and by-name
`[[Name]]`), cleaned by `sanitizeLore` in `coerceValue` (≤ `LORE_MAX` 100k); `formatValue` and
the legacy `bio` column get plain text (`loreExcerpt`/`loreToPlain`). Rendered by recursive
components (`LoreRender` → `LoreBlocks`/`LoreInline`/`LoreChip`) — never v-html; `lore.css` is
unscoped (recursive children). The editor (`LoreEditor`, `[[` autocomplete) shows FRIENDLY
links (`toFriendlySource`/`fromFriendlySource` + a per-session id map; ambiguous names keep
the id form). Profile `ProfileLore` (drop cap; ink brush / medieval illuminated initial),
`LoreMiniCard` hover cards, chip → avatar FLIP (`loreFlip.js`), an "In this page" `LoreRail`
(container query ≥ 780 px), backlinks (`buildBacklinks`, `useLore.js`). Renames rewrite link
labels inside `recomputeSnapshots` (`renameLinksInDb`, same undo step; the store re-reads
values via `refreshAfterRename`); `copyProjectInto` remaps ids inside lore text
(`remapProjectLore`); missing targets render struck through.
**Desktop builds:** `.env.production` sets `VITE_API_BACKEND=supabase`, so a plain build's
desktop demo fails ("auth:guest not implemented") — build desktop smoke tests with
`VITE_API_BACKEND=ipc npx electron-vite build --mode development`.
**Anomalies** (special statuses; `src/shared/anomalies.ts` + the `anomalies:*` channels,
UI `components/anomalies/`, tests `tests/anomalies.test.js` + `tests/anomalyTimeline.test.js`):
an `Anomaly` binds 1–12 people under a kind from `ANOMALY_KINDS` (twin_soul, time_traveler
with `jumps` (may run backwards), possession [soul, vessel] + when/until span, reborn
(ordered lives), parallel, revenant + span, immortal) — each with min/max members, roles
by position (`anomalyRole`, last repeats) and which dates it takes. Every write goes
through `applyAnomalyPatch` (members deduped/filtered/cut to max, unused dates cleared);
`anomalies:save` refuses too few members without touching the row. Undoable (history.ts
snapshots them), carried by copy/export/import, cascaded on project delete; deleting a
person drops them and deletes anomalies left too small (`dropMembers`). Not yet in
`supabase.ts`. Store: `anomalies` / `anomaliesOf`, `saveAnomaly` / `deleteAnomaly`,
`openAnomalyEditor(seed)` (`AnomalyEditor.vue` in App.vue), `anomalyFocusId` (lift one),
`anomalyIgnite` (burst on create/kind/member change), per-viewer `anomalyPrefs` (on,
motion full|calm, labels; localStorage `familytree.anomalies`), `gatherAnomaly(id)` →
GraphCanvas glides members into the kind's formation (pure `anomalyFormation.ts`; one
'arrange' step, refused in Spotlight/3D). Graph drawing = Canvas-2D `AnomalyDrawer`
(`anomalyDraw.js`, pure geometry in `anomalyGeometry.ts`) inside `TextGuideOverlay`
(returns busy → `wantsFrame`; no particles above `CROWD`; Birth layout = wormholes
between jump years); hover lifts, click selects members, dblclick edits. Timeline = its
own 2D canvas layer (`timeline/TimelineAnomalies.js`, plan in pure
`anomalyTimeline.ts`). Also: roster badges, profile "Special status"
(`ProfileAnomalies.vue`), Focus pane `AnomaliesSection.vue`, the "Give a special status…"
submenu (`anomalyEntry` in menus.ts) and a palette command. Gotcha found here: a
multi-source `watch` with `deep: 1` spends the depth on the OUTER array, so an in-place
`push` onto `store.persons` goes unseen — store actions REPLACE arrays
(`createPerson` used to push, and singly created people never reached the graph).
**Physical age** (`src/shared/physicalAge.ts` pure; registry `lib/physicalAges.ts`; UI
`components/physicalAge/`; tests `tests/physicalAge.test.js`): body age can run apart from the
calendar. `buildWorldline` cuts calendar time into legs at time-traveller jumps (personal-time
order); optional `Anomaly.aging` (`{spans:[{from,to,rate}], stopAt}`) only on `AGING_KINDS`
(time_traveler/revenant/immortal + the `stasis` kind "Altered aging", role sleeper), sanitized in
`applyAnomalyPatch` (rate 0–10, ≤ 12 spans; immortal stops at 25 by default). Physical age is
continuous in age, discontinuous in calendar time; death ends the LAST leg containing it (none =
"lost in transit"). The store's `worldlines` (altered people only) are published to the registry;
readers call `physicalAgeFor(id, year)` (`undefined` = ordinary → calendar age): peopleLayout
`ageOf`, graph + 3D labels, timelineText, the Timeline `ageTip` card, Census via
`time/physicalCensus.ts` (alive rules stay calendar; toggle `familytree.census.physical`). Layout
positions stay CALENDAR-based. Timeline ticks / frozen brackets / jump breaks:
`timeline/TimelineAgeTicks.js` (TimelineAnomalies' 2D layer). UI: `ProfileAge.vue` (two clocks,
chart, rebirth prev/next + soul age), `AgingEditor.vue` + `AgingChart.vue` (drag-editable SVG)
in AnomalyEditor. Not in `supabase.ts`.
Graph-side insight math (BFS `shortestPath`/`egoDistances`, `derivedSiblings`
from shared vertical-edge parents, `romanceInsights` over directed likes) is
pure in `components/graph/graphInsights.js` (tests:
`tests/graphInsights.test.js`) and drives the graph's connection trace
(shift-click two people → flowing marching-ants chain + hop card), the Focus
pane's Orbit rings, the Relationships pane's Romance section + Social gravity,
redundant-sibling issue flags, and read-only sibling chips (PersonModal /
PersonForm). Siblinghood is derived — explicit `sibling` rows are for
half/step exceptions. `Relationship.ended` is editable (RelationshipsView +
PersonForm), and time travel fades ended bonds to dashed ghosts (`_tEnd`).
The link shader supports per-link dash **flow** (`aFlow` vs `uTime` — the
renderer keeps a live rAF loop only while any link flows) and per-vertex
opacity gradients (`fadeTo`, one-way likes).

**State** (`src/renderer/src/store/index.js`): a single Pinia store `main` is the
source of truth for `persons`, `fieldDefs`/`fieldValues` (+ the
`fieldDefById`/`fieldValuesOf` index Maps), `relationships`, `relTypes` (+ the
`relTypeByKey`/`relTypeRoles` index Maps), `tags`/`entityTags`
(+ the `tagsOf`/`membersOf` index Maps), `scenes`/`sceneTags` (+ per-view
`activeSceneIds`), `projects`, the `programMode` capability flags (`caps`), UI
flags, and `graphSettings`.
Actions do the IPC round-trip and optimistically update reactive arrays only after
`res.success`.

**The Style Studio** (`components/style/`, left-rail Style button /
`store.settingsOpen` + `store.styleLayer`; the Timeline toolbar's style toggle opens
it too) is the one place for looks, split into two LAYERS drawn as a shuffleable
deck: **Whole app** (`AppStyleSheet.vue`: theme + accent, the shared palette —
gender + bond colours every view reads from `graphSettings` — and the profile
style) and **this view** on top (`GraphStyleSheet` / `TimelineStyleSheet` /
`DirectoryStyleSheet` / `MapStyleSheet`; views with nothing of their own show an
"inherits the app" state). Each layer is split into chapters (one at a time); the
scope ribbon says where a chapter is saved, tuned dots + per-chapter reset come
from chapter `keys`. All chapters, their keys and the searchable control index
live in the pure `styleCatalog.ts` (tests: `tests/styleCatalog.test.js`) — a new
style control needs an entry there and a matching `data-skey` on its row so
search can jump to it. Rows use `StSlider`/`StSwitch`/`StColor`/`StSeg` and the
unscoped `studio.css` (`st-` classes). A map's style lives on the MapDoc, so the
studio edits it through `styleBridge.js` (MapView lends its undo + autosave).
Gotcha: a sheet's template must have ONE element root (no top-level comment) or
the out-in chapter transition never finishes.

**The graph engine** is the most complex area — see [docs/graph.md](docs/graph.md).
`GraphCanvas.vue` keeps the d3-force simulation and all interaction logic and hands
drawing to a **Three.js/WebGL renderer** (`components/graph/webgl/`) that draws every
node and link in a handful of instanced draw calls, with an on-demand frame loop
(idles at 0% CPU) and tweened style changes. The hot path deliberately steps
**outside Vue reactivity**: a plain `ctx` object holds the simulation and node data;
nodes are mutated in place (`n.x/y/fx/fy`); `ticked()` just pokes the renderer.
Layout math is kept in **pure functions** under `components/graph/` (`layoutAge.js`,
`familyTreeLayout.ts`, `linkHelpers.js`, `graph3d/layout3D.js`) with no D3/Three or
store dependency. Six layout types (free/organic/birth/generations/spotlight/space);
**Spotlight** (`spotlightLayout.ts`, tests `tests/spotlightLayout.test.js`) puts a
main character (per scene: `layouts.spotlight.config.mainId`) at centre stage with
everyone else on kinship-closeness rings, kin titles from the kinship engine and
ring guides drawn by `TextGuideOverlay._drawSpotlight`. **Line effects** (Style →
Line Effects; `graph/webgl/lineFx.js`: Bloodstream, River, Neon, Helix, Ember,
Aurora, Storm, Starlight, Gilded) are shader branches in the link material keyed by a
per-link `aFx` attribute (effect id, core fraction, padded half-width); `linkVisual`
picks them per `lineFxScope` (lineage / family / all) and they pause under the 水墨
brush look. **Line type vs line style:** "Line type" (Style → Lines) =
`linkRoute`, the PATH. "Line style" = `graphSettings.lineLooks` (pure model
`graph/lineLooks.ts`, tests `tests/lineLooks.test.js`; editor `style/LineLookEditor.vue`, SVG
`style/LinePreview.vue`): how a line is PAINTED in three parts — start cap · body · end cap —
for every relationship (`'*'`) and per relationship-type key (missing parts inherit; `'auto'`
= natural: the type's dashes, an arrow at the end of directed types). `reverse` (Line → Reverse,
inheritable, `false` is a real override) runs a one-way body (`DIRECTIONAL_BODIES`: taper,
fade, brush, arrows) end → start; caps are unaffected. linkVisual resolves
it (`lookFor`/`resolveCap`) into `body`/`startCap`/`endCap`/`capSize`; a type with its own
body skips the global line effect. ALL of it is drawn by the link shader inside one ribbon
(`aCapS`/`aCapE` = id, len, half-width, where the body stops; `aBody` = id, half-width;
`capShape()`/`bodyShape()` mirror `capGeom()` — keep their numeric ids in sync, pinned by
the test), so ends share the line's colour/opacity. A styled end is cut at its node's real
(tweened) rim along the CURVE (`graph/linkEnds.js` `trimEnds`, tests
`tests/linkEnds.test.js`); plain ends still run to the centre. There is no separate arrow
mesh. Gotcha: `half` is a reserved word in GLSL ES 3. The global brush look (ink / Brush line
type) forces the brush body; picked caps are inked over it.
**Perspective tilt**
(Style → Perspective, bottom-bar rotate-3d / **T**, **Q/E** to turn, Alt-drag for angle/turn;
`viewTilt`/`tiltAngle`/`tiltYaw` settings) lays any 2D layout down as a board: the tilt
and turn ride on the camera transform (`tl`/`yw`/`vw`/`vh`) as a yaw + plane homography
in `graph/webgl/coords.js` (pan/zoom under it solved exactly by `translateToPin`; standing
nodes painted back-to-front via `depthOrder`, covered names dimmed by `occlusion.js`), so every
`worldToScreen`/`screenToWorld` (overlay, picking, drag) follows it and
`tiltProjection()` puts the same mapping in the GPU projection; nodes are screen-space
billboards (NodeMaterial adds the corner offset in clip space), the atmosphere draws in a
separate flat pass, and `GroundGrid.js` fades in a floor (tests: `tests/graphTilt.test.js`).
Node shapes/anchors live in `graph/webgl/nodeShapes.js`; the standing shapes `gravestone`,
`plate` and `flatplate` stand ON their point (so in Birth they rest on their birth-year line; they must
share one `lift`; the plates carry `labelAbove`, so their names sit above the crown) — the
`graveyard` theme preset uses the gravestone. **Constellation skin** (`nodeShape: 'star'`,
id 11, preset `constellation`; pure math in `graph/constellation.ts`, tests
`tests/constellation.test.js`): brightness = log2 of the descendant count (kinship index
`children`, full at 64) drives core/glow/spikes (`starNode` in `NodeMaterial.js`) and a
radius multiplier (`starSizeMul`); the departed twinkle off `uDecorTime` (`starTwinkle`
setting; frozen under reduced motion, performance mode and captures). Star values ride in
`iState.x` (`packStarState`: selected + 2·(twinkle + 2·level)) — NO new attribute; keep
it that way. Light grounds (`uStarLight`) print an ink star atlas; ink keeps roundels.
Lines use the `starline` line effect (id 10, also in `AURA_LINES`), the sky is the
`nightsky` background mode (dark grounds only), labels switch to a thin italic serif.
Standing-shape checks in the shader go through `standingShape()` (8–10), not `>= 8`. The
Export dialog offers a star-chart poster (`export/starChartPoster.ts`: planisphere /
atlas plate) while the graph wears star nodes. One graph
**Scene** spans them all — `scene.layouts[type]` holds each type's own
`{positions,config}` and `scene.type` names the active one, so switching type
stays in the same scene and reveals that type's arrangement (flat
`positions`/`config` mirror the active type for legacy readers). Each type
animates in with its own signature motion (`useGraphAnimation` stagger opts). The `space` type is **experimental**: the graph in 3D
(`Graph3DView.vue` + `components/graph/graph3d/`, d3-force-3d + OrbitControls),
gated behind Advanced mode plus the topbar **🧪 Labs** toggle (`caps.space3d`);
with the gate off it degrades to Free over the same positions. Holding **Tab** opens a radial
**action wheel** of edit modes (delete, add, link-as-type, tag, paint, pin…) —
catalog in `components/graph/wheelModes.js`, slots configurable per project via
`WheelConfigModal.vue` (persisted as the `wheelSlots` setting). Arrangements
autosave through `scenes:save`; a manual checkpoint (`checkpoint:save`/`revert`,
Ctrl+S / Project ▾ menu) plus `hasUnsavedChanges` drive the close-confirmation
prompt (wired from main via `window.__hasUnsavedChanges` / `window.__saveCheckpoint`
/ `window.__discardChanges`).

**Views:** the workspace shows one of six views (`store.activeView`), all built to
stay smooth with thousands of people:
- graph (`GraphCanvas`) — WebGL, see above; stays mounted (hidden) when another view
  is active so its simulation/layout survive view switches.
- timeline (`TimelineView`) — WebGL. Pure layout in
  `components/timeline/timelineLayout.js` (world units, recomputed on data changes
  only); drawing in `components/timeline/TimelineRenderer.js` — instanced lifelines,
  pulsing dots, marriage ropes and avatar pins, with a bg canvas for the year
  grid and an fg canvas for viewport-culled labels/badges/gutter. Hit tests are
  analytic; style changes tween. **Family lines** (`timeline/timelineLinks.ts`, pure;
  tests `tests/timelineLinks.test.js`): `buildFamilies` groups each child's parents
  into families (vertical-role links; married pairs, co-parents, singles; adoptive
  kept separate) → one **stem** per couple hanging from their rope's low point (a
  dashed bar if unmarried) and one **branch** per child that leaves the stem higher
  the further it reaches; a branch is cut into pieces where it passes under a living
  lifeline (**bridges**, `bridgePieces`), and `renderer.linkAt` drives the hover card
  (lights the family, explains the line; click selects). `computeLaneOrder` refines
  the tree order with `optimizeLaneOrder` — adjacent swaps that only count crossings
  over lives alive at that time (a couple's stem is in the way until their last
  child). Three **modes** per timeline scene (`scene.config.mode`, bottom-bar
  Lanes/Sprout/Rivers like the graph's layout types): Lanes, **Sprout** —
  `packSproutLanes` reuses lanes once their occupant is gone and each child's lifeline
  peels out of its parents' stem (`_linkGeometry` → `_avDy`: its pin sits below the
  birth) — and **Household rivers** (pure layout `timeline/householdRivers.ts`, tests
  `tests/householdRivers.test.js`): channels are households; a couple shares one and
  their children are born inside it, so containment replaces stems/branches
  (`layout.families`/`branches` empty, data in `layout.rivers`). Lives cross only on
  marriage, a divorce with an `ended` year, leaving home at `timeline_leaveHomeAge`
  (default 25), or following their last parent at home. Greedy nearest-anchor
  placement that reuses x-space; `p.path` (flat `[year, x, …]`) per person, `edges`
  per household. Renderer glue in `timeline/TimelineRivers.js` (one `LifelineLayer`
  capsule per segment, so every look/shadow/halo applies; `RiverLayer.js` bands;
  segment-based `personAt`; `linkAt` → `{ kind: 'household' }`; ropes via
  `_ropeLanes(m)`). Sprout and Rivers positions are computed, so lane drag/nudge is
  off there (Time drag still works). **Coordinate pipeline** (`timeline/timeWarp.ts`,
  `timelineTilt.ts`, `tiltCanvas.ts`; tests `tests/timeWarp.test.js`,
  `tests/timelineTilt.test.js`): year → `axisOf` (the **time warp** — a monotone,
  invertible piecewise-linear fisheye from a Gaussian-smoothed birth density, stretch
  clamped 0.25–4×, span preserved, blended by the tweened `setWarp(k)`) → flat stage px
  (`sy`) → screen (`project` / `toFlat`: the graph's coords.js tilt + yaw homography;
  `tiltProjection` drives the GL camera). Layout stays in real years — ALWAYS use
  `sy` / `yearAt`, never `(year - minYear) * px`. Pointer input arrives via
  `stagePoint` (flat `x,y` + screen `sx,sy`); hit tests work in flat px, DOM popups in
  screen px. Tilted, the 2D canvases are `TiltCanvas` proxies (board drawing projected;
  labels/pills upright via `billboard()`, hit rects via `frameRectToFlat`); family
  ropes/stems/branches rise off the board (`arcHeight` grows with reach) by CPU lift
  (`liftPoint`) — no shader changes. Settings `timeline_timeWarp`/`warpStrength`/
  `viewTilt`/`tiltAngle`/`tiltYaw`/`arcLift` (Style Studio Timeline chapters Time and
  Camera), bottom-bar toggles, T / Q / E / Alt-drag. Remaining ideas:
  `docs/WILD_IDEAS.md` §I. Lifelines are a `LifelineLayer` (looks: classic/
  tube/glass/glow + every graph line effect, a drop-shadow pass, selection halo),
  styled by `store.timelineSettings` (`timeline_*` settings keys; edited in the
  Style Studio's Timeline layer, `style/TimelineStyleSheet.vue`: looks, canvas
  options, atmosphere via the graph's `AmbientLayer`, one-click looks). Editing mirrors the graph: click = select (the
  shared `GraphActionPane`, graph-only verbs hidden), dblclick = profile, ctrl-click
  = trace (`kinship/TraceCard.vue`), 🧬 = KinshipPane + lens pills (`kinPills.js`).
  Edit tools (Edit rail / keys 1–6: add, child, link, event span, retime, delete) —
  pure helpers + catalog in `timeline/timelineEdit.js` (tests:
  `tests/timelineEdit.test.js`); ghosts, bursts and the traced chain draw on the
  canvas-2D `TimelineFx.js` layer. Retime writes through the birth/death **slot**
  traits (`retimeSlotValue`), never the snapshot columns. Dragging a life (or the
  selection) sideways moves its lane (`moveLanes`; renderer `setLaneOverride` pins
  carried lanes to the cursor); Shift+←/→ nudges. The lane order is per timeline
  scene (`scene.config.laneOrder`, also written by refresh + canvas-created
  people) and each move is a journal arrangement step (`{ view: 'timeline' }`
  mementos — the store keys restore handlers by view via `registerLayoutHistory(fn,
  view)`). The header's **Time drag** toggle (`store.timeDrag`, shared with the
  graph) turns a mostly-vertical drag on a life/selection into a retime: birth +
  death shift together via `shiftLivesUpdates` → ONE `fields:setValuesBatch`
  (one undo step). On the graph it applies in the Birth layout (turning it on
  switches there): vertical-only, year-snapped, and `realignAgeAxis()` re-seats
  Birth nodes whenever a birth year changes (so undo moves them back). The graph's
  **Retime** edit mode (wheel kind `retime`, auto-added to the Edit rail in Birth)
  is the same drag with `{ birthOnly: true }`: only the birth moves, clamped at the
  death.
- groups (`FactionsView`) — WebGL. Drag-and-drop clustering of people by their
  tags (a Group = a tag placed in a groups scene via `scene_tags`; membership is
  the shared `entity_tags` join), with switchable per-view scenes; pure math in
  `components/factions/factionLayout.js`, drawing
  in `components/factions/webgl/FactionsRenderer.js` (zone discs, dash-flow tethers,
  membership arcs, person nodes; overlay canvas for header pills/labels/ghost). The
  d3-force simulation stays in the view and pokes the renderer per tick. Two zone
  styles (`store.groupsSettings.zoneStyle`, `groups_*` settings keys; toolbar
  Rings/Venn switch + the Style Studio's Groups layer, `style/GroupsStyleSheet.vue`):
  **rings** (discs + tethers) and **venn** — each group is an elastic membrane that
  stretches to wrap its outside members, so groups sharing people overlap around
  them. Pure math in `factions/vennLayout.ts` (polar outlines `membraneShape`,
  `vennTargets` that keep people out of foreign discs, `arrangeVenn` = the Arrange
  button in Venn; tests `tests/vennLayout.test.js`); drawn by
  `factions/webgl/MembraneLayer.js` (outlines in a float texture → true SDF per
  fragment; overlaps shaded as lit lenses, each pair painted once). The renderer
  tweens a `_morph` 0↔1 and hands over to ZoneLayer at 0; tethers fade with it.
- directory (`PeopleView`) and relationships (`RelationshipsView`) — DOM, but
  **virtualized**: only cards/rows near the viewport exist in the DOM. The right
  dock's Directory roster is virtualized the same way. The Directory's viewing
  modes (`store.viewMode`, `ViewModeSwitch.vue`) are the card modes (grid +
  `CardStage` wheel/flow/fan/deck), the Hive/Reel mediums, and six **showcase**
  mediums behind the ✦ gallery — Roster, Codex, Evidence Board, Elements, Ranks,
  Bubbles (`people/<Name>View.vue`, each with pure math in `people/<name>Layout.js`
  / `ranksMetrics.js` + a test). Every medium takes the same props (`persons`
  filtered+sorted by the toolbar, `statsOf`, `refYear`) and windows/culls itself.
  The **Sheet** mode (`people/SheetView.vue` + `SheetPicker.vue`, pure model in
  `people/sheetModel.ts`, tests: `tests/sheetModel.test.js`) is an editable
  spreadsheet: every FieldDef is a column (name-slot traits frozen left) plus
  derived Age/Ties/Groups; row-virtualized, typed in-cell editors, TSV copy/paste
  (rows past the end become new people), fill down, column sort/resize/hide/add
  (layout persisted as the `sheetPrefs` setting). All its writes go through ONE
  serial queue with token-keyed optimistic cells, and multi-cell ops use the
  atomic batch channels (`fields:setValuesBatch`, `persons:createMany`/
  `deleteMany`) so each is one undo step. Row order is frozen during edits
  ("Re-sort" pill when it drifts). Its hidden key-sink textarea carries
  `data-grid-keys` so App.vue's undo/redo hotkeys stay live there.

- map (`MapView.vue` + `components/map/`) — Canvas-2D map maker. A project owns
  several `MapDoc`s (`db.maps`, `maps:*` channels, sanitized by `src/shared/maps.ts`):
  flat-array `features` (terrain areas, realms — optionally linked to a tag —
  roads/rivers/rails/walls/borders/sea routes, places, labels, and animated events:
  arrows/zones/incidents, each with an optional `from`/`to` year window) and
  `tokens` (a person + journey `keys` [{t,x,y}]; dragging a token at year Y
  records a stop). The view edits a non-reactive working copy (`draft` +
  a `version` counter — template reads go through the `meta` computed), autosaves
  via `store.saveMap`, and owns its own undo stack (Ctrl+Z/X while the view is up;
  maps aren't in `history.ts`). Pure math in `map/mapMath.ts` (camera, geometry,
  hit-testing, time interpolation), the seeded world generator in `map/mapGen.ts`,
  styles as data in `map/mapStyles.ts` (parchment/fantasy/ink/hightech/atlas),
  drawing in `map/MapRenderer.ts` (cached static layer + live layer for people,
  events and ambient motion) and `map/mapGlyphs.ts`. Editing aids: the selected
  line/area shows vertex + midpoint handles (drag a midpoint = insert, Alt-click /
  dblclick a vertex = remove; `insertVertex`/`removeVertex`/`hitMidpoint`), drawing
  and vertex drags magnet-snap to places and corners (`snapPoint`; Alt or the Layers
  switch turns it off), a ruler tool (U), right-click `MapContextMenu.vue`, feature
  copy/paste across maps (clipboard in a plain `<script>` block), `MapFind.vue`
  (Ctrl+F, `matchScore`), per-viewer layer visibility (`MAP_LAYERS` in
  `mapKinds.ts`, localStorage `familytree.map.layers`; renderer `hiddenKinds`),
  `MapShortcuts.vue` (?), PNG export of the whole sheet or the current view. Each
  style names its distance `unit` (`MAP_UNITS`; labels via `map.units.*`). The frame
  loop skips draws whose signature hasn't changed (idle = 0 draws, ambient-only
  ~30 fps) and the renderer freezes all time-driven motion under reduced motion.
  **Chronicle on the map:** story events whose place names a map place/realm
  (`matchPlace` in mapMath.ts — exact, then longest contained name, accent-folded) are
  time-bar ticks and skip-button stops that flare + toast at the place during playback; eras
  draw as stripes under the rail with a current-era chip. Close ticks merge
  (`mergeMarkers`).
  Tests: `tests/mapMath.test.js` + the Maps block in `tests/db.test.js`.
- character (`character/CharacterView.vue`, Advanced + 🧪 Labs) — Canvas-2D character
  creator. Looks are renderer-agnostic `CharacterDoc`s (part ids + palette + morphs);
  art styles are data-only `StylePack`s in `character/styles/` (anime/realistic/simple/
  cartoon) that must honor the shared slot/part-id contract in `styleTypes.ts` (enforced by
  `tests/characterStyles.test.js`). Pure logic: `characterModel.ts` (layer resolution,
  expressions, age morph) and `characterGenes.ts` (inheritance, DNA codes); drawing in
  `character/render/`. See `docs/CHARACTER_VIEW_PROPOSAL.md`.
  **🧊 3D style** (`style_id` `'human3d'`, `character/human3d/`): a game-style 3D creator.
  The look lives in `CharacterDoc.model3d` (`src/shared/character3d.ts`:
  `Human3DState`, sanitized by `sanitizeModel3D` in `characters:save`). The human is
  MakeHuman's CC0 hm08 mesh + morph targets + skeleton compiled into
  `human3d/assets/human3d.bin` by `scripts/human3d/build.py` (+ `masks.py` region masks;
  lazy-loaded, gzip). Engine: `HumanBody` (CPU morphs → Catmull–Clark stencil
  `subdivision.ts` → skinning; blink = relative GPU morphs), `skinMaterial`/`humanEyes`/
  `fabricMaterial`/`mouthMaterial` (onBeforeCompile-extended physical materials),
  `hairSystem` + `hairGroom`/`hairStyles` (strands grown per style against head/torso
  radial hulls, drawn as INSTANCED ribbons/cards from a float point texture — never expand
  ribbons on the CPU, it exhausts GPU memory), `wardrobe` (garments), `poses` (`twist` =
  extrinsic, `roll` = intrinsic; left-arm z− lowers; spread an arm drop over clavicle →
  shoulder01 → upperarm or skinning crushes the deltoid into shrugged shoulders; the rest
  upper arm is ~40° off vertical — a relaxed arm keeps ~8° out (a window at the waist), a
  soft elbow, palms to the thighs, or it tucks into the trunk; the rest pose straddles ~6°,
  Relaxed adducts the legs), `HumanStage` (lights, GTAO — strands
  live on layer 1 so the AO normal pass skips them — PBR NEUTRAL tone mapping (ACES crushed
  a 0.02 black to 0.006 — dark cloth lost its folds — and made light skin pasty; filmic
  contrast + shadow desaturation now live per preset in `GradeShader`), bloom + the
  `GradeShader` pass, camera focus, sculpt picking, snapshots; the key light's shadow
  frustum is FITTED to the view each frame — ~0.3 mm texels on a face close-up — and the
  GTAO radius + shadow normal-bias scale with framing), `studio.ts` (light presets as
  data: each also drives a cached softbox PMREM environment so catchlights match the
  lights, the cyc backdrop + seamless floor, dust motes, podium, grade; Studio/Atelier/
  Cinematic are the game-creator looks; `studio` = neutral storm-grey, near-white key
  30°/30°, key:fill ≈ 2.7:1, rims at ±140°; `beauty` = high-key clamshell (key az −20 el 40,
  reflector 0.45 at el −32) + a ring torus in the environment for the catchlight; optional
  preset fields `ring`, `bloomThreshold` (0.9), `grade.shadowSat`, `grade.fringe` (0.0025 —
  bright backdrops want ~0 or black hair grows a blue edge); tests
  `tests/human3dLook.test.js`. Gotchas: a bright backdrop must stay above
  `bloomThreshold` or the frame fogs; keep keys near-white (b/r > 0.85) or white shirts go
  peach).
  **Brows** (brow section of hairStyles.ts, `skinMaterial` `browPaintAt`): roots and the
  underlay come from `aRef` reference positions (`browCoords`, same formula as masks.py) —
  never the baked `browU`/`browV` masks (band-premultiplied: subdivided edges hold junk u/v);
  the underlay is painted PER FRAGMENT from `browPaintUniforms` — keep it in sync with
  `browShape`/`browPaint`. Gender-aware (`male`: lower, flatter, fuller); natural = soft
  ~3 mm arch, tail on the alar-base → outer-canthus line; the head fades in.
  **Jaw & chin** (`jawTargets.ts`, tests `tests/human3dJaw.test.js`): the asset has only 8
  chin/jaw targets, so synthetic sparse `x-…` targets (jaw-angle width/position, V-line,
  jowls, jawline definition, lower-face length, chin square) are built at parse time from
  analytic fields over the reference mesh (teeth/tongue/eyes rigid; lower-face length moves
  them as a block). Kept OUT of the randomizer (`RANDOM_SKIP`) so seeds don't change.
  `chin-bones` actually lowers the gonial angle ("Jaw angle height"). Also synthetic: chin
  pad, lip–chin crease (`x-sulcus`), chin front round ↔ flat, chin point, chin tilt,
  lower-face size (`x-facesize`, teeth move with the mouth), cheek hollows and aegyo-sal
  (gated by depth so the lid margin stays), all in `RANDOM_SKIP`, with handles
  `chinCrease`/`chinTip`/`jawline`/`cheekHollow`. MakeHuman's `chin-height` alone drops the
  whole lower jaw (2 cm/unit) — the old default was a long ball-chin under a short upper
  lip, a 5–6 mm crease and the chin 7.5 mm behind the lower lip; ANATOMY now spreads
  lower-face length between chin height and lower-face size, projects the chin and fills
  the crease, pinned by the "natural chin" test (`mentolabialDepth`/`Angle`,
  `chinProjection`, `lowerFaceRatio`, `cervicomental` in anthropometry.ts). Gotcha:
  shortening the lower face raises the chin landmark, so neck girth measures thinner.
  **Resting mouth:** MakeHuman's rest mouth is PURSED — a narrow mouth whose lips bunch
  forward ahead of deep corners. It's shape, not position (the defaults already sit behind
  the E-line): ANATOMY widens + flattens it, drops lower-lip eversion and relaxes the
  corners with raw (positive-only) expression targets (`mouth-retraction` /
  `mouth-compression` / a hint of `mouth-corner-puller`). Narrowing the mouth or adding
  lower-lip volume brings the pout back. `smile` = corner puller + retraction +
  compression + eye slits (the corner puller alone gave a pursed smirk). Gotcha:
  `head-oval` / `head-round` widen the face ~12 mm per 0.5 — not a way to make a face oval.
  **Beauty presets** (`Preset3D.beauty`: `idol-f`, `idol-m`, `actress`; East Asian
  K-pop / C-drama looks on the idol body style, glass skin, beauty light) deliberately sit
  outside real norms: the "beauty presets" test exempts the named `BEAUTY_EXEMPT` measures
  (±5 SD) and keeps mesh sanity (landmarks, profile order, stature, open lids, a face
  quad-flip budget) instead of the ±2 SD preset test. Presets are LAYERED onto the current
  look (old ones set only a few fields; beauty ones set the whole face).
  **Proportions** (`anthropometry.ts`, pure; `tests/faceProportions.test.js`): ~40 Farkas
  landmarks resolved on the morphed cage by reference position (they survive asset
  rebuilds), `measureShape` (mm / ratios incl. eye aperture MRD1/2), sourced `NORMS` blended
  by sex + ancestry, `judge` → z-scores. They calibrate catalog.ts: `ANATOMY_SHAPE` (ALWAYS
  on, under every slider — fixes MakeHuman's short eye fissures, low male lids, pillow lips,
  bulbous nose, narrow male shoulders, small female feet, high elbows, and MakeHuman's
  underweight "average" build: thin neck/forearms/wrists, −1.3 SD girths, short female
  legs — judged by `measureBuild`'s tape girths + crotch height against ANSUR II ratios,
  `build` norms only near average weight/muscle) + `ANATOMY_ADULT_LENGTHS` (thigh / shin /
  neck, × 1 − child share — children keep MakeHuman's child proportions) + `ANCESTRY_SHAPE`,
  then `body.ideal`'s `IDEAL_SHAPE` beauty pass, then the user's sliders. The body block at
  the end of `ANATOMY_SHAPE` was FITTED by least squares (2026-11-14) so the average adult
  lands ON the ANSUR II means (≤ 35 y) — the old "slim −0.5…−1 SD" build read as a skinny
  teenager. `measureBuild` also takes chest girth/depth at the bust point (`thel` landmark),
  waist depth/breadth at the omphalion (a 2 cm band — one thin slice falls between flank
  loops), buttock depth, ankle girth, neck length (vertex → jugular notch, `sst`) and
  shoulder slope; chest BREADTH is reported, not judged (the A-pose's axillary folds inflate
  it). Gotcha: lengthening a neck thins its narrowest section (neckG) — re-check both. The
  body styles' thigh/shin/neck/hand entries are offsets that keep each style's silhouette
  over the fitted anatomy (hence negative neck values). `maturityAge` makes
  the body adult by 17 (women) – 19 (men) (MakeHuman blends child→adult linearly to 25),
  `plausibleHeight` maps the Height slider onto ≈ ±3 SD of real stature, the head gives back
  ⅔ of its height scaling, `childHeightBoost` puts children on the CDC curve; the
  randomizer's per-slider spread (`RANDOM_SPREAD`) comes from a measured slider Jacobian.
  The tests keep defaults within ±1.75 SD (the core body measures within 0.9 SD) and every
  preset within 2 SD — re-run them after touching any shape table.
  **Content mode** (censored / uncensored; Studio → Content, `Character3DEditor.vue`): a
  PER-VIEWER display setting (localStorage `ft.character3d.uncensored`, default censored),
  never stored in the look. The underwear (briefs + bra, `UNDERWEAR_SLOTS`) is always BUILT,
  so garments above drape identically; uncensored only hides those meshes
  (`Wardrobe.setUnderwearVisible` via `HumanStage.setCensored`), and only on adults —
  `underwearShown(censored, age)` in wardrobe.ts keeps anyone under `MIN_UNCENSORED_AGE`
  (18) covered whatever the setting. Stored images always pass `snapshot({ censor: true })`
  (thumbnails, Set as portrait); only the local Save-a-photo download follows the view. The
  base mesh has no genital geometry. Tests: `describe('content mode')` in human3dWardrobe.
  **Body styles** (`body.style` / `body.stylize`, `BODY_STYLES` in catalog.ts; tests
  `describe('body styles')` in faceProportions): realistic (no pass — the ANSUR-calibrated
  body above) / natural (DEFAULT — ~8 heads, crotch ≈ 0.49 H, game/3D-animated
  proportions) / heroic / idol / stylized. Each style = sex-blended `frame` + `soft` slider
  passes + a `head` scale, a share of MakeHuman's idealproportions target (`ideal`) and a
  Muscle offset, scaled by `bodyStyleAmounts` (none at 11, halved by 90; the girth part
  steps aside for heavy / very muscular builds); `stylize` 0.5 = full style, 1 = 1.5×. The
  style's head scale shrinks every face millimetre, so realism tests judge
  `style: 'realistic'` (`look()` does). Girth/H drops when legs lengthen — compare absolute
  girths across styles; the styled waist is measured by `waistMinG/H` (ANSUR's fixed 0.60 H
  misses it). Relaxed pose: clavicle −4.5° + 4° retraction and `UPRIGHT` spine/neck/head
  ops (head over the shoulders in profile).
  **Skin & eyes** (`skinMaps.ts`, pure; `tests/human3dSkin.test.js`): a curvature × N·L SSS
  lookup integrated from the six-Gaussian skin diffusion profile (per light, red/green/blue
  with progressively more pore normal), skin F0 0.028 with a zone-driven "oil" lobe (T-zone,
  lips), a generated tiling pore/furrow/cavity map sampled triplanar in `aRef` space,
  `tameSkinTone`, `SKIN_TONES` along measured skin colour. Albedo = tone × (CC0 MakeHuman
  photo ÷ its mean), young/old × f/m in `assets/skin/` (old pair lazy-loaded). The photos
  are REBUILT by `scripts/human3d/skin_textures.py` from the CC0 pack (UV region masks
  rasterised from human3d.bin; baked light + the beard shadow removed by frequency
  separation, beard-zone detail transplanted from young_asian_female; lips/eyes/nostrils/
  shaved scalp keep their own colour) — copy its printed means into `SKIN_PHOTOS.mean`.
  The shader splits the photo by mip level into fine detail / blotches / base, which the
  `smooth` / `evenness` sliders act on; colour zones (flush, nose/ear `redness`, tan,
  weathering) are painted in reference space, never in the photos. **Skin types**
  (`SKIN_TYPES` / `skinTypeBundle` in skinMaps.ts: natural, porcelain = "Glass skin",
  matte, dewy, sunkissed, freckled, rugged): a type card writes its bundle into the
  sliders (`smooth`, `evenness`, `undertone` 0 cool pink … 1 warm golden, `glow` =
  highlighter, `poreSize`, `redness`); only `tan`/`weather` are hidden type-driven looks.
  Gotchas: hair-card shadows must not discard per pixel at random — the 17-tap filter on a
  ~0.3 mm close-up texel turns it into speckle (they cast wisp-sized streaks); keep the red
  shadow-edge tint gentle (`pow(sh, 0.84/0.97/1)`) — the shadow edge is mm wide, real
  skin's red fringe 1–2 mm. Eyes refract
  the view ray through the cornea onto the iris; the iris angle is derived per shape
  (`irisAngleFor`: a real 11.8 mm iris on whatever eyeball the morphs make — a fixed angle
  gave a 14.6 mm "doll" iris); lid occlusion, tear line and caruncle follow `fitLidCurves`
  (eyelid opening fitted per shape); far away (`fwidth`) the sclera shades down so small
  eyes don't read startled. `mouthMaterial` darkens teeth/tongue toward the throat.
  **Gaze** (`lookAtCamera`, HumanStage): the head aims from BETWEEN THE EYES — aimed from
  the head joint (~1 dm lower) an eye-level camera read as "above", the head tipped back
  and the eyes counter-rolled 6–10° down under a fixed lid: the startled stare. The upper
  lid follows a downward gaze through the blink morph (`lidFollow`, ≤ 0.3, fed as
  `blink + lid·(1 − blink)`, so lashes/liner ride along and a blink still closes fully).
  `CHILD_LIDS` × `childShare(age)` lowers children's lids (MakeHuman's child blend bares
  the iris top). Gotcha: judge eye openness in renders WITH gaze on — measured MRD1 is the
  straight-ahead value, and any downward eye pitch bares sclera unless the lid follows.
  **Hair** (`tests/human3dHair.test.js`): scalp hair is HAIR CARDS, the game way — the
  groomer grows ~a tenth as many guides (`CARD_COUNT`/`CARD_WIDEN` in hairSystem; short
  cuts narrower + denser), each drawn as a centimetre-wide card (kind 4) lying on the hair
  mass (`cardSide`), textured from one generated atlas (`hairCardAtlas.ts`: dense locks of
  side-by-side WISPS (5–15 hairs sharing brightness + id, so the streaks survive mip
  filtering; each a little round bundle — darker flanks, the streak contrast real hair
  shows at arm's length) with feathered edges and ragged pointed ends; hairs composited front to back,
  each lit by the coverage in front of it AROUND it (coarse grid — baked self-shadow);
  R baked shade, G wisp/hair id, B depth in the lock, A coverage; achromatic, tinted by the
  state). The shader sharpens it for alpha-to-coverage when magnified and uses its mip
  coverage when minified (texels/pixel measured across AND along — short cards squeeze
  the lock); volume-lit cards keep the mip-filtered wisp id/shade (collapsing them to a
  per-card value turned locks into flat blocks); card ends
  feather per hair; short cuts read the dense upper 55% of a lock (`uCardV`).
  **Volume lighting** (`hairVolume.ts`, tests `tests/human3dHairVolume.test.js`): scalp
  hair shades as ONE mass, not card by card (per-card brightness/highlight/occlusion and
  card-by-card shadow-map self-shadowing made neighbouring locks land at wildly different
  values — "brush strokes"). After the groom, the strands are splatted into a density grid
  (1 cm cells; head/neck/torso hulls as solid via `solidOf`), blurred, and per point the
  batch gets a mass normal (−∇density, never orthogonalised to the flow — an afro's strands
  run ALONG it) and an averaged FLOW tangent (oriented like the strand); textures
  `uFrame`/`uFlow` share the uPoints layout and the grid is a half-float 3D texture `uVol`
  the vertex shader marches toward key, fill and BOTH rims (`volTransmit` → `vVis` vec4,
  rest space via `restLights`; marches start `MARCH_START` out — the deep-opacity bias;
  opacity 0.22 for forward scattering). AO is NOT from that blurred density (it measured how
  thick the mass is around a point: every outer card got its own grey — the "patchy"
  patchwork): `cardOccupancy` splats each card at its real width onto a fine UNBLURRED
  0.5 cm grid, and AO = the cards actually lying above a point (rays along the normal from
  past its own card, `AO_START`) × the body facing it (`BODY_STEPS` — the inner face of a
  curtain by the cheek / neck goes dark). It is taken at BOTH long edges of the card
  (`uFrame.w` = −side, `uFlow.w` = +side, side = own tangent × normal = the shader's
  `cardSide`; strandSetup interpolates by `aK.y`): one centre value smeared over a 2 cm card
  turned its uncovered half into a dark blot wherever a lock above ended. `volumeLit` =
  wrapped diffuse on the mass normal + Marschner lobes on mix(own tangent, flow, `uFlowK` —
  less for curls) with per-WISP shifts, strongly occluded (deep hair dark and, for light
  hair, more saturated — gentle `pow(col/lum, 0.3)` tints, or auburn goes scarlet), plus the
  scene's PMREM ENVIRONMENT like skin and cloth (`HairSystem.setEnvironment`, which sets the
  CubeUV defines itself; diffuse around the mass normal + a sheen sampled along the hair's
  reflection cone toward the outside of the mass — the cone follows the FLOW, or each card
  mirrors a different patch of the room). Sheen (`gSpec`) is kept to where real hair shines:
  faded over the first cm from the root, on cards running across the local flow, on curls
  (spread per-wisp shifts too — else a cream block per curl), on hairs deep in a lock (the
  atlas's baked shade) and on dark hair — a broad white sheen over near-black hair reads as a
  grey film, not glossy black. The shadow map is looked up 2 cm toward the light
  (body/head shadows only). Brows/lashes/beard keep the legacy `strandLight` path
  (`uHasVol` 0). Falling styles' scalp cards are SUBDIVIDED (`CARD_SUBDIV` rows per point
  interval; `aK.x` fractional; strandSetup runs a Catmull-Rom spline and calls `hairBones`
  for both neighbouring points, lerped) — no polygon corners on the crown silhouette. MSAA
  is 8× on 'high' while the buffer is ≤ 2.4 MP (alpha-to-coverage steps = sample count),
  else 4×. Gotcha: MSAA extrapolates varyings at edge
  samples — clamp before `pow`/`sqrt` (a vis dipping below 0 gave NaN pixels that the
  sanitize pass prints black). Cards keep
  guide frizz low (it twists a card into a worm). Beard ribbons stay CLUMPS of procedural
  hairs; brows, lashes, stubble and the hairline's baby hairs stay single hairs. Long
  styles DRAPE: below the shoulders `fallingStrand`'s `constrain` (grow's hook, collisions
  re-applied after) keeps locks inside the shoulder line, face-side locks in front of the
  shoulder and the rest behind (never a cape over the shoulder tips — the arms also lower
  after the hair is grown). Under light hair the scalp wash takes half the hair colour, or
  partings open into skin stripes between cards. Barber zones (`topZone`/`taperZone`) shape
  short cuts; falling styles hug the scalp on top/front only. Hair collides with the WORN
  garment shells (`garment-*` meshes; Wardrobe is applied before
  hair, and a top change regrows scalp hair); strands are re-projected out of the hull after
  resample + curl (`toBatch` `clear`), or they clip into the scalp. The brow underlay is
  painted in the brow's real shape into `aMaskB.w` (`paintBrows`); `masks.py` places the
  hairline (temples beside the brow tail) and brows from anatomical landmarks —
  `build.py --remask` rebuilds only the masks from the existing bin (vertex order is fixed:
  never reorder it). Gotcha: the neck collider is a flat-ended cylinder; a rounded cap
  flung stubble 3–5 cm off the jaw ("werewolf beard"). Its radius is sampled just BELOW the
  jaw (`chinY − 0.12`): sampled mid-way up to the head joint it took in the jaw and
  trapezius (~2× the neck) and shoved combed-up nape strands 2.5 cm out — the cards flipped
  into a basket-weave band at the nape of every up-do. Long hair below the shoulders is
  pulled onto the torso hull (`grow`'s `torsoHug`): strand by strand, gravity alone hangs
  the crown's hair as a slab standing off the shoulder blades.
  **Gathered styles** (ponytails, twin tails, braid, buns and the ancient Chinese up-dos
  `topknot` 束发冠, `half-up` 半披发, `twin-buns` 双丫髻, `hanging-loops` 垂鬟分肖髻,
  `tang-high-bun` 高髻, `side-bun` 堕马髻) are planned ONCE per head (`updoPlan`, memoised on
  frame/collision/length/volume/part): ties, coiled knots (all wound the same way) and
  bundles (tails, loops) grown against the body with a twist-free frame; each strand combs
  to its side of a tie, then follows the bundle's centre line (`tailProfile`: pinched at the
  tie, fuller below, keeps its width to the last third; outer strands end sooner, so tips
  thin without fanning). `combTo` slides along the hull's true surface normal (`hullNormal`)
  — a radial push from the head centre stalls strands below it; comb targets must lie
  OUTSIDE the hull (a gather point in the skull circles to the iteration cap). Face locks
  root on the temple strip (`templeRoot`) and `looseLock` holds them beside the face.
  FRINGES (`fringeStrand`; references: Korean see-through/air bangs, Japanese ぱっつん, 八字
  curtain): roots from a triangular section 1.5–2 cm behind the hairline, the hair lies ON
  the forehead (~2 mm off it — not a slab), cut in 1–1.3 cm PIECES that share a length and
  converge at the tips (uneven, separated ends), long pieces pass beside the eyes; `blunt`,
  `see-through` (~40% density), `wispy`, `curtain`, `side`. `fallingStrand` holds front
  hair at the face's edge between brows and chin (with a fringe set, `crossesFace` in
  hairSystem doesn't filter). The low ponytail ties at the nape, lofts the top a few mm and
  combs the sides over the ears via a waypoint (`tailStrand` `via`/`prof`).
  Ornaments (ties, silk bands, 发冠 crown, 簪 pins, comb) come from the same plan
  (`styleOrnaments` → `hairOrnaments.ts`, rebuilt in `HairSystem.setBatch('scalp')`),
  skinned with the hair shader's head/neck02/spine01 blend at their own centre; they stay
  at rest during a live slider drag. Presets `wuxia` and `tang-lady` wear them.
  **Two-block** (`two-block`, `twoBlockStrand`; tests in human3dHair + human3dHairBones):
  the Korean men's cut (idol-m wears it) — clipped sides/back (`taperZone`, the step from
  `twoBlockStep(front)`), an 8–12 cm top lofted by `shellTo` (a per-position shell
  thickness × the strand's layer — a per-strand `margin` made crown strands reaching the
  forehead stand off like a visor; the `lat` factor keeps loft off the temples or the head
  boxes) and its own `comma` fringe: `styleFringe(style, fringe)` lets a style grow a
  fringe while none is picked, and `crossesFace` must use it. The comma's cut = an opening
  term (near the parting) + a sweep term (up to the temple corners) + a per-piece length +
  thinning; drop any one and it falls back to a ruler line / bowl. A fringe reads
  see-through only if FEW cards reach its edge (`RootSample.cardK` 0.55 narrows them);
  tapered bang tips need `uCardV` 1 (short cuts' 0.55 ends blunt). Clipped hair reads as an
  even tone only with wide, flat, edge-shortened cards — narrow cards off the skin speckle.
  Rig: 0 hanging chains, a few face-lock chains for the fringe.
  **Hair bones** (`hairRig.ts` + `hairDynamics.ts`, tests `tests/human3dHairBones.test.js`):
  hanging hair is rigged with spring-bone chains. `hairRig` decides by GEOMETRY, not style
  id: a strand shapes chains only if its free part (past its last point within 2 cm of the
  head hull) reaches ≥ 8 cm and hangs; shaping strands are clustered by free path into 4–12
  joint chains (~4 cm/joint; long ≈ 15–18 chains, ponytail 2–5, twin tails 4–7, braid 1,
  half-up ~12; short cuts, buns, afro 0) by their WHOLE free path, and every point binds to
  its 2 nearest NEIGHBOURING chains (one RGBA texel per point in the uPoints layout, bind
  weight ramping in over 3.5 cm) — comparing only the first 12 cm, or blending far chains,
  swung a lock by a far chain's lever in a fling. Chain kinds: 0 hanging; 1 FACE locks (bangs
  / fringes: the tip hangs in front of the face, ≥ half way from head centre to the eyes,
  above the chin — they hinge ~6 cm above the tip, `FACE_FEEL`: ~1 cm sway, settled in
  ~0.3 s); 2 LOOPS (free only mid-loop, the bind ramping back out before the strand rejoins
  the head, `LOOP_FEEL`). `hairDynamics` steps at a fixed
  1/120 s (≤ 4/frame): goals = the shader's head/neck02/spine01 height-blend skinning, so
  rest is a fixed point with identity transforms; per-style `FEELS` (elastic, drag, internal
  damping, slack, gravity applied only where the pose tilts the hair); colliders (skull and
  chest hulls, neck, shoulders) posed by bones and fitted to the goal each frame so they can
  only stop a swing, never push the rest pose; > 3 dm jumps reset. Output: a rig-space 3×4
  per segment in `uHairBones`, applied AFTER skinning by `hairBones()` in STRAND_VERTEX
  (colour + shadow passes). `HairSystem.simulate(dt)` runs from `HumanStage.loop`;
  `followBones` carries chains through live reshapes; a forced pose change calls
  `resetBones()` (not `startPose` — `rebuildShape` re-applies the pose after every settle).
  Gotcha: the hull collider's early-out must use the hull's LARGEST radius (a bound from the
  goal's direction let flung hair sink into the flank). DRAPE: in hanging chains the joints
  resting within 2 cm of torso/shoulders/neck (`drape` per joint) hold the groom until
  something moves them ≥ `DRAPE_FROM` (1.5 cm) — then the chain is RELEASED for good (until a
  reset/regrow): 15% groom pull, real gravity, a little extra sway, air drag and friction on
  the body (stick < 0.3 × push, slide 0.2), so shoulder locks slide off and hang instead of
  springing back. Idle life never releases. Gotchas: a sticking lock returns to its
  substep START (staying at the pushed-out point ratchets it outward forever); releasing on
  tiny deviations / pushing to the padded surface made hair jump ~15 cm at load.
  **Turning flings** (`springFrame.ts`, tests in human3dHairBones / human3dClothBones):
  "turning the character" is the user orbiting the CAMERA, so nothing in the world moves —
  `HumanStage.turn` (advanced once a frame after `controls.update()`, before the solvers)
  tracks the camera's unwrapped azimuth, and the hair and cloth solvers integrate in its
  yaw frame (`turnFrame(turn.spin, turn.axis)`, about the body's centre line = midpoint of
  the rest root and neck02, NOT the camera target): inertia gives the lag and the outward
  flare of a real person spun round; gravity is yaw-invariant, so rest stays a fixed point.
  `spin` skips jumps (instant `focus(…, true)`, forced `apply`, > 0.5 rad in a frame); focus
  glides are capped at 1.2 rad/s, drags at 3π rad/s. A brisk 180° drag swings long hair /
  tails ~2 dm, settling in ~2 s; the turntable < 1 cm.
  **Cloth bones** (`clothDynamics.ts`, wardrobe `rigCloth`/`simulate`, tests
  `tests/human3dClothBones.test.js`): the skirts and the skirts of dress / gown / robe swing
  on radial chains from just below the hip joint to the hem (`SPECS` per garment: chain count
  + `elastic`/`drag`/`damp`/`slack`/`gravity`/`reach`; `clothSpecFor` null = rigid), bones
  appended to a per-garment `THREE.Skeleton` (body bones first; cloth bone inverse = bind⁻¹,
  `simulate()` writes matrixWorld directly — they're not in the scene graph; body bind
  inverses are re-copied every frame since a reshape re-fits them). Each vertex binds 2
  chains × 2 segments; bone goals are least-squares fits of the helper's own pelvis/leg skin
  weights (so rest is exact in the A-pose, within mm in leg poses). Tapered limb capsules
  (thigh, calf, forearm, hand) check joints AND the chord between neighbouring chains, with
  margins fitted to the goal. Wide hanfu sleeves (`WIDE_SLEEVES`, robe / ruqun) are draped
  in the CURRENT pose (FK, then inverse skinning; rebuilt on a pose change — the outfit key
  includes `state.pose`) and swing on their own chains in a virtual tube frame with
  per-joint `restDown` (a garment baked hanging in a pose gets that pose's plumb line, so
  rest stays a fixed point); rigs are per owner (`clothRigs`). Gotchas: `chordGap`'s
  scratch `hit` and the goal fit's `hitGoal` must be separate buffers; a sleeve rig must
  NOT collide with its own arm capsules (a flung bag hooks on them and never settles) — it
  checks only the leg capsules.
  **Performance** (`tests/human3dPerf.test.js`): rendering is GPU, shaping is CPU. While a
  slider drags (`shapeFast`) nothing regrows — hair and garments `follow()` the skin (each
  strand/shell vertex rides the body vertex it came from) and the skeleton refits (~0.4
  ms). The full settle never runs while a pointer is held; after a user edit it is a
  frame-sliced job (`HumanStage.settleJob`: `wardrobe.refitSteps()` a layer per step, then
  `hair.refit({ lazy })` whose scalp grows via generators in `step()`), cancelled by any
  newer edit, flushed by `snapshot()`; forced applies stay synchronous. Results are
  bit-identical to a synchronous build — keep it that way (deterministic RNG order) when
  adding yields.
  **Wardrobe** (`tests/human3dWardrobe.test.js`): coverage is defined in reference space
  (hems land in the same place on every body), garments are cut geometrically on the
  coverage iso-line with a rolled rim (`clothCut.ts`), draped over per-tube hanging
  envelopes that bridge the crotch / under-bust (`clothDrape.ts`), with seams, bands,
  stitching and folds drawn by `fabricMaterial` (attributes `aRef`/`aCloth`/`aFold`/
  `aKind`). Shoes are separate fitted meshes (`shoeMesh.ts`) on the foot bones; the body is
  lifted by the sole thickness after every refit. Tops: none/tank/tee/longsleeve/shirt
  (folded collar with points, placket, cuffs)/oversized/blouse/sweater/turtleneck/vneck/
  crop/hoodie/cardigan/blazer (notched lapel)/coat (+ belt)/dress/gown/qipao (mandarin band
  + piping)/ruqun/robe ("Hanfu robe": 交领 + sash + wide sleeves)/armor; bottoms:
  none/trousers/jeans/wide-leg/shorts/leggings/skirt/pleated/a-line/midi-skirt/long-skirt;
  an `inner` layer goes under blazer/cardigan/coat. Volume comes from DRAPE, not
  inflation: ease per fit through `clothDrape`'s `easeMap` (little on the shoulder line and
  upper arm — ease there reads as football pads / marshmallow; the room collects where cloth
  hangs), plus baked fold families (zigzag elbow, cuff bunching, armpit/crotch drag fans,
  knee, trouser break, blousing, vertical drop folds) kept in the shading normals so they
  never sink into the skin. Skirts are a polar-grid RESAMPLE of MakeHuman's skirt helper
  (`skirtMesh.ts` + the `SKIRTS` table: flare, pipe folds, knife pleats, slits, open
  fronts) — never cut the helper directly. The 交领 collar is its own ribbon mesh
  (`buildCollarBand`, `cloth-collar`) along explicit reference-space centre lines placed
  onto the draped shell (bands cut from coverage iso-lines or geodesic distance come out
  ragged with islands); its lapel lines must equal the robe's neckline edges
  (`OPENINGS.cross`) and the robe's neckline smoothing stays low. Blazer/coat notched
  collar + lapels are likewise a ribbon (`buildLapels`, `LAPELS` table → `cloth-lapels` +
  `cloth-buttons`) along the exact `OPENINGS.jacket` V edges, leaf copying the shell
  normal, wound front-face-out (the fabric shader darkens back faces as lining). Laying a
  mesh on a shell: closest point on the shell's own triangles in reference space
  (`closestBary`; a nearest-vertex blend is one-sided at a cut edge and drags the edge into
  the cloth), skin weights blended from that triangle's corners (one vertex's weights step
  the ribbon apart over the shoulder), offsets across curved cloth walked in small
  re-snapped steps. Never filter shell regions by `r.g.arm` — the clavicle counts as arm.
  Extra meshes need `userData.follow` (`ribbonFollow`) + a place in `follow()`, or they lag
  during slider drags; key extras on the top's `geometry.uuid`, not `keyOf('top')`.
  **Fabric shading**
  (`fabricMaterial.ts`, `FABRIC_PARAMS` / `WEAVE`): the game cloth model — fuzz sheen ≈
  sqrt(albedo) so black cotton keeps a grey rim, fibre specular `spec`×0.04 with f90 < 1,
  wrapped diffuse (override of three's `RE_Direct`), dyes clamped to ~3–80 % albedo; silk/
  satin highlights run ROUND the body (tangent = cross(up, n) — a vertical tangent gave
  leather streaks); velvet changes brightness with view angle; `envSpec` (reflected
  softboxes only) + `darkSoften` tame dark glossy cloth (silk 0.65/0.35) — roughness alone
  went matte like wool; procedural weave normals in garment UVs (`aFold.z/x`) gated by
  `uvFaithful` (periodic patterns on stalled UVs draw rings); keep `crumple` ≈ 0 on glossy
  fabrics (hammered metal). Shadows: garments cast from BOTH faces (`shadowSide:
  DoubleSide` — back-face-only casting dropped every open hem's shadow and left a zigzag
  "scratch" from the rolled rim) with `FABRIC_DEPTH` (polygon-offset depth material) as
  `customDepthMaterial` on EVERY fabric mesh — a new garment mesh without it acnes. Tailored
  garments (blazer/coat) want little ease, small folds and NO drop folds — uniform ease +
  drop folds turn a blazer into a sweater. A collar leaf / lapel shades with the shell
  normal at its rest point, oriented to its own triangles (raw normals on the thin fold read
  as grey paper). Gotcha:
  `clothCut.propagate` must push the STORED value (`dist` may be a Float32Array; a float64
  key read back as stale and left half the distances unexpanded).
  **Skin bases** (`skin.base`, default `auto`; `SKIN_BASES` / `resolveSkinBase` / `malePhotoWeight` in
  skinMaps.ts): classic (MakeHuman photos) / east-asian (young Asian photos + beauty lift: peach grade, rose
  zones × flush, ~half on men, glow ≥ 0.45) / african / clean ("Flawless": Asian female photo for everyone,
  no photo detail in the beard zone, pores 55%). `auto` picks by largest heritage share; HumanStage passes the
  resolved id. Only the chosen base's photos load — `uSkinYF`/`uSkinYM` are re-pointed, OF/OM stay the aged
  classic pair; the male photo is 0 below gender 0.35. `uBaseFx` = (clean beard zone, beauty lift, photo colour
  kept, gender). `skinDeep` (dark tones) = satin: rougher, specular ×0.7, oil ×0.4 except lips. A colour-damped
  base fades its photo detail on light tones and always uses the designed lip colour. GTAO's blend is tinted
  warm (`pow(ao, (0.72, 0.96, 1.06))`) — neutral AO greyed light skin's creases. `skin_textures.py` PHOTOS =
  (source, repair, retouch); copy the printed means into `SKIN_PHOTOS`. **No shaved chin, ever:** the
  script's final `equalize_beard_zone` gives every photo's beard zone the clean UPPER cheek's broad colour
  (a local refill took the nasolabial / lower-cheek tint, itself ~17% low in green/blue = the grey-mauve
  "shaved" cast); exclude the RAW `M['lips']`, not the dilated lip map, or the mouth corners keep it. In the
  shader every base drops the photo's blotch band and ALL of its darkening fine detail inside `beardZone`
  (`shaveZ`, which stops at the vermilion border `vMaskB.z ≈ 0.3`, not lipM0's soft edge), the lips lose
  70% of their dark specks, and pore cavities barely darken the colour there (`poreCalm`) — zoomed in, any
  field of dark dots on the lower face reads as follicles. The script's `despeckle_beard_zone` fills the
  photos' dark specks (< ~3 mm, a disc grey closing; lips + mouth slit, nose and nostrils protected — they
  became pale blocks otherwise). The old `cleanZ` only did so for the clean base, and NEITHER touches the
  broad `base` band, so the fix must live in the textures. Stubble is only ever procedural (`vMaskB.x`). Measure a beard zone with
  `chin/mouthcorner/upperlip ÷ clean cheek` per channel in UV space, not by eye on renders: the grey
  falloff under the cheekbone is light shape, not texture (it survives no-photo, no-shadow, no-AO). Under dark hair the scalp wash is fully
  opaque (any skin left lights a black-haired parting brown).
  **Face pass** (`BodyStyle.face`, `NATURAL_FACE` in catalog.ts, scaled like `frame`; 'realistic' has none, so
  the realism tests are unchanged; pinned by "pretty face that is still a face"): shorter lower face, small round
  chin, softer jaw, bigger rounder eyes + `irisScale(body)` (1.1× in game styles, applied in `placeEyes`).
  Presets `cute` ("Sweetheart", `CUTE_FACE`) and a beauty `tang-lady` (`TANG_FACE`). Iris colour follows
  heritage (`naturalIris(body)`; default brown #402a18). Never narrow the mouth (`mouth-scale-horiz` < 0) or
  add lip volume — both pucker into MakeHuman's pout; `cheek-volume` puffs the lower cheek (use `cheek-inner`).
  Idle blinks are random: freeze them in screenshots (`s.blinkAt = 1e12; s.blinkT = -1`). The key light's
  shadow penumbra is ~6–7 mm (softer nose shadow on the cheek).
  **Partings:** `toParting` draws roots within 1.6 cm toward the line, "firm" roots skip the 8 mm card root
  fade, `partingStrand` combs front-parting strands up and back, and strands comb to their side of the PARTING
  (`faceSide`), not of the head centre. Card flags ride in the card kind (4 + 0.5·piece + 0.25·firm; decode
  with a margin, `fract((vKind − 3.9375)·2)`). Never take a per-hair random from the atlas's blurred hair id
  when the card is small on screen (per-pixel static = white speckle at tips) — vary ends in bands.
  **Garment fixes (2026-11-10):** fold families fade over the bust (`bustClear`; drag-fan/drop-fold crests
  reaching the apex read as nipples). Tops drape on `smoothBase` (Laplacian torso; in `buildShell` `P`/`N` =
  smoothed skin, `P0`/`N0` real skin); smoothing the drape push must never shorten a push. Sleeves: even ease
  down the arm, forearm taper, never seed the rest pose's bent elbow; `clothDrape` `rise` spans a dip between
  bulges. Collar strips: every vertex `EDGE.shirtCollar`, copy no seams/folds/slack from the neckline; shirt and
  blouse collars rest via a walk over the shell's triangles (`shellLocator`), leaf directions smoothed along the
  neckline; a flat leaf takes the cloth normal per row with ONE sign voted per leaf. `SEAT_HANG` adds a hull over
  the buttocks for shirts (a `drapeTube` hull needs samples all round its axis — give the rest a 0.002 weight).
  Skirt rows below the seat hang level (`buildSkirt` sets each row to its mean height — the helper's morphs drag
  its sides several cm low). Tops hang OVER skirts: `layOverSkirt` lifts inner/top/band layers outside the
  skirt from the un-lifted drape (`userData.preSkirt`), so never mutate those positions after `updateSkirt`.
  One-piece bodices end at the skirt's waist edge and lap it ~3 cm. Ribbons on a shell (hanfu collar, qipao
  piping) use `shellLocator`. Trouser legs weight `g.leg + g.foot` plus a reversed `drapeTube` cone above the
  shoe. Skirt rigs skip the hand capsules. Silk roughness 0.58 (0.44 broke the key highlight into stains over
  gentle lumps). Wide hanfu sleeves exclude the hand from the wrist radius (spread fingers made the trumpet) and
  are never narrower than the arm.
  **Verifying looks:** judge renders, not code — the web build in headless Edge renders the
  real GPU path. Vite HMR re-mounts the stage whenever any file changes, so run screenshot
  passes against a no-HMR config (`server: { hmr: false, watch: null }`).
  **Grab handles** (`sculptHandles.ts`, tests in human3dMath): BDO-style landmark points
  found on the mesh (mostly "the vertex this morph target moves most"); a drag in the
  character frame solves the slider value that moves the point by exactly the pull
  (`solveSlider`), so front view = width/height, profile = depth. Gotchas: MakeHuman's
  `eye-corner1` is the OUTER corner; its rest pose bends the elbows ~45° forward (poses
  must straighten them with a negative forearm flex).
  UI: `Character3DEditor.vue` + `H3Slider.vue`; slider catalogue `catalog.ts`, pure look
  logic (presets, 2D↔3D, randomize, genetics) `model3d.ts`; strings under `human3d.*`.
  Tests: `tests/human3dMath.test.js` + the four suites named above.

Generic instanced draw layers shared by the WebGL views (capsules, dots, ribbons,
arcs) and the overlay-canvas helpers live in `components/webgl/`. Ambient animations
(pulsing dots, orbiting arcs, dash flow, marching ants) run off a `uTime` uniform —
no per-frame buffer writes — and each renderer releases its GL context on unmount.

**Performance contracts (2026-11 sweep — keep them when editing):**
- **Hidden views do no work.** Graph, Timeline and Groups stay mounted behind the
  active view, so each pauses itself: renderer `setHidden(true)` schedules no frames
  (`setHidden(false)` = one catch-up frame; keep dirty flags while hidden). Graph:
  `graphShown` (active view + no full-screen page), the d3 sim is PARKED
  (`parkWhileHidden(sim)`, `ctx.parkSim`/`resumeSim` — restarts while hidden only mark
  it pending; never call the raw d3 restart), minimap skipped; `Graph3DView` takes
  `:active`. Groups runs its sim only while visible (`simKick`). Timeline holds its
  layout while hidden — use `layoutLive` for anything needed off screen (export, lane
  undo). `.workspace-covered` on the app shell (App.vue) pauses workspace CSS
  animations under full-screen pages; the landing page marks off-screen sections
  `data-idle` (one unscoped rule in HomePage.vue pauses them).
- **Graph renderer updates partially.** Links re-tessellate only when nodes moved, a
  rim radius tweens, or styles/data/route settings change — code that reshapes a link
  without moving nodes calls `renderer.markGeometryDirty()` (ticked/applyCurves do).
  Hover-sized changes use `renderer.restyleNodes(ids)` / `restyleLinks(ids)`; staggered
  fades go through `setRankReveal({...})` + `revealRank` on visuals (never restyle
  everyone per frame); overlay per-frame code reads `drawnOpacity`/`drawnRadius`, never
  `nodeVisual()`. Fresh nodes are seeded on a sunflower spiral (stacking them on one
  point makes the many-body force explode the layout); the centring force is aimed
  once at the first real size and never re-heated by a resize. `graphSettings`
  changes are coalesced to one rAF pass that restyles only what the key touches and
  re-heats once, 220 ms after the slider stops.
- **Timeline culling** (flat boards only): off-screen lives/ropes/stems are written once
  at zero opacity then skipped (`_pOff`/`_mOff`/`_fOff`/`_inkZero`, reset in `setData`
  and `markAllDirty` — anything changing layer counts or looks must go through
  `markAllDirty`). Time-slider toasts batch at most every 420 ms. Groups membranes:
  only the renderer's `getZones` rebuilds them (time-budgeted); `zonesData(false)` /
  `shapeOf(id, false)` read the previous frame's shapes.
- **Map static layer** is cached by feature IDENTITY (`staticSignature`), not the doc
  version, and overscanned (`resize(w, h, dpr, pad)`, `STATIC_PAD`) — features and
  token key arrays must be REPLACED, never mutated in place (undo snapshots share
  structure on the same rule). Culling inside `renderStatic` uses `this.sw/sh`;
  screen-anchored effects (vignette) go in `render()`. Pins/plates/seals are cached
  sprites (`invalidate()` clears them); above `CROWD` (90) people on screen only the
  hovered/selected token gets a name plate (exports show all).
- **Writes are batched.** Style settings go through the store's `persistSetting(key,
  value)` (per-key, ~300 ms, held while a pointer is down) — never `settings:set` per
  input tick; anything that changes the active project calls `flushSettingWrites()`
  first (`runWithCurtain` does). The web backend (`api/backends/local.ts`) coalesces
  IndexedDB saves (250 ms quiet, ≤ 1.5 s) and writes through while the page is hidden;
  `flushLocalDB()` is exported. Batch trait writes build ONE `ValueIndex`
  (`buildValueIndex(db)`, fields.ts) per batch and pass it to every `upsertValue` /
  `removeValue` / `recomputeSnapshots` / `applyPersonPayload` call (never keep it past
  the batch). Store reloads use `adoptRows` (`store/reconcile.ts`) so unchanged slices
  keep their objects. Big-array watchers use `deep: 1` (rows are replaced, never
  edited in place).
- **DOM mediums at scale:** the Evidence Board (> `OVERVIEW_MIN` 250 people, zoomed
  out) and Bubbles (> `DOT_CANVAS_MIN` 300) paint on one canvas — new far-zoom visuals
  go in `drawOverview` / `drawDots` too. Showcase mediums positioned by code must
  remember the `.a11y-li` (`display: contents`) wrapper: its first child is the item.
  Name sorting uses `nameCollator` from `people/personSearch.ts`, never
  `localeCompare(…, options)` inside a comparator. Per-frame visuals write to the DOM
  (or `ui/CountUp.js`), never through reactive refs; decorations repeated per card
  animate only on `:hover`/`:focus-within`; shell chrome animations are
  transform/opacity-only or play a fixed number of times; no `transition: all`.
- **Scrolling lists (2026-11-30, Directory grid + Relationships table):** a scroll container
  carries `will-change: scroll-position` — below a 1.5 device scale Chrome won't composite a
  transparent scroller, so every frame repainted + re-layerized the list. Window computeds
  are PRIMITIVE (only change on a row crossing); items sit at their own absolute spot
  (never a shared translated block — every item repaints when it shifts) and take no
  per-item inherited custom property that changes per window shift (`--i` only while the
  entrance plays). While scrolling, `is-scrolling` (set via classList, settled after
  150 ms AND two quiet rAFs — timer-only flapped on slow frames) turns item hover off.
  Fast flings render entering items as **scroll-seek skeletons** (`seekStep` /
  `pickHydration` in `people/peopleLayout.js`, `useVirtualGrid`; rows: `RelationshipsView`
  + `relationships/RelRow.vue`), hydrated a row per frame, on-screen first. Card faces keep
  hover-only layers out of the paint tree at rest (`display: none` + `@starting-style` /
  `allow-discrete` fades), no resting 3D transform, no per-card `backdrop-filter`, and never
  an always-running animation on an `<svg>` (SVG animations never run on the compositor —
  wrap the icon in an HTML box). Bench recipe: memory note on driving the app.
- `ui/SearchField.vue` height = `--sf-h` if set (on it or an ancestor), else its size's
  `--ctl-*` step. Ctrl+K opens the command palette (people + commands, ranking in
  `lib/paletteSearch.ts`); `/` focuses search in Directory, Relationships and Projects
  (`people/useSlashSearch.js`).

**The 水墨 Ink theme** — a third app theme (`store.theme === 'ink'`; `store.isInk`,
`store.isLightTheme` = light OR ink — pass that to renderers' `setTheme(isLight)`,
never `theme === 'light'`; `store.toggleInk()` = the topbar 墨 seal). Rice paper,
calligraphy, cinnabar accent (locked — `!important` over the user accent). Tokens,
@font-faces and shared ink chrome classes (`.ink-mount`, `.ink-unroll`, `.ink-rollers`,
`.ink-veil`, `.ink-underline`, `.ink-seal`, `.ink-enso`…) live in `styles/ink.css`;
fonts are bundled SIL-OFL woff2s in `assets/ink/fonts/` (Ink Kai/Xing/Cao/Serif, split
latin/cjk by unicode-range so CJK only downloads when shown). `lib/inkArt.ts` holds the
deterministic Canvas-2D primitives every view paints with (paper, `brushStroke` with
飞白, `inkWash`, `mountainRange`, `sealCanvas`, `inkFontsReady()`); `installInkAssets()`
publishes its textures as `--ink-*` url() custom properties. Theme switches into/out of
ink reveal as an ink blot (`themeReveal.js`). Per view: graph (`graph/inkStyle.js`,
brush link route + `enso` decor + `mist`/`plum` ambient, Shuimo/Qinglü/Ink Plum presets,
`graph/InkBackdrop.js`), timeline/groups (`components/webgl/Ink*Layer.js` + pure
`inkMath.ts`, `timeline/TimelineInk.js`, `factions/webgl/FactionsInk.js`), map
(`shanshui`/`qinglu` styles: public-domain painting sprites in `assets/ink/map/` with
`CREDITS.md`, built by `scripts/inkMapSprites/process.py`; `map/inkPaint.ts` +
`map/inkSprites.ts`), directory (card styles `scroll`/`moonfan`, the `handscroll`
medium — `people/handscrollLayout.ts`), profile (`store.profileStyle`:
`cinematic`|`scroll` → `profile/ProfileScroll.vue`). Gotcha: a scoped selector that
ENDS in `:is(...)` gets Vue's scope attribute on `:root` and silently never matches —
expand it. Tests: `tests/inkArt.test.js`, `inkChrome`, `profileScroll`,
`handscrollLayout`, plus ink blocks in `graphMath`/`viewMath`/`mapMath`.

**The Medieval theme** — a fourth app theme (`store.theme === 'medieval'`;
`store.isMedieval`, light for renderers via `store.isLightTheme`;
`store.toggleMedieval()` = the topbar shield, sharing ink's `returnTheme`). An
illuminated codex: vellum, iron-gall ink, lapis accent (locked `!important`), gold
leaf, vermilion rubrics (eyebrows). Tokens, @font-faces and shell dress live in
`styles/medieval.css` (topbar = tooled-leather headband, icon rail = gilt leather
spine, primary = lapis enamel in a gilt bezel, badges = wax seals, spinner = a
turning compass rose). It dresses the ink **hook classes** too — `.ink-mount`
(gilt frame + corner fleurons), `.ink-unroll` (the leaf turns open from its
spine), `.ink-rollers` (a charter's wax seal hangs below), `.ink-veil`
(candlelight), `.ink-bloom`/`.ink-underline`/`.ink-rule` — so a component that
wears them needs nothing extra. Fonts are bundled SIL-OFL woff2s in
`assets/medieval/fonts/` (Codex Gothic = Grenze Gotisch, Codex Fraktur =
UnifrakturMaguntia, Codex Caps = Cinzel; body reuses Ink Serif; no CJK — falls
back to the system serif). `lib/medievalArt.ts` holds the deterministic painters
(vellum, `nibStroke` broad-nib pen, flourishes, corner fleurons, compass rose,
castle `skylineDataUrl`, `waxSealDataUrl`, `burnMaskUrl`) plus pure heraldry —
`blazonFor(id, gender)` → `medievalAvatarBg` gives each person a stable coat of
arms (gender = the colour, rule of tincture kept); `installMedievalAssets()`
publishes `--med-*` url() properties. Switches into/out of it burn through the
page (`themeReveal.js` style `'burn'`). Full-screen pages get
`ui/MedievalBackdrop.vue` via `InkBackdrop.vue` (candlelight, turning rose,
castles, dust motes); the graph gets `graph/MedievalBackdrop.js` (vellum + a
portolan's rhumb-line network + castles, compositor-only parallax). Graph presets
`heraldry` (shield nodes, gilded lines, embers) and `illuminated`. Canvas views
otherwise render as the light theme. Tests: `tests/medievalArt.test.js`.

**Surfaces** (2026-12; `lib/surfaces/`, Style Studio → Surface chapter of the Graph and
Timeline layers, `style/SurfacePicker.vue`): the material a view is drawn ON — paper,
papyrus, silk, bamboo slips, stone, marble, slate, bronze, clay tablet, wood. Settings
per view (graph `graphSettings.*`, timeline `timeline_*`): `backdrop` (`'theme'` = the
theme's own look incl. the ink/medieval backdrops, else a surface id), `backdropGrain`
(texture opacity), `backdropRelief` (carving: two CSS `drop-shadow`s on the GL canvas
in the surface's `relief` colours; off under `renderQuality: 'performance'`),
`backdropFrame`. Each surface is a PURE painter (`SurfaceDef` in `core.ts`: height +
albedo fields lit by one raking light via `shade()`, periodic noise + wrapped carving
stamps so tiles repeat seamlessly, designed at 512 px and scaled by size/512) with a
`light` (light/ink/medieval) and `dark` variant and an optional 9-slice frame (key-fret,
cuneiform rows, Norse plait, deckle, brocade…). Helpers per family live in
`_fibre.ts` / `_mineral.ts` / `_earthwood.ts`. Tiles are painted in a module worker
(`surfaceWorker.ts`, main-thread idle fallback) and cached as blob URLs by `tiles.ts`;
`components/webgl/SurfaceBackdrop.js` shows them as DOM layers moved by compositor-only
transforms (pan 1:1, gentle zoom `backdropMath.ts`, frame via `border-image: round`),
cross-fades, pauses while hidden. A surface replaces the ink/medieval backdrops and the
timeline's ink scenery; exports paint it (`exportCompose.ts` `paintSurfaceGround`).
Presets `stele`/`tablet`/`woodcut`/`scroll` (graph + timeline looks). Painter rules
(enforced by `tests/surfaces.test.js`): opaque, deterministic, seamless; luminance mean
light 0.42–0.88 (std ≤ 0.07) / dark 0.006–0.06 (std ≤ 0.03) so data stays readable;
`tones.base` ≈ tile mean; frame centre transparent, edge bands periodic along their
length (lay any frame texture on period E = size − 2·border, or `round` shows seams).
Budgets: 512 tile ≲ 350 ms, 1024 ≲ 1.4 s. Iterate on a painter without a browser by
rendering its RGBA to PNG with `npx tsx` (seams show on a 2×2 repeat).

## Conventions

- ES modules everywhere (`"type": "module"`); Node built-ins in the main process only.
- Vue: Composition API + `<script setup>`, scoped styles. All colors come from CSS
  variable design tokens in `src/renderer/src/styles/global.css` (never hard-code) so
  both dark/light themes and the user's **accent colour** work. The accent is
  user-selectable (Settings → General; `store.setAccent`, pure math in
  `lib/accent.js`): use `var(--accent)` / `rgba(var(--accent-rgb), a)` — never the
  literal default blue — and `var(--danger)` / `rgba(var(--danger-rgb), a)` for red.
  Radius/motion/elevation scales live there too (`--r-*`, `--ease-*`, `--dur*`,
  `--shadow-sm/-lg`).
- UI primitives (global.css): `.btn` + `.btn-primary|soft|ghost|outline|danger|
  danger-solid`, sizes `.btn-xs|sm|lg`, `.btn-icon`, `.is-loading`; `.icon-btn`,
  `.chip`, `.seg`/`.seg-btn`, `input.switch`, `kbd`, `.card`, `.eyebrow`,
  `.skeleton`, `.spinner`. Every `<button>` gets a baseline focus ring + press
  feedback. Control heights `--ctl-xs/sm/md/lg` (24/28/32/40px) and text sizes
  `--fs-xs…xl`: every control in one toolbar/strip shares ONE height step.
  Readable copy never below 11px; dim text with `--t2`/`--t3`, never `opacity`.
- **Accessibility (WCAG 2.2 AA; full contract in [`docs/accessibility.md`](docs/accessibility.md)):**
  text uses `--accent-text` / `--danger-text` (never raw `var(--accent)`), solid accent fills use
  `--accent-strong` + `--on-accent`, form borders `--control-border`, focus `--focus-color`
  (`tests/a11yTokens.test.js` pins the contrast per theme). Dialogs use `useModalA11y` from
  `lib/a11y.ts` + `role="dialog" aria-modal`; non-button click targets use `v-clickable` (or a real
  `<button>`); tablists use `v-tablist`; toggles `aria-pressed`; icon-only buttons need an
  `aria-label`; every `<canvas>` is `aria-hidden` or `role="application"`/`img` with a label and a
  `CanvasAlt` text alternative; bare-key hotkeys are gated with `singleKeyAllowed(e)`
  (`lib/shortcuts.ts`); a rule that removes `outline` needs a `:focus-visible` style. Accessibility
  strings live under `a11y.*` in all four locales. `tests/a11yGuard.test.js` enforces the source rules.
- **Icons: no emoji, ever** (their per-OS font metrics knock button contents
  off-centre; `tests/uiIcons.test.js` fails on emoji in source). Every icon is a
  NAME from `components/ui/icons.js` — Lucide kebab-case names from the curated
  `ui/lucideIcons.js` registry (add imports there; only listed names bundle) plus
  app icons (graph/directory/timeline/…). DOM: `<UiIcon name="trash-2" :size="16" />`;
  canvas: `drawIcon()` / `iconCanvas()` from `lib/canvasIcon.js`. Data catalogs
  store names; anything rendering a data `icon`/`glyph` goes through UiIcon (it
  also resolves legacy emoji saved in old DBs via `LEGACY_GLYPHS`). Users pick
  icons with `ui/IconPicker.vue`; every search box is `ui/SearchField.vue`.
- **i18n:** every visible string — template text, `title`/`aria-label`/`placeholder`,
  toasts, confirm texts AND canvas-drawn labels (e.g. the graph's "Gen N" guides) —
  goes through `t()` from `i18n/`, with keys in all four locales (`en`, `zh-Hans`,
  `zh-Hant`, `nb`). Catalog constants store ids/`labelKey`s and translate at render
  time; canvas renderers redraw on a `locale` watch; pure layout modules stay
  i18n-free (translate where they're drawn). Built-in DATA stored in English (built-in
  relationship types/roles/statuses, the default traits, Male/Female, the 'Person'
  noun, default names like 'Scene 1' / 'Untitled era') is shown through
  `lib/dataLabels.ts` (`relTypeLabel`, `fieldLabel`, `nounLabel`, `defaultNameLabel`…),
  which translates only while the stored text is still the seeded default.
  `tests/i18n.test.js` fails on key drift between locales, lost `{placeholders}`, or a
  `t('…')` key missing from `en.js`. `LegalModal.vue` (legal text) stays English.
- Never use native `alert`/`confirm`: `await confirmDialog({...})` / `toast(msg,
  { tone })` from `lib/dialogs.js` (rendered by `components/ui/DialogHost.vue`), and
  `undoToast(msg, channel)` (`lib/undoToast.js`) after undoable deletes — its Undo
  only ever reverts that exact edit. Renames use `promptDialog({...})` (→ trimmed
  string | null), never commit-on-blur.
- **Right-click menus** (`lib/contextMenu.ts` engine — pure `placeMenu` /
  `placeSubmenu` / `normalizeEntries` / type-ahead, tests `tests/contextMenu.test.js`;
  host `ui/ContextMenuHost.vue` mounted in App.vue): `openContextMenu(e, entries,
  header?)` (entries = items / `{separator}` / `{heading}` / falsy; `items` = submenu,
  `checked` = toggle). Shared verbs live in `lib/menus.ts` (`personMenu`,
  `relationshipMenu`, `docsEntry(topic)`, `deletePeople`, `addRelative` →
  `store.openForm(null, { links })`, `promptRenameProject`, `promptRenameScene`) — use
  them so a person has the same verbs everywhere; end menus with a "Learn about…" docs
  entry; hide edit verbs under `store.readOnly`. App.vue's window `contextmenu`
  FALLBACK menu runs only when no handler called `openContextMenu` (checks
  `e.defaultPrevented`) — container handlers must skip already-handled events too.
  Shift+F10 / Menu key anchor the menu to the focused element.
- **Documentation page** (`components/docs/DocsPage.vue`, topbar book button, `?`,
  `store.openDocs(topic?)` with `'topic#section'`, `store.docsPageOpen`; full-screen
  pages are gated together by `store.fullPageOpen`): the catalog (chapters, topic ids,
  section ids, related, "Try it") is pure in `docs/docsCatalog.ts` with search; the
  prose lives in `i18n/locales/docs/<locale>.js` (`docs.topics.<id>.sections.<sid>`:
  `title`, `body[]`, `steps[]`, `tips[]`, `keys[[key, desc]]`; inline `**bold**`,
  `` `Key` ``, `[[topic#section|text]]`, rendered by `DocsInline.vue`, never v-html).
  A new feature gets a section (all four locales) — `tests/docsCatalog.test.js` fails
  on missing sections, broken links or unbalanced markup.
- Keep view layout math pure and testable (`components/graph/`, `components/timeline/
  timelineLayout.js`, `components/factions/factionLayout.js`); keep Three.js/canvas
  drawing inside the renderer modules and interaction/state in the view components.
- Preserve the sandbox: expose new capability via explicit preload + IPC, not by
  widening renderer privileges.
- IDs via `crypto.randomUUID()`; timestamps via the store's `nowStr()`.

## Testing

Vitest. `tests/db.test.js` covers the data layer (mocks Electron's `app` module to
point `userData` at a temp dir and exercises `db.js` + the shared channel handlers:
migrations, project scoping, cascade deletes, scene/checkpoint persistence, field
integrity) — update it when
changing `db.js`, `src/shared/dbCore.ts`, or the data shape. `tests/auth.test.js`
covers accounts (hashing, sessions, lockout, per-user scoping, quotas, the request
envelope) — it dials PBKDF2 down via `__setPbkdf2IterationsForTesting`; update it
with `src/shared/auth.ts` or the `auth:*` channels. `tests/relTypes.test.js`
covers the relationship-type registry (seeding, migration, channel validation,
builtin protection, custom-delete cascade) — update it with
`src/shared/relTypes.ts` or the `relTypes:*`/`relationships:*` channels. `tests/setup.js` (wired in
`vitest.config.js`) backfills `globalThis.crypto` for Node 18 workers.
`tests/projectFile.test.js` covers project files (`projects:export` →
`projects:import`, sharing `copyProjectInto` with `projects:duplicate`) — update it
with the project data shape. `tests/graphMath.test.js`,
`tests/viewMath.test.js` and `tests/calendarMath.test.js` cover the pure view/date
math (camera transforms, link curves, timeline layout, membership arc spans,
DateValue ordinals). Rendering/interaction has no automated coverage —
verify manually with `npm run dev` (test both themes for visual changes).
