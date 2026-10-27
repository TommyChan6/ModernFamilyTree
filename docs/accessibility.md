# Accessibility (WCAG 2.2 AA)

The app targets **WCAG 2.2 level AA** on every surface: the DOM views, the dialogs and
full-screen pages, and the canvas/WebGL views. This page is the contract and the
checklist; the guard tests named below enforce most of it.

## Status

A whole-app pass was done (tokens, shared components, every template, the canvas views).
Verified in headless Edge on the web build with **axe-core** (wcag2a/2aa/21a/21aa/22aa)
across graph · directory · relationships · timeline · groups · map and the Settings,
Style Studio, Projects, Browse, Profile and Pricing surfaces, in all four themes — zero
violations — plus keyboard walk-throughs (skip link, Tab not captured on the graph,
dialog trap/Esc/focus restore, canvas keys). Not covered by a machine: screen-reader
speech quality, and the desktop (Electron) shell, which uses the same renderer.

## Colour and contrast

All theme tokens live in `styles/global.css` (dark, light) and `ink.css` / `medieval.css`.
`tests/a11yTokens.test.js` parses them and fails if any theme drops below:

| Need | Token | Floor |
|---|---|---|
| Body / secondary / hint text on every surface | `--t1` `--t2` `--t3` | 4.5:1 |
| Accent as **text** | `--accent-text` | 4.5:1 |
| Label on a **solid accent fill** | `--on-accent` on `--accent-strong` | 4.5:1 |
| Danger as text / fill behind white | `--danger-text` / `--danger-solid` | 4.5:1 |
| Form-control boundary | `--control-border` | 3:1 |
| Focus ring | `--focus-color` | 3:1 |
| Status / kinship hues used as text | `--pink --amber --green --kin-*` | 4.5:1 |

The user's accent is arbitrary, so `lib/accent.js` `accentVars()` derives the safe family
(`--accent-strong[-hover|-2]`, `--on-accent`, `--accent-text-d/-l`, `--focus-d/-l`) per
accent and `tests/accent.test.js` checks every preset. Rules for new CSS:

- Never put raw `var(--accent)` text on a surface — use `--accent-text`.
- Solid accent buttons: `background: var(--accent-strong)` + `color: var(--on-accent)`.
- Colour that comes from **data** (gender, relationship type, tag) must not be the only
  carrier of meaning and, when used for text, is mixed toward `--t1`
  (`color-mix(in srgb, var(--rel-c) 40%, var(--t1))`).
- Dim text with `--t2`/`--t3`, never `opacity`. Readable text ≥ 11px (`--fs-xs`).
- Targets ≥ 24×24 CSS px (WCAG 2.5.8).
- `prefers-contrast: more` and `forced-colors: active` are handled at the end of
  `global.css`; keep state styles (active chip, switch, segment) expressible with a
  border/outline, not just a fill.

## Focus

One opaque ring (`--focus-color`) covers buttons, links, `[tabindex]`, ARIA widgets,
checkboxes/ranges and fields (`global.css`). A component rule that sets `outline: none`
must provide its own `:focus-visible` style, or carry
`/* a11y:focus-managed — why */` when the element isn't a tab stop / a parent draws the
ring (`tests/a11yGuard.test.js` enforces this).

## Shared building blocks (`lib/a11y.ts`, `components/ui/`)

| Piece | Use |
|---|---|
| `useModalA11y(rootRef, { onClose?, initialFocus? })` | Every dialog: focus in, Tab trap, optional Esc, focus restore. Add `role="dialog" aria-modal="true"` + a name yourself. |
| `v-clickable` | A non-button element that acts as a button (role, `tabindex`, Enter/Space). Prefer a real `<button>`. |
| `data-click-redundant` | Marks a mouse convenience (stage, card, delegated grid) whose action also has a real keyboard control inside. |
| `v-tablist` | On `role="tablist"`: arrows/Home/End + roving tabindex. Tabs need `role="tab"` + `:aria-selected`. |
| `announce(msg)` | Polite live-region message (selection changes on a canvas…). |
| `AppField` | A `<label for>` bound to the control through the slot's `id`. |
| `CanvasAlt` | The visually-hidden-until-focused text alternative for a canvas. |
| `.sr-only`, `.sr-only-focusable` | Screen-reader-only text; skip links. |
| `lib/shortcuts.ts` | `singleKeyAllowed(e)` — see below. |

