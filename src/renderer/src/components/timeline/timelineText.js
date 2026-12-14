// Display text for the Timeline canvases, formatted in the UI language at draw
// time. The pure layout (timelineLayout.js) emits raw numbers plus English
// fallbacks; the renderers call these instead of drawing those strings.
import { translate } from '../../i18n'
import { worldlineOf } from '../../lib/physicalAges'
import { ageAt } from '../../../../shared/physicalAge'

/** A lane's name ('Unnamed' when the person has none). */
export function lifeName(p) {
  return p.unnamed ? translate('timeline.canvas.unnamed') : p.name
}

// Custom calendars (shared/calendars.ts): TimelineView hands over how to
// show a date's year and an age in the DISPLAY calendar; null = plain years.
let calFmt = null
export function setLifeYearFormat(fmt) {
  calFmt = fmt || null
}

/** "1900–1970 · 70 yr" / "b. 1950 · 75 yr" under a lane's name. */
export function lifeYears(p) {
  if (p.age == null || p.bYear == null) return p.yearsLabel
  // A body on its own clock shows its physical age (shared/physicalAge.ts).
  const w = worldlineOf(p.id)
  const phys = w ? (p.dead && w.end ? w.end.a : ageAt(w, p.endYear)) : null
  let age = phys != null ? Math.floor(phys + 1e-9) : p.age
  let b = p.bYear
  let d = p.dYear
  if (calFmt && p.bDate) {
    b = calFmt.year(p.bDate)
    if (p.dDate) d = calFmt.year(p.dDate)
    age = calFmt.age(age)
  }
  return d != null
    ? translate('timeline.canvas.yearsDead', { b, d, age })
    : translate('timeline.canvas.yearsLiving', { b, age })
}

// Read-only visits (Browse → Open tree) draw no edit prompts.
let editPrompts = true
export function setEditPrompts(on) {
  editPrompts = !!on
}

/** A marriage badge: its year, or the "add year" prompt when estimated ("?"
 *  while visiting — nothing can be edited there). */
export function badgeText(m) {
  if (!m.estimated) return m.badge
  return editPrompts ? translate('timeline.canvas.addYear') : '?'
}

/** The open end of a span ("1990 – now"). */
export function nowText() {
  return translate('timeline.canvas.now')
}