Toggles use `aria-pressed`, popover openers `aria-haspopup` + `aria-expanded`, the current
item `aria-current`. Icon-only buttons need an `aria-label`. i18n keys for accessibility
strings live under `a11y.*` in all four locales.

## Page shell

Skip link → `<main id="main">`; a visually-hidden `<h1>` names the active view;
`document.title` follows the view and project; toasts are `role="status"` (errors
`role="alert"`).

## Canvas views (graph, groups, 3D graph, timeline, map, character)

Each interactive canvas is `role="application"` with an i18n label, `tabindex="0"`,
`aria-describedby` → a `CanvasAlt` text alternative (people/lives/features, capped, with a
button to the Directory), and its decorative layers are `aria-hidden`. The Directory,
Relationships and Sheet views are the full accessible alternative.

Keyboard (canvas focused): arrows pan (Shift = larger), `+`/`-`/`0` zoom and fit,
`[`/`]` (map: PageUp/PageDown) cycle people/features, Enter opens, Space toggles selection,
Esc clears; selections are announced. Drag alternatives (WCAG 2.5.7): Alt+arrows nudge a
selected graph node, Alt+Shift+arrows shift a timeline life by a year, MapPeopleDrawer
places a person at the view centre, Groups has an "add to group" form, trait lists reorder
with Up/Down. Pure key math is in `graph/graphKeyNav.ts`, `timeline/timelineKeyNav.ts`,
`map/mapKeyNav.ts` (tests included).

**Tab is never captured by the graph** (it used to open the action wheel globally). The
wheel opens on holding `W` (or Tab while the canvas has *mouse* focus).

## Single-key shortcuts (WCAG 2.1.4)

Bare letter/digit/punctuation hotkeys obey **Settings → General → Single-key shortcuts**
(per viewer, default on, `lib/shortcuts.ts`). Gate any new one with
`if (!singleKeyAllowed(e)) return`. Modifier combos, Escape, arrows, Enter and Delete are
never gated.

## Motion

`prefers-reduced-motion` is honoured by the global CSS rule and by the WebGL/canvas
renderers (live `change` listeners); the loading spinner slows rather than freezes.

## Guard rails

- `tests/a11yTokens.test.js` — token contrast per theme.
- `tests/accent.test.js` — derived accent family per preset.
- `tests/a11yGuard.test.js` — every `<canvas>` hidden/roled; no click-only `div/span/g/…`;
  no `autocomplete="off"` on passwords; `<img>` has alt; no text < 11px; no outline removal
  without a focus style.
- `eslint-plugin-vuejs-accessibility` (warnings; the rules that can't see `v-clickable` are off).
- axe-core is a devDependency for ad-hoc scans in the `verify` workflow (headless Edge on
  `npm run dev:web`); inject `node_modules/axe-core/axe.min.js` and `axe.run()` per view and
  theme.

## Known gaps

- Map vertex/shape drawing and Timeline click-to-place edit tools have no keyboard
  equivalent (the Directory/forms cover the same tasks); the 3D character has no keyboard
  orbit (sliders do the job).
- Hover cards / era tooltips are pointer-only.
- ExportModal's crop overlay is pointer-only (optional).
- Ranks leaderboard keeps DOM order by id (for animation), so reading order differs from
  rank order (`aria-posinset` is correct).
- A few `mouse-events-have-key-events` lint warnings remain on hover-only previews.
